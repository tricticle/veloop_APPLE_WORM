'use server'

import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { db, ensureExtendedSchema, isDatabaseConfigured } from '@/lib/db'
import { ensurePreviewProfile, getPreviewStore } from '@/lib/db/preview-store'
import {
  dailyChallengeEntries,
  dailyChallenges,
  economyConfigs,
  gameProfiles,
  gameSessions,
  levelProgress,
  rewardTransactions,
  walletTransactions,
} from '@/lib/db/schema'
import { readEconomyConfig } from '@/lib/game/economy-config'
import {
  applyBoosterEffect,
  calculateStars,
  countGoldenCollected,
  createInitialState,
  DIRECTIONS,
  moveGame,
  type BoosterType,
  type Direction,
  type GameState,
  type PlayerSettings,
} from '@/lib/game/engine'
import { getDailyChallengeDateKey, getLevel } from '@/lib/game/levels'
import {
  debitCoinsServer,
  getEconomyConfigServer,
  getServerActor,
  logEconomyEvent,
  syncAchievementsServer,
} from '@/lib/server/economy-service'

async function requireActor() {
  const actor = await getServerActor(true)
  if (!actor) throw new Error('Unauthorized')
  return actor
}

function classifyRouteType(stars: number): string {
  if (stars >= 3) return 'OPTIMAL_3_STAR'
  if (stars === 2) return 'SCENIC_2_STAR'
  return 'FALLBACK_1_STAR'
}

export async function startGameAction(levelId: number, previousSessionId?: string) {
  const { userId, name, email } = await requireActor()
  if (!Number.isInteger(levelId) || (levelId < 1 || (levelId > 55 && levelId < 1000))) {
    throw new Error('Invalid level')
  }
  const level = getLevel(levelId)
  const initialState = createInitialState(level)
  const id = randomUUID()
  const now = new Date()

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const profile = ensurePreviewProfile(userId, name, email)
    if (levelId <= 50 && levelId > Math.min(50, profile.currentLevel)) {
      throw new Error('Level is locked')
    }
    if (previousSessionId) {
      const prev = store.sessions.get(previousSessionId)
      if (prev && prev.userId === userId && prev.status === 'ACTIVE') {
        prev.status = 'RESTARTED'
        prev.updatedAt = now
      }
    }
    store.sessions.set(id, {
      id,
      userId,
      levelId,
      status: 'ACTIVE',
      moveCount: 0,
      score: 0,
      applesCollected: 0,
      usedUndo: false,
      starsEarned: null,
      revivesUsed: 0,
      hintsUsed: 0,
      boostersUsed: 0,
      invalidAttempts: 0,
      extraMovesGranted: 0,
      doubleScoreApplied: false,
      doubleCoinsApplied: false,
      coinsEarned: 0,
      checkpointMove: 0,
      checkpointScore: 0,
      checkpointTimestamp: now,
      state: { current: initialState, history: [] },
      checkpointState: initialState,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    })
    return { sessionId: id, state: initialState, history: [] as GameState[] }
  }

  await ensureExtendedSchema()
  await db.insert(gameProfiles).values({ userId }).onConflictDoNothing()
  const [profile] = await db.select().from(gameProfiles).where(eq(gameProfiles.userId, userId)).limit(1)
  if (!profile) throw new Error('Profile not found')
  if (levelId <= 50 && levelId > Math.min(50, profile.currentLevel)) {
    throw new Error('Level is locked')
  }

  if (previousSessionId) {
    await db
      .update(gameSessions)
      .set({ status: 'RESTARTED', updatedAt: now })
      .where(
        and(
          eq(gameSessions.id, previousSessionId),
          eq(gameSessions.userId, userId),
          eq(gameSessions.status, 'ACTIVE'),
        ),
      )
  }

  await db.insert(gameSessions).values({
    id,
    userId,
    levelId,
    status: 'ACTIVE',
    usedUndo: false,
    state: { current: initialState, history: [] },
    checkpointState: initialState,
    checkpointMove: 0,
    checkpointScore: 0,
    checkpointTimestamp: now,
  })

  return { sessionId: id, state: initialState, history: [] as GameState[] }
}

export async function moveGameAction(sessionId: string, direction: Direction) {
  const { userId } = await requireActor()
  if (typeof sessionId !== 'string' || sessionId.length > 64) throw new Error('Invalid session')
  if (!DIRECTIONS.includes(direction)) throw new Error('Invalid direction')

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const session = store.sessions.get(sessionId)
    if (!session || session.userId !== userId) throw new Error('Game session not found')
    const stored = session.state
    if (session.status !== 'ACTIVE') {
      return { state: stored.current, history: stored.history, event: 'blocked' as const }
    }

    const level = getLevel(session.levelId)
    const currentWithUndo: GameState = {
      ...stored.current,
      usedUndo: Boolean(session.usedUndo || stored.current.usedUndo),
    }
    const result = moveGame(level, currentWithUndo, direction)
    const acceptedMove = [
      'moved',
      'apple',
      'key',
      'teleport',
      'ice',
      'rescue',
      'incomplete-portal',
      'completed',
    ].includes(result.event)
    const history = acceptedMove ? [...stored.history, currentWithUndo].slice(-60) : stored.history
    const isFailed = result.state.status === 'failed'
    const isComplete = result.event === 'completed'
    const serverStars = isComplete ? calculateStars(level, result.state) : null
    const now = new Date()

    session.state = { current: result.state, history }
    if (!isFailed) {
      session.checkpointState = result.state
      session.checkpointMove = result.state.moves
      session.checkpointScore = result.state.score
      session.checkpointTimestamp = now
    }
    session.moveCount = result.state.moves
    session.score = result.state.score
    session.applesCollected = result.state.collectedApples
    session.invalidAttempts = result.state.invalidAttempts ?? session.invalidAttempts
    session.starsEarned = serverStars
    session.status = isFailed ? 'FAILED' : isComplete ? 'COMPLETED' : 'ACTIVE'
    session.updatedAt = now
    session.completedAt = isComplete ? now : null

    if (!isComplete) return { state: result.state, history, event: result.event }

    const profile = ensurePreviewProfile(userId)
    const economy = await getEconomyConfigServer()
    const isDaily = session.levelId >= 1000
    const lpKey = `${userId}:${session.levelId}`
    const prevProgress = store.levelProgress.get(lpKey)
    const firstCompletion = !prevProgress?.completedAt
    const stars = serverStars ?? calculateStars(level, result.state)
    const goldenDone = countGoldenCollected(level, result.state)

    let rewardCoins = 0
    if (isDaily) {
      const dateKey = getDailyChallengeDateKey()
      const dKey = `${userId}:${dateKey}`
      if (!store.dailyEntries.has(dKey)) {
        rewardCoins = economy.dailyChallengeCoins
        store.dailyEntries.set(dKey, {
          userId,
          dateKey,
          score: result.state.score,
          moves: result.state.moves,
          stars,
          coinsAwarded: rewardCoins,
          completedAt: now,
        })
        profile.streakDays += 1
        profile.bestStreak = Math.max(profile.bestStreak, profile.streakDays)
        profile.lastDailyAt = now
      }
    } else if (firstCompletion) {
      rewardCoins =
        economy.levelCompletionCoins +
        (stars === 3 ? economy.threeStarBonusCoins : 0) +
        goldenDone * economy.goldenAppleCoins
    }

    const nextCoins = profile.coins + rewardCoins
    const nextLevel =
      session.levelId <= 50 ? Math.min(50, Math.max(profile.currentLevel, session.levelId + 1)) : profile.currentLevel
    const bestScore = Math.max(prevProgress?.score ?? 0, result.state.score)
    const bestStars = Math.max(prevProgress?.stars ?? 0, stars)
    const bestMoves =
      prevProgress?.bestMoves == null
        ? result.state.moves
        : Math.min(prevProgress.bestMoves, result.state.moves)
    const scoreIncrease = Math.max(0, bestScore - (prevProgress?.score ?? 0))
    const starIncrease = isDaily ? 0 : Math.max(0, bestStars - (prevProgress?.stars ?? 0))
    const clearedWithoutUndo = !session.usedUndo && !result.state.usedUndo
    const newlyNoUndo = clearedWithoutUndo && !prevProgress?.noUndoClear
    const addedBirds = firstCompletion ? result.state.rescuedBirds?.length ?? 0 : 0

    profile.currentLevel = nextLevel
    profile.totalScore += scoreIncrease
    profile.totalStars += starIncrease
    profile.coins = nextCoins
    profile.applesCollected += firstCompletion ? result.state.collectedApples : 0
    profile.noUndoClears += newlyNoUndo ? 1 : 0
    profile.birdsRescued += addedBirds
    profile.updatedAt = now
    session.coinsEarned += rewardCoins

    store.levelProgress.set(lpKey, {
      userId,
      levelId: session.levelId,
      stars: bestStars,
      score: bestScore,
      bestMoves,
      bestRouteType: classifyRouteType(bestStars),
      noUndoClear: Boolean(prevProgress?.noUndoClear || clearedWithoutUndo),
      completedAt: prevProgress?.completedAt ?? now,
    })

    if (rewardCoins > 0) {
      store.walletTransactions.unshift({
        id: randomUUID(),
        userId,
        type: 'LEVEL_REWARD',
        amount: rewardCoins,
        balanceBefore: nextCoins - rewardCoins,
        balanceAfter: nextCoins,
        source: isDaily ? 'DAILY_CHALLENGE' : 'LEVEL_COMPLETION',
        referenceId: session.id,
        createdAt: now,
      })
      store.rewardTransactions.unshift({
        id: randomUUID(),
        userId,
        sessionId,
        levelId: session.levelId,
        rewardType: 'LEVEL_REWARD',
        amount: rewardCoins,
        multiplier: 1,
        source: isDaily ? 'DAILY_CHALLENGE' : 'LEVEL_COMPLETION',
        adProvider: null,
        adEventId: null,
        status: 'GRANTED',
        createdAt: now,
      })
    }

    await syncAchievementsServer(userId)

    return {
      state: result.state,
      history,
      event: result.event,
      completion: {
        stars,
        rewardCoins,
        balance: nextCoins,
        score: result.state.score,
        firstCompletion,
        currentLevel: nextLevel,
        noUndo: clearedWithoutUndo,
        profile: { ...profile },
      },
    }
  }

  await ensureExtendedSchema()
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(gameSessions)
      .where(and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, userId)))
      .for('update')
      .limit(1)
    if (!session) throw new Error('Game session not found')

    const stored = session.state
    if (session.status !== 'ACTIVE') {
      return { state: stored.current, history: stored.history, event: 'blocked' as const }
    }

    const level = getLevel(session.levelId)
    const currentWithUndo: GameState = {
      ...stored.current,
      usedUndo: Boolean(session.usedUndo || stored.current.usedUndo),
    }
    const result = moveGame(level, currentWithUndo, direction)
    const acceptedMove = [
      'moved',
      'apple',
      'key',
      'teleport',
      'ice',
      'rescue',
      'incomplete-portal',
      'completed',
    ].includes(result.event)
    const history = acceptedMove ? [...stored.history, currentWithUndo].slice(-60) : stored.history
    const isFailed = result.state.status === 'failed'
    const isComplete = result.event === 'completed'
    const serverStars = isComplete ? calculateStars(level, result.state) : null
    const now = new Date()

    await tx
      .update(gameSessions)
      .set({
        state: { current: result.state, history },
        checkpointState: isFailed ? session.checkpointState : result.state,
        checkpointMove: isFailed ? session.checkpointMove : result.state.moves,
        checkpointScore: isFailed ? session.checkpointScore : result.state.score,
        checkpointTimestamp: isFailed ? session.checkpointTimestamp : now,
        moveCount: result.state.moves,
        score: result.state.score,
        applesCollected: result.state.collectedApples,
        invalidAttempts: result.state.invalidAttempts ?? session.invalidAttempts,
        starsEarned: serverStars,
        status: isFailed ? 'FAILED' : isComplete ? 'COMPLETED' : 'ACTIVE',
        updatedAt: now,
        completedAt: isComplete ? now : null,
      })
      .where(and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, userId)))

    if (!isComplete) return { state: result.state, history, event: result.event }

    const [profile] = await tx
      .select()
      .from(gameProfiles)
      .where(eq(gameProfiles.userId, userId))
      .for('update')
      .limit(1)
    if (!profile) throw new Error('Player profile not found')

    const [previousProgress] = await tx
      .select()
      .from(levelProgress)
      .where(and(eq(levelProgress.userId, userId), eq(levelProgress.levelId, session.levelId)))
      .limit(1)
    const [configRow] = await tx
      .select()
      .from(economyConfigs)
      .where(eq(economyConfigs.configKey, 'default'))
      .limit(1)
    const economy = readEconomyConfig(configRow?.config)
    const isDaily = session.levelId >= 1000
    const firstCompletion = !previousProgress?.completedAt
    const stars = serverStars ?? calculateStars(level, result.state)
    const goldenDone = countGoldenCollected(level, result.state)

    let rewardCoins = 0
    if (isDaily) {
      const dateKey = getDailyChallengeDateKey()
      await tx
        .insert(dailyChallenges)
        .values({ dateKey, levelId: session.levelId, rewardCoins: economy.dailyChallengeCoins })
        .onConflictDoNothing()
      const [existingDaily] = await tx
        .select()
        .from(dailyChallengeEntries)
        .where(and(eq(dailyChallengeEntries.userId, userId), eq(dailyChallengeEntries.dateKey, dateKey)))
        .limit(1)
      if (!existingDaily) {
        rewardCoins = economy.dailyChallengeCoins
        await tx.insert(dailyChallengeEntries).values({
          userId,
          dateKey,
          score: result.state.score,
          moves: result.state.moves,
          stars,
          coinsAwarded: rewardCoins,
          completedAt: now,
        })
      }
    } else if (firstCompletion) {
      rewardCoins =
        economy.levelCompletionCoins +
        (stars === 3 ? economy.threeStarBonusCoins : 0) +
        goldenDone * economy.goldenAppleCoins
    }

    const nextCoins = profile.coins + rewardCoins
    const nextLevel =
      session.levelId <= 50 ? Math.min(50, Math.max(profile.currentLevel, session.levelId + 1)) : profile.currentLevel
    const bestScore = Math.max(previousProgress?.score ?? 0, result.state.score)
    const bestStars = Math.max(previousProgress?.stars ?? 0, stars)
    const bestMoves =
      previousProgress?.bestMoves == null
        ? result.state.moves
        : Math.min(previousProgress.bestMoves, result.state.moves)
    const scoreIncrease = Math.max(0, bestScore - (previousProgress?.score ?? 0))
    const starIncrease = isDaily ? 0 : Math.max(0, bestStars - (previousProgress?.stars ?? 0))
    const clearedWithoutUndo = !session.usedUndo && !result.state.usedUndo
    const newlyNoUndo = clearedWithoutUndo && !previousProgress?.noUndoClear
    const rescuedInRun = result.state.rescuedBirds?.length ?? 0
    const addedBirds = firstCompletion ? rescuedInRun : 0
    const nextNoUndoClears = profile.noUndoClears + (newlyNoUndo ? 1 : 0)
    const nextBirdsRescued = profile.birdsRescued + addedBirds
    const nextBestRouteType = classifyRouteType(bestStars)

    await tx
      .update(gameProfiles)
      .set({
        currentLevel: nextLevel,
        totalScore: Number(profile.totalScore) + scoreIncrease,
        totalStars: profile.totalStars + starIncrease,
        coins: nextCoins,
        applesCollected:
          profile.applesCollected + (firstCompletion ? result.state.collectedApples : 0),
        noUndoClears: nextNoUndoClears,
        birdsRescued: nextBirdsRescued,
        streakDays: isDaily && rewardCoins > 0 ? (profile.streakDays ?? 0) + 1 : profile.streakDays ?? 0,
        bestStreak:
          isDaily && rewardCoins > 0
            ? Math.max(profile.bestStreak ?? 0, (profile.streakDays ?? 0) + 1)
            : profile.bestStreak ?? 0,
        lastDailyAt: isDaily ? now : profile.lastDailyAt,
        updatedAt: now,
      })
      .where(eq(gameProfiles.userId, userId))

    if (previousProgress) {
      await tx
        .update(levelProgress)
        .set({
          stars: bestStars,
          score: bestScore,
          bestMoves,
          bestRouteType: nextBestRouteType,
          noUndoClear: Boolean(previousProgress.noUndoClear || clearedWithoutUndo),
          completedAt: previousProgress.completedAt ?? now,
        })
        .where(and(eq(levelProgress.userId, userId), eq(levelProgress.levelId, session.levelId)))
    } else {
      await tx.insert(levelProgress).values({
        userId,
        levelId: session.levelId,
        stars,
        score: result.state.score,
        bestMoves: result.state.moves,
        bestRouteType: classifyRouteType(stars),
        noUndoClear: clearedWithoutUndo,
        completedAt: now,
      })
    }

    if (rewardCoins > 0) {
      await tx
        .update(gameSessions)
        .set({ coinsEarned: (session.coinsEarned ?? 0) + rewardCoins })
        .where(eq(gameSessions.id, sessionId))
      await tx.insert(walletTransactions).values({
        id: randomUUID(),
        userId,
        type: 'LEVEL_REWARD',
        amount: rewardCoins,
        balanceBefore: profile.coins,
        balanceAfter: nextCoins,
        source: isDaily ? 'DAILY_CHALLENGE' : 'LEVEL_COMPLETION',
        referenceId: session.id,
      })
      await tx.insert(rewardTransactions).values({
        id: randomUUID(),
        userId,
        sessionId,
        levelId: session.levelId,
        rewardType: 'LEVEL_REWARD',
        amount: rewardCoins,
        multiplier: 1,
        source: isDaily ? 'DAILY_CHALLENGE' : 'LEVEL_COMPLETION',
        status: 'GRANTED',
      })
    }

    await syncAchievementsServer(userId)

    return {
      state: result.state,
      history,
      event: result.event,
      completion: {
        stars,
        rewardCoins,
        balance: nextCoins,
        score: result.state.score,
        firstCompletion,
        currentLevel: nextLevel,
        noUndo: clearedWithoutUndo,
        profile: {
          coins: nextCoins,
          totalScore: Number(profile.totalScore) + scoreIncrease,
          totalStars: profile.totalStars + starIncrease,
          applesCollected:
            profile.applesCollected + (firstCompletion ? result.state.collectedApples : 0),
          rewardedAdsWatched: profile.rewardedAdsWatched,
          noUndoClears: nextNoUndoClears,
          birdsRescued: nextBirdsRescued,
          settings: profile.settings,
          currentLevel: nextLevel,
        },
      },
    }
  })
}

export async function undoGameAction(sessionId: string) {
  const { userId } = await requireActor()
  if (typeof sessionId !== 'string' || sessionId.length > 64) throw new Error('Invalid session')

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const session = store.sessions.get(sessionId)
    if (!session || session.userId !== userId || !['ACTIVE', 'FAILED'].includes(session.status)) {
      throw new Error('Game session cannot be undone')
    }
    const stored = session.state
    const nextState: GameState =
      session.status === 'FAILED'
        ? {
            ...stored.current,
            status: stored.current.moves > 0 ? 'playing' : 'ready',
            failureCause: null,
            usedUndo: true,
            lastComboPoints: 0,
            lastEventDetail: '',
            feedback: 'Stepped back safely — choose another turn.',
          }
        : stored.history.at(-1)
          ? {
              ...stored.history.at(-1)!,
              usedUndo: true,
              feedback: 'Step undone.',
            }
          : stored.current
    const nextHistory =
      session.status === 'FAILED' ? stored.history : stored.history.slice(0, -1)
    session.state = { current: nextState, history: nextHistory }
    session.checkpointState = nextState
    session.usedUndo = true
    session.status = 'ACTIVE'
    session.updatedAt = new Date()
    return { state: nextState, history: nextHistory }
  }

  await ensureExtendedSchema()
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(gameSessions)
      .where(and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, userId)))
      .for('update')
      .limit(1)
    if (!session || !['ACTIVE', 'FAILED'].includes(session.status)) {
      throw new Error('Game session cannot be undone')
    }

    const stored = session.state
    if (session.status === 'FAILED') {
      const state: GameState = {
        ...stored.current,
        status: stored.current.moves > 0 ? 'playing' : 'ready',
        failureCause: null,
        usedUndo: true,
        lastComboPoints: 0,
        lastEventDetail: '',
        feedback: 'Stepped back safely — choose another turn.',
      }
      await tx
        .update(gameSessions)
        .set({
          state: { current: state, history: stored.history },
          checkpointState: state,
          moveCount: state.moves,
          score: state.score,
          applesCollected: state.collectedApples,
          usedUndo: true,
          status: 'ACTIVE',
          updatedAt: new Date(),
        })
        .where(and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, userId)))
      return { state, history: stored.history }
    }

    const previous = stored.history.at(-1)
    if (!previous) return { state: stored.current, history: stored.history }
    const history = stored.history.slice(0, -1)
    const restored: GameState = {
      ...previous,
      usedUndo: true,
      feedback: 'Step undone.',
    }
    await tx
      .update(gameSessions)
      .set({
        state: { current: restored, history },
        checkpointState: restored,
        moveCount: restored.moves,
        score: restored.score,
        applesCollected: restored.collectedApples,
        usedUndo: true,
        status: 'ACTIVE',
        updatedAt: new Date(),
      })
      .where(and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, userId)))
    return { state: restored, history }
  })
}

export async function activateSessionBoosterAction(sessionId: string, booster: BoosterType) {
  const { userId } = await requireActor()
  const keyMap = {
    SAFE_MOVE: 'safeMove',
    EXTRA_MOVE: 'extraMove',
    REMOVE_OBSTACLE: 'removeObstacle',
  } as const
  const invKey = keyMap[booster]

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const profile = ensurePreviewProfile(userId)
    const session = store.sessions.get(sessionId)
    if (!session || session.userId !== userId) throw new Error('Session not found')
    if ((profile.boosters[invKey] ?? 0) <= 0) {
      return { applied: false, error: 'No charges left. Purchase more in the Acorn Shop!' }
    }
    const level = getLevel(session.levelId)
    const res = applyBoosterEffect(level, session.state.current, booster)
    if (!res.applied) return { applied: false, error: res.detail }
    profile.boosters[invKey] -= 1
    session.state = { current: res.nextState, history: session.state.history }
    session.boostersUsed += 1
    session.updatedAt = new Date()
    await logEconomyEvent({ userId, sessionId, eventName: 'booster_used', metadata: { booster } })
    return { applied: true, state: res.nextState, detail: res.detail, boosters: profile.boosters }
  }

  await ensureExtendedSchema()
  const [profile] = await db.select().from(gameProfiles).where(eq(gameProfiles.userId, userId)).limit(1)
  const [session] = await db
    .select()
    .from(gameSessions)
    .where(and(eq(gameSessions.id, sessionId), eq(gameSessions.userId, userId)))
    .limit(1)
  if (!profile || !session) throw new Error('Session not found')
  const boosters = profile.boosters ?? { safeMove: 0, extraMove: 0, removeObstacle: 0 }
  if ((boosters[invKey] ?? 0) <= 0) {
    return { applied: false, error: 'No charges left. Purchase more in the Acorn Shop!' }
  }
  const res = applyBoosterEffect(getLevel(session.levelId), session.state.current, booster)
  if (!res.applied) return { applied: false, error: res.detail }
  const nextBoosters = { ...boosters, [invKey]: boosters[invKey] - 1 }
  await db.update(gameProfiles).set({ boosters: nextBoosters }).where(eq(gameProfiles.userId, userId))
  await db
    .update(gameSessions)
    .set({
      state: { current: res.nextState, history: session.state.history },
      boostersUsed: (session.boostersUsed ?? 0) + 1,
      updatedAt: new Date(),
    })
    .where(eq(gameSessions.id, sessionId))
  await logEconomyEvent({ userId, sessionId, eventName: 'booster_used', metadata: { booster } })
  return { applied: true, state: res.nextState, detail: res.detail, boosters: nextBoosters }
}

export async function buyHintWithCoinsAction(sessionId: string) {
  const { userId } = await requireActor()
  const config = await getEconomyConfigServer()
  const debit = await debitCoinsServer({
    userId,
    amount: config.hintCoinCost,
    type: 'DEBIT',
    source: 'HINT_PURCHASE',
    referenceId: sessionId,
  })
  if (!debit.ok) return { ok: false as const, error: debit.error }
  await logEconomyEvent({ userId, sessionId, eventName: 'hint_used', metadata: { method: 'COINS', cost: config.hintCoinCost } })
  return { ok: true as const, balance: debit.balanceAfter }
}

export async function updatePlayerSettingsAction(settings: PlayerSettings) {
  const { userId } = await requireActor()
  if (
    typeof settings?.soundEnabled !== 'boolean' ||
    typeof settings?.musicEnabled !== 'boolean' ||
    typeof settings?.leaderboardOptIn !== 'boolean'
  ) {
    throw new Error('Invalid settings')
  }
  const sanitized: PlayerSettings = {
    soundEnabled: settings.soundEnabled,
    musicEnabled: settings.musicEnabled,
    leaderboardOptIn: settings.leaderboardOptIn,
    safeHint: Boolean(settings.safeHint),
    hapticsEnabled: settings.hapticsEnabled !== false,
  }
  if (!isDatabaseConfigured) {
    const profile = ensurePreviewProfile(userId)
    profile.settings = sanitized
    profile.updatedAt = new Date()
    return sanitized
  }
  await ensureExtendedSchema()
  await db.insert(gameProfiles).values({ userId }).onConflictDoNothing()
  await db
    .update(gameProfiles)
    .set({ settings: sanitized, updatedAt: new Date() })
    .where(eq(gameProfiles.userId, userId))
  return sanitized
}

export async function abandonGameAction(sessionId: string) {
  const { userId } = await requireActor()
  if (typeof sessionId !== 'string' || sessionId.length > 64) return
  if (!isDatabaseConfigured) {
    const sess = getPreviewStore().sessions.get(sessionId)
    if (sess && sess.userId === userId && sess.status === 'ACTIVE') {
      sess.status = 'ABANDONED'
      sess.updatedAt = new Date()
    }
    return
  }
  await db
    .update(gameSessions)
    .set({ status: 'ABANDONED', updatedAt: new Date() })
    .where(
      and(
        eq(gameSessions.id, sessionId),
        eq(gameSessions.userId, userId),
        eq(gameSessions.status, 'ACTIVE'),
      ),
    )
}
