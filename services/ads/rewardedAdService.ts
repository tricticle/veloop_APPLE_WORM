import { randomUUID } from 'node:crypto'
import { and, count, desc, eq, gte } from 'drizzle-orm'
import { db, ensureExtendedSchema, isDatabaseConfigured } from '@/lib/db'
import { ensurePreviewProfile, getPreviewStore } from '@/lib/db/preview-store'
import {
  adOpportunities,
  gameProfiles,
  gameSessions,
  rewardTransactions,
} from '@/lib/db/schema'
import { reviveStateFromCheckpoint, type GameState } from '@/lib/game/engine'
import { getLevel } from '@/lib/game/levels'
import type { EconomyConfig } from '@/lib/game/economy-config'
import type { BoosterInventory } from '@/lib/game/types'
import { REWARD_PLACEMENTS, type RewardPlacement } from '@/lib/game/reward-types'
import {
  creditCoinsServer,
  getEconomyConfigServer,
  logEconomyEvent,
  syncAchievementsServer,
} from '@/lib/server/economy-service'
import { adProviderAdapter } from './adProviderAdapter'

export type OpportunityEligibility = {
  placement: RewardPlacement
  eligible: boolean
  reason: string | null
  cooldownRemainingSeconds: number
  dailyUsed: number
  dailyCap: number
  hourlyUsed: number
  hourlyCap: number
  sessionUsed: number
  sessionCap: number
  rewardSummary: string
}

export type ClaimResult = {
  ok: true
  status: 'GRANTED' | 'ALREADY_GRANTED'
  rewardType: RewardPlacement
  coinsAwarded: number
  scoreAwarded: number
  newBalance: number
  message: string
  updatedState?: GameState
  grantedBooster?: keyof BoosterInventory
} | {
  ok: false
  code: number
  error: string
}

function summarizeReward(placement: RewardPlacement, config: EconomyConfig): string {
  switch (placement) {
    case 'REVIVE':
      return 'Revive at last safe checkpoint (+5 moves on move/time fail)'
    case 'DOUBLE_SCORE':
      return `${config.doubleScoreMultiplier}x Final Level Score`
    case 'DOUBLE_COINS':
      return `${config.doubleCoinsMultiplier}x Level Completion Acorns`
    case 'EXTRA_MOVES':
      return `+${config.extraMoves} Extra Moves`
    case 'HINT':
      return '2 Free Optimal Path Hints'
    case 'BOOSTER':
      return '+1 Safe Move Shield Booster'
    case 'DAILY_REWARD':
      return `+${Math.max(40, config.levelCompletionCoins * 2)} Bonus Acorns`
  }
}

export function isPlacementEnabled(placement: RewardPlacement, config: EconomyConfig): boolean {
  switch (placement) {
    case 'REVIVE':
      return config.reviveEnabled
    case 'DOUBLE_SCORE':
      return config.doubleScoreEnabled
    case 'DOUBLE_COINS':
      return config.doubleCoinsEnabled
    case 'EXTRA_MOVES':
      return config.extraMovesEnabled
    case 'HINT':
      return config.hintEnabled
    case 'BOOSTER':
      return config.boosterEnabled
    case 'DAILY_REWARD':
      return true
  }
}

export async function getEligibilityOverview(userId: string, sessionId?: string | null): Promise<{
  adsAvailable: boolean
  cooldownRemainingSeconds: number
  dailyUsed: number
  dailyCap: number
  hourlyUsed: number
  hourlyCap: number
  placements: OpportunityEligibility[]
}> {
  const config = await getEconomyConfigServer()
  const now = new Date()
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000)
  const adsAvailable = config.adProvider !== 'UNCONFIGURED' && adProviderAdapter.configured

  let dailyUsed = 0
  let hourlyUsed = 0
  let sessionUsed = 0
  let latestOppAt: Date | null = null

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const userOpps = Array.from(store.adOpportunities.values()).filter((o) => o.userId === userId)
    dailyUsed = userOpps.filter((o) => o.createdAt >= dayAgo && o.status !== 'REJECTED').length
    hourlyUsed = userOpps.filter((o) => o.createdAt >= hourAgo && o.status !== 'REJECTED').length
    if (sessionId) {
      sessionUsed = userOpps.filter((o) => o.sessionId === sessionId && o.status !== 'REJECTED').length
    }
    latestOppAt =
      userOpps
        .filter((o) => o.status !== 'REJECTED')
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.createdAt ?? null
  } else {
    await ensureExtendedSchema()
    const [dRows, hRows, latestRows] = await Promise.all([
      db
        .select({ value: count() })
        .from(adOpportunities)
        .where(and(eq(adOpportunities.userId, userId), gte(adOpportunities.createdAt, dayAgo))),
      db
        .select({ value: count() })
        .from(adOpportunities)
        .where(and(eq(adOpportunities.userId, userId), gte(adOpportunities.createdAt, hourAgo))),
      db
        .select({ createdAt: adOpportunities.createdAt })
        .from(adOpportunities)
        .where(eq(adOpportunities.userId, userId))
        .orderBy(desc(adOpportunities.createdAt))
        .limit(1),
    ])
    dailyUsed = Number(dRows[0]?.value ?? 0)
    hourlyUsed = Number(hRows[0]?.value ?? 0)
    latestOppAt = latestRows[0]?.createdAt ?? null
    if (sessionId) {
      const [sRow] = await db
        .select({ value: count() })
        .from(adOpportunities)
        .where(and(eq(adOpportunities.userId, userId), eq(adOpportunities.sessionId, sessionId)))
      sessionUsed = Number(sRow?.value ?? 0)
    }
  }

  const cooldownRemainingSeconds = latestOppAt
    ? Math.max(
        0,
        Math.ceil(
          (config.minimumSecondsBetweenRewardedAds * 1000 - (now.getTime() - latestOppAt.getTime())) / 1000,
        ),
      )
    : 0

  const placements: OpportunityEligibility[] = REWARD_PLACEMENTS.map((placement) => {
    let reason: string | null = null
    if (!adsAvailable) reason = 'Ad provider is disabled by administrator.'
    else if (!isPlacementEnabled(placement, config)) reason = 'Disabled in economy rules.'
    else if (cooldownRemainingSeconds > 0) reason = `Cooldown active: try again in ${cooldownRemainingSeconds}s.`
    else if (dailyUsed >= config.dailyRewardedAdCap) reason = 'Daily rewarded ad limit reached.'
    else if (hourlyUsed >= config.hourlyRewardedAdCap) reason = 'Hourly rewarded ad limit reached.'
    else if (sessionId && sessionUsed >= config.sessionRewardedAdCap) {
      reason = 'Per-session rewarded ad cap reached.'
    }

    return {
      placement,
      eligible: reason === null,
      reason,
      cooldownRemainingSeconds,
      dailyUsed,
      dailyCap: config.dailyRewardedAdCap,
      hourlyUsed,
      hourlyCap: config.hourlyRewardedAdCap,
      sessionUsed,
      sessionCap: config.sessionRewardedAdCap,
      rewardSummary: summarizeReward(placement, config),
    }
  })

  return {
    adsAvailable,
    cooldownRemainingSeconds,
    dailyUsed,
    dailyCap: config.dailyRewardedAdCap,
    hourlyUsed,
    hourlyCap: config.hourlyRewardedAdCap,
    placements,
  }
}

export async function requestRewardedAdOpportunity(params: {
  userId: string
  placement: RewardPlacement
  sessionId?: string | null
  levelId?: number | null
}) {
  const config = await getEconomyConfigServer()
  if (!isPlacementEnabled(params.placement, config)) {
    return { status: 'DISABLED' as const, error: `${params.placement} ads are disabled.` }
  }
  if (config.adProvider === 'UNCONFIGURED' || !adProviderAdapter.configured) {
    return { status: 'AD_UNAVAILABLE' as const, error: 'Ad provider unavailable.' }
  }

  const now = new Date()
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000)
  let resolvedSessionId: string | null = params.sessionId ?? null
  let resolvedLevelId: number | null = params.levelId ?? null

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    ensurePreviewProfile(params.userId)
    if (resolvedSessionId) {
      const sess = store.sessions.get(resolvedSessionId)
      if (!sess || sess.userId !== params.userId) {
        return { status: 'NOT_FOUND' as const, error: 'Game session not found.' }
      }
      resolvedLevelId = sess.levelId
      if (params.placement === 'REVIVE' && sess.revivesUsed >= config.maxRevivesPerLevel) {
        return { status: 'LIMIT_REACHED' as const, error: 'Max revives per level reached.' }
      }
      if (params.placement === 'DOUBLE_SCORE' && sess.doubleScoreApplied) {
        return { status: 'LIMIT_REACHED' as const, error: 'Score already doubled for this level.' }
      }
      if (params.placement === 'DOUBLE_COINS' && sess.doubleCoinsApplied) {
        return { status: 'LIMIT_REACHED' as const, error: 'Coins already doubled for this level.' }
      }
    }

    const userOpps = Array.from(store.adOpportunities.values()).filter(
      (o) => o.userId === params.userId && o.status !== 'REJECTED',
    )
    const latest = userOpps.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]
    if (latest && now.getTime() - latest.createdAt.getTime() < config.minimumSecondsBetweenRewardedAds * 1000) {
      const waitSec = Math.ceil(
        (config.minimumSecondsBetweenRewardedAds * 1000 - (now.getTime() - latest.createdAt.getTime())) / 1000,
      )
      return { status: 'COOLDOWN' as const, retryAfterSeconds: waitSec, error: `Try again in ${waitSec}s.` }
    }
    if (userOpps.filter((o) => o.createdAt >= dayAgo).length >= config.dailyRewardedAdCap) {
      return { status: 'LIMIT_REACHED' as const, error: 'Daily rewarded ad limit reached.' }
    }
    if (userOpps.filter((o) => o.createdAt >= hourAgo).length >= config.hourlyRewardedAdCap) {
      return { status: 'LIMIT_REACHED' as const, error: 'Hourly rewarded ad limit reached.' }
    }
    if (
      resolvedSessionId &&
      userOpps.filter((o) => o.sessionId === resolvedSessionId).length >= config.sessionRewardedAdCap
    ) {
      return { status: 'LIMIT_REACHED' as const, error: 'Session rewarded ad cap reached.' }
    }

    const opportunityId = randomUUID()
    const providerResult = await adProviderAdapter.startRewardedAd({
      opportunityId,
      placement: params.placement,
      sessionId: resolvedSessionId,
      userId: params.userId,
      providerMode: config.adProvider,
    })

    if (providerResult.status === 'AD_UNAVAILABLE') {
      await logEconomyEvent({
        userId: params.userId,
        sessionId: resolvedSessionId,
        eventName: 'reward_failed',
        placement: params.placement,
        metadata: { reason: 'AD_UNAVAILABLE' },
      })
      return { status: 'AD_UNAVAILABLE' as const, error: 'Ad provider unavailable.' }
    }

    store.adOpportunities.set(opportunityId, {
      id: opportunityId,
      userId: params.userId,
      sessionId: resolvedSessionId,
      levelId: resolvedLevelId,
      placement: params.placement,
      status: 'AD_STARTED',
      expiresAt: new Date(now.getTime() + 5 * 60_000),
      adProvider: providerResult.provider,
      adEventId: null,
      createdAt: now,
    })

    await logEconomyEvent({
      userId: params.userId,
      sessionId: resolvedSessionId,
      eventName: 'ad_opportunity_shown',
      placement: params.placement,
      metadata: { opportunityId, provider: providerResult.provider },
    })
    await logEconomyEvent({
      userId: params.userId,
      sessionId: resolvedSessionId,
      eventName: 'rewarded_ad_started',
      placement: params.placement,
      metadata: { opportunityId, provider: providerResult.provider },
    })

    return {
      status: 'AD_STARTED' as const,
      opportunityId,
      provider: providerResult.provider,
      providerSessionId: providerResult.providerSessionId,
      challengeToken: providerResult.challengeToken,
      watchDurationSeconds: providerResult.watchDurationSeconds,
      rewardSummary: summarizeReward(params.placement, config),
    }
  }

  await ensureExtendedSchema()
  if (resolvedSessionId) {
    const [gs] = await db
      .select()
      .from(gameSessions)
      .where(and(eq(gameSessions.id, resolvedSessionId), eq(gameSessions.userId, params.userId)))
      .limit(1)
    if (!gs) return { status: 'NOT_FOUND' as const, error: 'Game session not found.' }
    resolvedLevelId = gs.levelId
    if (params.placement === 'REVIVE' && (gs.revivesUsed ?? 0) >= config.maxRevivesPerLevel) {
      return { status: 'LIMIT_REACHED' as const, error: 'Max revives per level reached.' }
    }
    if (params.placement === 'DOUBLE_SCORE' && gs.doubleScoreApplied) {
      return { status: 'LIMIT_REACHED' as const, error: 'Score already doubled for this level.' }
    }
    if (params.placement === 'DOUBLE_COINS' && gs.doubleCoinsApplied) {
      return { status: 'LIMIT_REACHED' as const, error: 'Coins already doubled for this level.' }
    }
  }

  const reservation = await db.transaction(async (tx) => {
    await tx.insert(gameProfiles).values({ userId: params.userId }).onConflictDoNothing()
    await tx
      .select({ userId: gameProfiles.userId })
      .from(gameProfiles)
      .where(eq(gameProfiles.userId, params.userId))
      .for('update')
      .limit(1)

    const [latest] = await tx
      .select({ createdAt: adOpportunities.createdAt })
      .from(adOpportunities)
      .where(eq(adOpportunities.userId, params.userId))
      .orderBy(desc(adOpportunities.createdAt))
      .limit(1)

    if (
      latest &&
      now.getTime() - latest.createdAt.getTime() < config.minimumSecondsBetweenRewardedAds * 1000
    ) {
      const waitSec = Math.ceil(
        (config.minimumSecondsBetweenRewardedAds * 1000 - (now.getTime() - latest.createdAt.getTime())) / 1000,
      )
      return { status: 'COOLDOWN' as const, retryAfterSeconds: waitSec }
    }

    const [dailyCount] = await tx
      .select({ value: count() })
      .from(adOpportunities)
      .where(and(eq(adOpportunities.userId, params.userId), gte(adOpportunities.createdAt, dayAgo)))
    if (Number(dailyCount?.value ?? 0) >= config.dailyRewardedAdCap) {
      return { status: 'LIMIT_REACHED' as const, reason: 'Daily cap reached.' }
    }

    const [hourlyCount] = await tx
      .select({ value: count() })
      .from(adOpportunities)
      .where(and(eq(adOpportunities.userId, params.userId), gte(adOpportunities.createdAt, hourAgo)))
    if (Number(hourlyCount?.value ?? 0) >= config.hourlyRewardedAdCap) {
      return { status: 'LIMIT_REACHED' as const, reason: 'Hourly cap reached.' }
    }

    if (resolvedSessionId) {
      const [sessionCount] = await tx
        .select({ value: count() })
        .from(adOpportunities)
        .where(
          and(eq(adOpportunities.userId, params.userId), eq(adOpportunities.sessionId, resolvedSessionId)),
        )
      if (Number(sessionCount?.value ?? 0) >= config.sessionRewardedAdCap) {
        return { status: 'LIMIT_REACHED' as const, reason: 'Session cap reached.' }
      }
    }

    const opportunityId = randomUUID()
    await tx.insert(adOpportunities).values({
      id: opportunityId,
      userId: params.userId,
      sessionId: resolvedSessionId,
      levelId: resolvedLevelId,
      placement: params.placement,
      status: 'REQUESTED',
      expiresAt: new Date(now.getTime() + 5 * 60_000),
    })
    return { status: 'CREATED' as const, opportunityId }
  })

  if (reservation.status === 'COOLDOWN') {
    return {
      status: 'COOLDOWN' as const,
      retryAfterSeconds: reservation.retryAfterSeconds,
      error: `Cooldown active. Try again in ${reservation.retryAfterSeconds}s.`,
    }
  }
  if (reservation.status === 'LIMIT_REACHED') {
    return { status: 'LIMIT_REACHED' as const, error: reservation.reason ?? 'Rewarded ad cap reached.' }
  }

  const providerResult = await adProviderAdapter.startRewardedAd({
    opportunityId: reservation.opportunityId,
    placement: params.placement,
    sessionId: resolvedSessionId,
    userId: params.userId,
    providerMode: config.adProvider,
  })

  if (providerResult.status === 'AD_UNAVAILABLE') {
    await db
      .update(adOpportunities)
      .set({ status: 'REJECTED', adProvider: 'UNAVAILABLE' })
      .where(eq(adOpportunities.id, reservation.opportunityId))
    return { status: 'AD_UNAVAILABLE' as const, error: 'Ad provider unavailable.' }
  }

  await db
    .update(adOpportunities)
    .set({ status: 'AD_STARTED', adProvider: providerResult.provider })
    .where(eq(adOpportunities.id, reservation.opportunityId))

  await logEconomyEvent({
    userId: params.userId,
    sessionId: resolvedSessionId,
    eventName: 'ad_opportunity_shown',
    placement: params.placement,
    metadata: { opportunityId: reservation.opportunityId, provider: providerResult.provider },
  })
  await logEconomyEvent({
    userId: params.userId,
    sessionId: resolvedSessionId,
    eventName: 'rewarded_ad_started',
    placement: params.placement,
    metadata: { opportunityId: reservation.opportunityId, provider: providerResult.provider },
  })

  return {
    status: 'AD_STARTED' as const,
    opportunityId: reservation.opportunityId,
    provider: providerResult.provider,
    providerSessionId: providerResult.providerSessionId,
    challengeToken: providerResult.challengeToken,
    watchDurationSeconds: providerResult.watchDurationSeconds,
    rewardSummary: summarizeReward(params.placement, config),
  }
}

export async function verifyAndClaimRewardedAd(params: {
  userId: string
  opportunityId: string
  adEventId: string
  challengeToken: string
  completed: boolean
  skippedEarly?: boolean
}): Promise<ClaimResult> {
  const config = await getEconomyConfigServer()

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const opp = store.adOpportunities.get(params.opportunityId)
    if (!opp || opp.userId !== params.userId) {
      return { ok: false, code: 404, error: 'Ad opportunity not found.' }
    }
    if (opp.status === 'GRANTED' && opp.adEventId === params.adEventId) {
      const profile = ensurePreviewProfile(params.userId)
      return {
        ok: true,
        status: 'ALREADY_GRANTED',
        rewardType: opp.placement as RewardPlacement,
        coinsAwarded: 0,
        scoreAwarded: 0,
        newBalance: profile.coins,
        message: 'Reward already claimed.',
      }
    }
    if (opp.status === 'GRANTED' || store.usedAdEventIds.has(params.adEventId)) {
      return { ok: false, code: 409, error: 'Duplicate ad event rejected (idempotency guard).' }
    }
    if (new Date() > opp.expiresAt) {
      opp.status = 'EXPIRED'
      return { ok: false, code: 410, error: 'Rewarded ad session expired.' }
    }

    const verify = await adProviderAdapter.verifyReward({
      opportunityId: opp.id,
      adEventId: params.adEventId,
      placement: opp.placement as RewardPlacement,
      userId: params.userId,
      challengeToken: params.challengeToken,
      completed: params.completed,
      skippedEarly: params.skippedEarly,
    })

    if (!verify.verified) {
      opp.status = 'REJECTED'
      await logEconomyEvent({
        userId: params.userId,
        sessionId: opp.sessionId,
        eventName: 'reward_failed',
        placement: opp.placement,
        metadata: { reason: verify.reason },
      })
      return {
        ok: false,
        code: 400,
        error:
          verify.reason === 'INCOMPLETE'
            ? 'Reward not completed — watch the full sponsor preview to claim.'
            : 'Invalid or expired ad verification token.',
      }
    }

    await logEconomyEvent({
      userId: params.userId,
      sessionId: opp.sessionId,
      eventName: 'rewarded_ad_completed',
      placement: opp.placement,
      metadata: { adEventId: params.adEventId },
    })

    store.usedAdEventIds.add(params.adEventId)
    opp.status = 'GRANTED'
    opp.adEventId = params.adEventId

    const profile = ensurePreviewProfile(params.userId)
    profile.rewardedAdsWatched += 1
    profile.updatedAt = new Date()

    const placement = opp.placement as RewardPlacement
    let coinsAwarded = 0
    let scoreAwarded = 0
    let updatedState: GameState | undefined
    let grantedBooster: keyof BoosterInventory | undefined
    let message = 'Reward granted!'

    const sess = opp.sessionId ? store.sessions.get(opp.sessionId) : undefined

    if (placement === 'REVIVE' && sess) {
      const level = getLevel(sess.levelId)
      const revived = reviveStateFromCheckpoint(
        level,
        sess.checkpointState,
        sess.state.current,
        config.extraMoves,
      )
      sess.state = { current: revived, history: sess.state.history }
      sess.checkpointState = revived
      sess.revivesUsed += 1
      sess.status = 'ACTIVE'
      sess.updatedAt = new Date()
      updatedState = revived
      message = revived.feedback
      await logEconomyEvent({ userId: params.userId, sessionId: sess.id, eventName: 'revive_used', placement })
    } else if (placement === 'EXTRA_MOVES' && sess) {
      const revived = reviveStateFromCheckpoint(
        getLevel(sess.levelId),
        sess.state.current,
        sess.state.current,
        config.extraMoves,
      )
      revived.extraMovesGranted = (sess.state.current.extraMovesGranted ?? 0) + config.extraMoves
      revived.status = 'playing'
      revived.failureCause = null
      revived.feedback = `+${config.extraMoves} bonus moves added!`
      sess.state = { current: revived, history: sess.state.history }
      sess.extraMovesGranted += config.extraMoves
      sess.status = 'ACTIVE'
      sess.updatedAt = new Date()
      updatedState = revived
      message = `+${config.extraMoves} bonus moves added to this level!`
      await logEconomyEvent({ userId: params.userId, sessionId: sess.id, eventName: 'extra_moves_used', placement })
    } else if (placement === 'DOUBLE_SCORE' && sess && !sess.doubleScoreApplied) {
      const mult = Math.max(2, config.doubleScoreMultiplier)
      scoreAwarded = Math.max(100, sess.score * (mult - 1))
      sess.score += scoreAwarded
      sess.doubleScoreApplied = true
      profile.totalScore += scoreAwarded
      const lp = store.levelProgress.get(`${params.userId}:${sess.levelId}`)
      if (lp && sess.score > lp.score) lp.score = sess.score
      updatedState = { ...sess.state.current, score: sess.score }
      sess.state = { current: updatedState, history: sess.state.history }
      message = `Score doubled to ${sess.score.toLocaleString()} pts!`
      await logEconomyEvent({ userId: params.userId, sessionId: sess.id, eventName: 'double_score_used', placement })
    } else if (placement === 'DOUBLE_COINS') {
      const base = Math.max(config.levelCompletionCoins, sess?.coinsEarned || config.levelCompletionCoins)
      coinsAwarded = base * Math.max(1, config.doubleCoinsMultiplier - 1)
      if (sess) {
        sess.doubleCoinsApplied = true
        sess.coinsEarned += coinsAwarded
      }
      await creditCoinsServer({
        userId: params.userId,
        amount: coinsAwarded,
        type: 'AD_REWARD',
        source: 'DOUBLE_COINS_AD',
        referenceId: opp.id,
      })
      message = `+${coinsAwarded} Bonus Acorns added!`
      await logEconomyEvent({ userId: params.userId, sessionId: opp.sessionId, eventName: 'double_coins_used', placement })
    } else if (placement === 'BOOSTER') {
      profile.boosters.safeMove = (profile.boosters.safeMove ?? 0) + 1
      grantedBooster = 'safeMove'
      message = '+1 Safe Move Shield added to your inventory!'
      await logEconomyEvent({ userId: params.userId, sessionId: opp.sessionId, eventName: 'booster_used', placement })
    } else if (placement === 'HINT') {
      coinsAwarded = Math.min(config.hintCoinCost, 30)
      await creditCoinsServer({
        userId: params.userId,
        amount: coinsAwarded,
        type: 'AD_REWARD',
        source: 'HINT_AD_GRANT',
        referenceId: opp.id,
      })
      message = `Hint unlocked + ${coinsAwarded} bonus acorns!`
      await logEconomyEvent({ userId: params.userId, sessionId: opp.sessionId, eventName: 'hint_used', placement })
    } else {
      coinsAwarded = Math.max(40, config.levelCompletionCoins * 2)
      await creditCoinsServer({
        userId: params.userId,
        amount: coinsAwarded,
        type: 'AD_REWARD',
        source: 'DAILY_REWARD_AD',
        referenceId: opp.id,
      })
      message = `+${coinsAwarded} Bonus Acorns claimed!`
    }

    store.rewardTransactions.unshift({
      id: randomUUID(),
      userId: params.userId,
      sessionId: opp.sessionId,
      levelId: opp.levelId,
      rewardType: placement,
      amount: coinsAwarded || scoreAwarded || 1,
      multiplier: placement === 'DOUBLE_SCORE' || placement === 'DOUBLE_COINS' ? 2 : 1,
      source: `AD_${placement}`,
      adProvider: verify.provider,
      adEventId: params.adEventId,
      status: 'GRANTED',
      createdAt: new Date(),
    })

    await logEconomyEvent({
      userId: params.userId,
      sessionId: opp.sessionId,
      eventName: 'reward_claimed',
      placement,
      metadata: { coinsAwarded, scoreAwarded, adEventId: params.adEventId },
    })
    await syncAchievementsServer(params.userId)

    return {
      ok: true,
      status: 'GRANTED',
      rewardType: placement,
      coinsAwarded,
      scoreAwarded,
      newBalance: profile.coins,
      message,
      updatedState,
      grantedBooster,
    }
  }

  // Real Postgres Transaction with unique adEventId & row locks
  await ensureExtendedSchema()
  const [opp] = await db
    .select()
    .from(adOpportunities)
    .where(and(eq(adOpportunities.id, params.opportunityId), eq(adOpportunities.userId, params.userId)))
    .limit(1)

  if (!opp) return { ok: false, code: 404, error: 'Ad opportunity not found.' }
  if (opp.status === 'GRANTED' && opp.adEventId === params.adEventId) {
    const [p] = await db.select().from(gameProfiles).where(eq(gameProfiles.userId, params.userId)).limit(1)
    return {
      ok: true,
      status: 'ALREADY_GRANTED',
      rewardType: opp.placement as RewardPlacement,
      coinsAwarded: 0,
      scoreAwarded: 0,
      newBalance: p?.coins ?? 0,
      message: 'Reward already claimed.',
    }
  }
  if (opp.status === 'GRANTED') {
    return { ok: false, code: 409, error: 'Opportunity already claimed.' }
  }
  if (new Date() > opp.expiresAt) {
    await db.update(adOpportunities).set({ status: 'EXPIRED' }).where(eq(adOpportunities.id, opp.id))
    return { ok: false, code: 410, error: 'Rewarded ad session expired.' }
  }

  const verify = await adProviderAdapter.verifyReward({
    opportunityId: opp.id,
    adEventId: params.adEventId,
    placement: opp.placement as RewardPlacement,
    userId: params.userId,
    challengeToken: params.challengeToken,
    completed: params.completed,
    skippedEarly: params.skippedEarly,
  })
  if (!verify.verified) {
    await db.update(adOpportunities).set({ status: 'REJECTED' }).where(eq(adOpportunities.id, opp.id))
    return {
      ok: false,
      code: 400,
      error:
        verify.reason === 'INCOMPLETE'
          ? 'Reward not completed — watch the full sponsor preview to claim.'
          : 'Invalid ad verification signature.',
    }
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [existingTx] = await tx
        .select()
        .from(rewardTransactions)
        .where(eq(rewardTransactions.adEventId, params.adEventId))
        .limit(1)
      if (existingTx) {
        return { duplicate: true as const }
      }

      const [profile] = await tx
        .select()
        .from(gameProfiles)
        .where(eq(gameProfiles.userId, params.userId))
        .for('update')
        .limit(1)
      if (!profile) throw new Error('Profile missing')

      await tx
        .update(adOpportunities)
        .set({ status: 'GRANTED', adEventId: params.adEventId, adProvider: verify.provider })
        .where(eq(adOpportunities.id, opp.id))

      const placement = opp.placement as RewardPlacement
      let coinsAwarded = 0
      let scoreAwarded = 0
      let updatedState: GameState | undefined
      let grantedBooster: keyof BoosterInventory | undefined
      let message = 'Reward granted!'

      let sess: typeof gameSessions.$inferSelect | undefined
      if (opp.sessionId) {
        ;[sess] = await tx
          .select()
          .from(gameSessions)
          .where(and(eq(gameSessions.id, opp.sessionId), eq(gameSessions.userId, params.userId)))
          .for('update')
          .limit(1)
      }

      if (placement === 'REVIVE' && sess) {
        const level = getLevel(sess.levelId)
        const revived = reviveStateFromCheckpoint(level, sess.checkpointState, sess.state.current, config.extraMoves)
        await tx
          .update(gameSessions)
          .set({
            state: { current: revived, history: sess.state.history },
            checkpointState: revived,
            revivesUsed: (sess.revivesUsed ?? 0) + 1,
            status: 'ACTIVE',
            updatedAt: new Date(),
          })
          .where(eq(gameSessions.id, sess.id))
        updatedState = revived
        message = revived.feedback
      } else if (placement === 'EXTRA_MOVES' && sess) {
        const currentState = sess.state.current
        const nextState: GameState = {
          ...currentState,
          status: 'playing',
          failureCause: null,
          extraMovesGranted: (currentState.extraMovesGranted ?? 0) + config.extraMoves,
          feedback: `+${config.extraMoves} bonus moves added!`,
        }
        await tx
          .update(gameSessions)
          .set({
            state: { current: nextState, history: sess.state.history },
            extraMovesGranted: (sess.extraMovesGranted ?? 0) + config.extraMoves,
            status: 'ACTIVE',
            updatedAt: new Date(),
          })
          .where(eq(gameSessions.id, sess.id))
        updatedState = nextState
        message = `+${config.extraMoves} bonus moves added to this level!`
      } else if (placement === 'DOUBLE_SCORE' && sess && !sess.doubleScoreApplied) {
        scoreAwarded = Math.max(100, sess.score * Math.max(1, config.doubleScoreMultiplier - 1))
        const nextScore = sess.score + scoreAwarded
        const nextState = { ...sess.state.current, score: nextScore }
        await tx
          .update(gameSessions)
          .set({
            score: nextScore,
            doubleScoreApplied: true,
            state: { current: nextState, history: sess.state.history },
            updatedAt: new Date(),
          })
          .where(eq(gameSessions.id, sess.id))
        await tx
          .update(gameProfiles)
          .set({ totalScore: Number(profile.totalScore) + scoreAwarded })
          .where(eq(gameProfiles.userId, params.userId))
        updatedState = nextState
        message = `Score doubled to ${nextScore.toLocaleString()} pts!`
      } else if (placement === 'DOUBLE_COINS') {
        const base = Math.max(config.levelCompletionCoins, sess?.coinsEarned || config.levelCompletionCoins)
        coinsAwarded = base * Math.max(1, config.doubleCoinsMultiplier - 1)
        if (sess) {
          await tx
            .update(gameSessions)
            .set({ doubleCoinsApplied: true, coinsEarned: (sess.coinsEarned ?? 0) + coinsAwarded })
            .where(eq(gameSessions.id, sess.id))
        }
        message = `+${coinsAwarded} Bonus Acorns added!`
      } else if (placement === 'BOOSTER') {
        const nextBoosters = {
          ...(profile.boosters ?? { safeMove: 0, extraMove: 0, removeObstacle: 0 }),
          safeMove: (profile.boosters?.safeMove ?? 0) + 1,
        }
        await tx
          .update(gameProfiles)
          .set({ boosters: nextBoosters })
          .where(eq(gameProfiles.userId, params.userId))
        grantedBooster = 'safeMove'
        message = '+1 Safe Move Shield added to your inventory!'
      } else {
        coinsAwarded = Math.max(40, config.levelCompletionCoins * 2)
        message = `+${coinsAwarded} Bonus Acorns claimed!`
      }

      await tx
        .update(gameProfiles)
        .set({
          rewardedAdsWatched: profile.rewardedAdsWatched + 1,
          updatedAt: new Date(),
        })
        .where(eq(gameProfiles.userId, params.userId))

      await tx.insert(rewardTransactions).values({
        id: randomUUID(),
        userId: params.userId,
        sessionId: opp.sessionId,
        levelId: opp.levelId,
        rewardType: placement,
        amount: coinsAwarded || scoreAwarded || 1,
        multiplier: placement === 'DOUBLE_SCORE' || placement === 'DOUBLE_COINS' ? 2 : 1,
        source: `AD_${placement}`,
        adProvider: verify.provider,
        adEventId: params.adEventId,
        status: 'GRANTED',
      })

      return {
        duplicate: false as const,
        placement,
        coinsAwarded,
        scoreAwarded,
        updatedState,
        grantedBooster,
        message,
        currentCoins: profile.coins,
      }
    })

    if (result.duplicate) {
      return { ok: false, code: 409, error: 'Duplicate ad event rejected.' }
    }

    let newBalance = result.currentCoins
    if (result.coinsAwarded > 0) {
      const creditRes = await creditCoinsServer({
        userId: params.userId,
        amount: result.coinsAwarded,
        type: 'AD_REWARD',
        source: `AD_${result.placement}`,
        referenceId: opp.id,
      })
      newBalance = creditRes.balanceAfter
    }

    await logEconomyEvent({
      userId: params.userId,
      sessionId: opp.sessionId,
      eventName: 'reward_claimed',
      placement: result.placement,
      metadata: { coinsAwarded: result.coinsAwarded, scoreAwarded: result.scoreAwarded },
    })
    await syncAchievementsServer(params.userId)

    return {
      ok: true,
      status: 'GRANTED',
      rewardType: result.placement,
      coinsAwarded: result.coinsAwarded,
      scoreAwarded: result.scoreAwarded,
      newBalance,
      message: result.message,
      updatedState: result.updatedState,
      grantedBooster: result.grantedBooster,
    }
  } catch (err) {
    return { ok: false, code: 409, error: err instanceof Error ? err.message : 'Claim rejected.' }
  }
}
