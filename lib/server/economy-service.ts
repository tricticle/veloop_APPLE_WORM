import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm'
import { cookies, headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { db, ensureExtendedSchema, isDatabaseConfigured } from '@/lib/db'
import { ensurePreviewProfile, getPreviewStore } from '@/lib/db/preview-store'
import {
  achievements,
  adminSettings,
  dailyChallengeEntries,
  economyAnalyticsEvents,
  economyConfigs,
  gameProfiles,
  gameSessions,
  levelProgress,
  rewardTransactions,
  userAchievements,
  walletTransactions,
  user as authUser,
} from '@/lib/db/schema'
import { DEFAULT_ECONOMY_CONFIG, readEconomyConfig, type EconomyConfig } from '@/lib/game/economy-config'
import { getDailyChallengeDateKey, getDailyChallengeLevel } from '@/lib/game/levels'
import type { BoosterInventory, BoosterType, PlayerSettings, WormSkinId } from '@/lib/game/types'

export type SkinCatalogItem = {
  id: WormSkinId
  name: string
  description: string
  cost: number
  swatch: string
  accent: string
}

export const WORM_SKINS_CATALOG: SkinCatalogItem[] = [
  { id: 'emerald', name: 'Emerald Classic', description: 'Original bright grove caterpillar skin.', cost: 0, swatch: '#4cd14f', accent: '#86ed5f' },
  { id: 'golden', name: 'Sunburst Gold', description: 'Gilded canopy coat forged from golden apples.', cost: 150, swatch: '#f3b733', accent: '#fde274' },
  { id: 'cobalt', name: 'Azure Skyrider', description: 'Crisp sapphire scales inspired by wind arches.', cost: 220, swatch: '#4993f2', accent: '#8fd0ff' },
  { id: 'berry', name: 'Wildberry Velvet', description: 'Rich orchard berry coat with rose highlights.', cost: 280, swatch: '#e64d94', accent: '#ff96c5' },
  { id: 'frost', name: 'Glacier Frost', description: 'Crystalline frost-glider sheen from winter trails.', cost: 350, swatch: '#57c9df', accent: '#aef2ff' },
]

export type BoosterCatalogItem = {
  id: BoosterType
  inventoryKey: keyof BoosterInventory
  name: string
  description: string
  cost: number
}

export const BOOSTERS_CATALOG: BoosterCatalogItem[] = [
  {
    id: 'SAFE_MOVE',
    inventoryKey: 'safeMove',
    name: 'Safe Move Shield',
    description: 'Absorbs your next collision with a bramble, hollow, or swooping bird.',
    cost: 80,
  },
  {
    id: 'EXTRA_MOVE',
    inventoryKey: 'extraMove',
    name: '+5 Extra Moves',
    description: 'Extends the active puzzle move limit by 5 moves immediately.',
    cost: 65,
  },
  {
    id: 'REMOVE_OBSTACLE',
    inventoryKey: 'removeObstacle',
    name: 'Trail Clearer',
    description: 'Clears an adjacent inner thorn, hollow, locked gate, or timber wall.',
    cost: 100,
  },
]

export type AchievementDefinition = {
  key: string
  title: string
  description: string
  category: 'PROGRESSION' | 'MASTERY' | 'ECONOMY' | 'DAILY'
  rewardCoins: number
  targetValue: number
}

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  { key: 'first-apple', title: 'First Harvest', description: 'Collect your first 5 apples.', category: 'PROGRESSION', rewardCoins: 25, targetValue: 5 },
  { key: 'grove-explorer', title: 'Grove Explorer', description: 'Reach Level 10 in the main campaign.', category: 'PROGRESSION', rewardCoins: 50, targetValue: 10 },
  { key: 'sharpshooter', title: 'Golden Seeker', description: 'Earn 15 total stars across puzzles.', category: 'MASTERY', rewardCoins: 60, targetValue: 15 },
  { key: 'tactician', title: '3★ Tactician', description: 'Complete 5 levels without using Undo.', category: 'MASTERY', rewardCoins: 75, targetValue: 5 },
  { key: 'bird-whisperer', title: 'Bird Whisperer', description: 'Rescue 5 caged forest birds.', category: 'MASTERY', rewardCoins: 75, targetValue: 5 },
  { key: 'ad-smart', title: 'Smart Tactician', description: 'Watch 3 rewarded ads responsibly to boost runs.', category: 'ECONOMY', rewardCoins: 60, targetValue: 3 },
  { key: 'economy-explorer', title: 'Economy Explorer', description: 'Earn 200 total acorns in your wallet.', category: 'ECONOMY', rewardCoins: 50, targetValue: 200 },
  { key: 'collector', title: 'Orchard Legend', description: 'Earn 90 total stars across all levels.', category: 'PROGRESSION', rewardCoins: 150, targetValue: 90 },
  { key: 'daily-hero', title: 'Daily Trailblazer', description: 'Complete a Daily Challenge puzzle.', category: 'DAILY', rewardCoins: 80, targetValue: 1 },
]

export type ServerActor = {
  userId: string
  name: string
  email: string
  isGuestPreview: boolean
}

const PREVIEW_SESSION_COOKIE = 'veloop_preview_session'
const ADMIN_SESSION_COOKIE = 'veloop_admin_token'

const globalForAuthSecret = globalThis as typeof globalThis & { __veloopServerSecret?: string }

function getCookieSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET || process.env.AD_PROVIDER_SECRET
  if (secret && secret.length >= 16) return secret
  globalForAuthSecret.__veloopServerSecret ??= randomBytes(32).toString('hex')
  return globalForAuthSecret.__veloopServerSecret
}

function signPayload(value: string): string {
  return createHmac('sha256', getCookieSecret()).update(value).digest('hex')
}

export function hashSecret(raw: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(raw, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyHashedSecret(raw: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const derived = scryptSync(raw, salt, 64)
  const storedBuf = Buffer.from(hash, 'hex')
  return derived.length === storedBuf.length && timingSafeEqual(derived, storedBuf)
}

export function createSignedToken(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = signPayload(encoded)
  return `${encoded}.${sig}`
}

export function verifySignedToken<T extends Record<string, unknown>>(token: string): T | null {
  try {
    const [encoded, sig] = token.split('.')
    if (!encoded || !sig) return null
    const expected = signPayload(encoded)
    const sigBuf = Buffer.from(sig, 'hex')
    const expBuf = Buffer.from(expected, 'hex')
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) return null
    return parsed
  } catch {
    return null
  }
}

export async function getServerActor(allowPreviewAutoGuest = false): Promise<ServerActor | null> {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (session?.user) {
      return {
        userId: session.user.id,
        name: session.user.name,
        email: session.user.email,
        isGuestPreview: false,
      }
    }
  } catch {
    // Ignore Better Auth failure when DB isn't configured
  }

  if (isDatabaseConfigured) return null

  const cookieStore = await cookies()
  const raw = cookieStore.get(PREVIEW_SESSION_COOKIE)?.value
  if (raw) {
    const parsed = verifySignedToken<{ userId: string; name: string; email: string }>(raw)
    if (parsed?.userId) {
      ensurePreviewProfile(parsed.userId, parsed.name, parsed.email)
      return {
        userId: parsed.userId,
        name: parsed.name,
        email: parsed.email,
        isGuestPreview: true,
      }
    }
  }

  if (allowPreviewAutoGuest) {
    const store = getPreviewStore()
    const demoId = 'preview-player'
    ensurePreviewProfile(demoId, 'Forest Explorer', 'explorer@veloop.local')
    if (!store.users.has(demoId)) {
      store.users.set(demoId, {
        id: demoId,
        name: 'Forest Explorer',
        email: 'explorer@veloop.local',
        createdAt: new Date(),
      })
    }
    return {
      userId: demoId,
      name: 'Forest Explorer',
      email: 'explorer@veloop.local',
      isGuestPreview: true,
    }
  }

  return null
}

export async function setPreviewAuthCookie(actor: { userId: string; name: string; email: string }) {
  const token = createSignedToken({
    ...actor,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  })
  const cookieStore = await cookies()
  cookieStore.set(PREVIEW_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  })
}

export async function clearPreviewAuthCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(PREVIEW_SESSION_COOKIE)
}

export async function hasAdminPasscodeConfigured(): Promise<boolean> {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.length >= 4) return true
  if (!isDatabaseConfigured) {
    return Boolean(getPreviewStore().adminPasscodeHash)
  }
  await ensureExtendedSchema()
  try {
    const [row] = await db
      .select({ value: adminSettings.value })
      .from(adminSettings)
      .where(eq(adminSettings.settingKey, 'admin_passcode_hash'))
      .limit(1)
    return Boolean(row?.value)
  } catch {
    return false
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies()
  const raw = cookieStore.get(ADMIN_SESSION_COOKIE)?.value
  if (!raw) return false
  const parsed = verifySignedToken<{ role: string }>(raw)
  return parsed?.role === 'ADMIN'
}

export async function verifyOrSetAdminPasscode(passcode: string, isInitialSetup: boolean): Promise<{ ok: boolean; error?: string }> {
  const clean = passcode.trim()
  if (clean.length < 6) {
    return { ok: false, error: 'Passcode must be at least 6 characters.' }
  }

  const envPasscode = process.env.ADMIN_PASSCODE
  let verified = false

  if (envPasscode && envPasscode.length >= 4) {
    const a = Buffer.from(clean, 'utf8')
    const b = Buffer.from(envPasscode, 'utf8')
    verified = a.length === b.length && timingSafeEqual(a, b)
  } else if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    if (!store.adminPasscodeHash) {
      if (!isInitialSetup) return { ok: false, error: 'Admin passcode not initialized yet.' }
      store.adminPasscodeHash = hashSecret(clean)
      verified = true
    } else {
      verified = verifyHashedSecret(clean, store.adminPasscodeHash)
    }
  } else {
    await ensureExtendedSchema()
    const [existing] = await db
      .select({ value: adminSettings.value })
      .from(adminSettings)
      .where(eq(adminSettings.settingKey, 'admin_passcode_hash'))
      .limit(1)
    if (!existing?.value) {
      if (!isInitialSetup) return { ok: false, error: 'Admin passcode not initialized yet.' }
      await db
        .insert(adminSettings)
        .values({ settingKey: 'admin_passcode_hash', value: hashSecret(clean), updatedAt: new Date() })
        .onConflictDoNothing()
      verified = true
    } else {
      verified = verifyHashedSecret(clean, existing.value)
    }
  }

  if (!verified) {
    return { ok: false, error: 'Invalid admin passcode.' }
  }

  const cookieStore = await cookies()
  cookieStore.set(
    ADMIN_SESSION_COOKIE,
    createSignedToken({ role: 'ADMIN', exp: Date.now() + 12 * 60 * 60 * 1000 }),
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 12 * 60 * 60,
    },
  )
  return { ok: true }
}

export async function getEconomyConfigServer(): Promise<EconomyConfig> {
  if (!isDatabaseConfigured) {
    return getPreviewStore().economyConfig
  }
  await ensureExtendedSchema()
  try {
    const [row] = await db
      .select({ config: economyConfigs.config })
      .from(economyConfigs)
      .where(eq(economyConfigs.configKey, 'default'))
      .limit(1)
    return readEconomyConfig(row?.config ?? DEFAULT_ECONOMY_CONFIG)
  } catch {
    return readEconomyConfig(DEFAULT_ECONOMY_CONFIG)
  }
}

export async function saveEconomyConfigServer(nextPartial: Partial<EconomyConfig>): Promise<EconomyConfig> {
  const current = await getEconomyConfigServer()
  const merged = readEconomyConfig({ ...current, ...nextPartial })

  if (!isDatabaseConfigured) {
    getPreviewStore().economyConfig = merged
    return merged
  }

  await ensureExtendedSchema()
  await db
    .insert(economyConfigs)
    .values({ configKey: 'default', config: merged as unknown as Record<string, unknown>, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: economyConfigs.configKey,
      set: { config: merged as unknown as Record<string, unknown>, updatedAt: new Date() },
    })
  return merged
}

export async function logEconomyEvent(params: {
  userId?: string | null
  sessionId?: string | null
  eventName: string
  placement?: string | null
  metadata?: Record<string, unknown>
}) {
  const entry = {
    id: randomUUID(),
    userId: params.userId ?? null,
    sessionId: params.sessionId ?? null,
    eventName: params.eventName,
    placement: params.placement ?? null,
    metadata: params.metadata ?? {},
    createdAt: new Date(),
  }

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    store.analyticsEvents.unshift(entry)
    if (store.analyticsEvents.length > 500) store.analyticsEvents.length = 500
    return
  }

  await ensureExtendedSchema()
  try {
    await db.insert(economyAnalyticsEvents).values(entry)
  } catch {
    // Analytics write failure must not break gameplay mutations
  }
}

export async function creditCoinsServer(params: {
  userId: string
  amount: number
  type: 'CREDIT' | 'BONUS' | 'AD_REWARD' | 'LEVEL_REWARD' | 'REVERSAL'
  source: string
  referenceId?: string | null
}) {
  if (params.amount <= 0) return { balanceAfter: 0 }
  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const profile = ensurePreviewProfile(params.userId)
    const before = profile.coins
    const after = before + params.amount
    profile.coins = after
    profile.updatedAt = new Date()
    store.walletTransactions.unshift({
      id: randomUUID(),
      userId: params.userId,
      type: params.type,
      amount: params.amount,
      balanceBefore: before,
      balanceAfter: after,
      source: params.source,
      referenceId: params.referenceId ?? null,
      createdAt: new Date(),
    })
    return { balanceBefore: before, balanceAfter: after }
  }

  await ensureExtendedSchema()
  return db.transaction(async (tx) => {
    await tx.insert(gameProfiles).values({ userId: params.userId }).onConflictDoNothing()
    const [profile] = await tx
      .select()
      .from(gameProfiles)
      .where(eq(gameProfiles.userId, params.userId))
      .for('update')
      .limit(1)
    const before = profile?.coins ?? 0
    const after = before + params.amount
    await tx
      .update(gameProfiles)
      .set({ coins: after, updatedAt: new Date() })
      .where(eq(gameProfiles.userId, params.userId))
    await tx.insert(walletTransactions).values({
      id: randomUUID(),
      userId: params.userId,
      type: params.type,
      amount: params.amount,
      balanceBefore: before,
      balanceAfter: after,
      source: params.source,
      referenceId: params.referenceId ?? null,
    })
    return { balanceBefore: before, balanceAfter: after }
  })
}

export async function debitCoinsServer(params: {
  userId: string
  amount: number
  type: 'DEBIT' | 'BOOSTER_PURCHASE' | 'COSMETIC_PURCHASE'
  source: string
  referenceId?: string | null
}): Promise<{ ok: true; balanceAfter: number } | { ok: false; error: string }> {
  if (params.amount <= 0) return { ok: false, error: 'Invalid debit amount' }

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const profile = ensurePreviewProfile(params.userId)
    if (profile.coins < params.amount) {
      return { ok: false, error: 'Not enough acorns in your wallet.' }
    }
    const before = profile.coins
    const after = before - params.amount
    profile.coins = after
    profile.updatedAt = new Date()
    store.walletTransactions.unshift({
      id: randomUUID(),
      userId: params.userId,
      type: params.type,
      amount: -params.amount,
      balanceBefore: before,
      balanceAfter: after,
      source: params.source,
      referenceId: params.referenceId ?? null,
      createdAt: new Date(),
    })
    return { ok: true, balanceAfter: after }
  }

  await ensureExtendedSchema()
  return db.transaction(async (tx) => {
    await tx.insert(gameProfiles).values({ userId: params.userId }).onConflictDoNothing()
    const [profile] = await tx
      .select()
      .from(gameProfiles)
      .where(eq(gameProfiles.userId, params.userId))
      .for('update')
      .limit(1)
    const before = profile?.coins ?? 0
    if (before < params.amount) {
      return { ok: false as const, error: 'Not enough acorns in your wallet.' }
    }
    const after = before - params.amount
    await tx
      .update(gameProfiles)
      .set({ coins: after, updatedAt: new Date() })
      .where(eq(gameProfiles.userId, params.userId))
    await tx.insert(walletTransactions).values({
      id: randomUUID(),
      userId: params.userId,
      type: params.type,
      amount: -params.amount,
      balanceBefore: before,
      balanceAfter: after,
      source: params.source,
      referenceId: params.referenceId ?? null,
    })
    return { ok: true as const, balanceAfter: after }
  })
}

export async function syncAchievementsServer(userId: string) {
  let profileData: {
    applesCollected: number
    currentLevel: number
    totalStars: number
    noUndoClears: number
    birdsRescued: number
    rewardedAdsWatched: number
    coins: number
  } | null = null
  let dailyCompletionsCount = 0

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const p = ensurePreviewProfile(userId)
    profileData = p
    dailyCompletionsCount = Array.from(store.dailyEntries.values()).filter((e) => e.userId === userId).length
  } else {
    await ensureExtendedSchema()
    // Ensure catalog rows exist in Postgres
    for (const def of ACHIEVEMENT_CATALOG) {
      await db
        .insert(achievements)
        .values({
          id: def.key,
          key: def.key,
          title: def.title,
          description: def.description,
          category: def.category,
          rewardCoins: def.rewardCoins,
          targetValue: def.targetValue,
        })
        .onConflictDoNothing()
    }
    const [p] = await db.select().from(gameProfiles).where(eq(gameProfiles.userId, userId)).limit(1)
    if (p) profileData = p
    const dailies = await db
      .select({ dateKey: dailyChallengeEntries.dateKey })
      .from(dailyChallengeEntries)
      .where(eq(dailyChallengeEntries.userId, userId))
    dailyCompletionsCount = dailies.length
  }

  if (!profileData) return []

  const progressForKey = (key: string): number => {
    switch (key) {
      case 'first-apple':
        return profileData!.applesCollected
      case 'grove-explorer':
        return profileData!.currentLevel
      case 'sharpshooter':
      case 'collector':
        return profileData!.totalStars
      case 'tactician':
        return profileData!.noUndoClears
      case 'bird-whisperer':
        return profileData!.birdsRescued
      case 'ad-smart':
        return profileData!.rewardedAdsWatched
      case 'economy-explorer':
        return profileData!.coins
      case 'daily-hero':
        return dailyCompletionsCount
      default:
        return 0
    }
  }

  const results = []
  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    for (const def of ACHIEVEMENT_CATALOG) {
      const val = progressForKey(def.key)
      const mapKey = `${userId}:${def.key}`
      const existing = store.userAchievements.get(mapKey)
      const unlocked = val >= def.targetValue
      const next = {
        userId,
        achievementKey: def.key,
        progress: Math.min(def.targetValue, val),
        unlockedAt: existing?.unlockedAt ?? (unlocked ? new Date() : null),
        claimedAt: existing?.claimedAt ?? null,
      }
      store.userAchievements.set(mapKey, next)
      results.push({ ...def, ...next, unlocked: Boolean(next.unlockedAt), claimed: Boolean(next.claimedAt) })
    }
    return results
  }

  const existingRows = await db
    .select()
    .from(userAchievements)
    .where(eq(userAchievements.userId, userId))
  const byKey = new Map(existingRows.map((r) => [r.achievementKey, r]))

  for (const def of ACHIEVEMENT_CATALOG) {
    const val = progressForKey(def.key)
    const prev = byKey.get(def.key)
    const unlockedAt = prev?.unlockedAt ?? (val >= def.targetValue ? new Date() : null)
    const clamped = Math.min(def.targetValue, val)
    if (!prev) {
      await db
        .insert(userAchievements)
        .values({
          userId,
          achievementKey: def.key,
          progress: clamped,
          unlockedAt,
        })
        .onConflictDoNothing()
    } else if (prev.progress !== clamped || (!prev.unlockedAt && unlockedAt)) {
      await db
        .update(userAchievements)
        .set({ progress: clamped, unlockedAt })
        .where(and(eq(userAchievements.userId, userId), eq(userAchievements.achievementKey, def.key)))
    }
    results.push({
      ...def,
      progress: clamped,
      unlockedAt,
      claimedAt: prev?.claimedAt ?? null,
      unlocked: Boolean(unlockedAt),
      claimed: Boolean(prev?.claimedAt),
    })
  }
  return results
}

export async function getPlayerSnapshotServer(userId: string) {
  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const profile = ensurePreviewProfile(userId)
    const completedLevels: Record<number, number> = {}
    const levelStats: Record<number, { score: number; bestMoves: number | null; noUndoClear?: boolean }> = {}
    for (const lp of store.levelProgress.values()) {
      if (lp.userId === userId && lp.completedAt) {
        completedLevels[lp.levelId] = lp.stars
        levelStats[lp.levelId] = { score: lp.score, bestMoves: lp.bestMoves, noUndoClear: lp.noUndoClear }
      }
    }
    const walletRows = store.walletTransactions.filter((t) => t.userId === userId).slice(0, 30)
    const rewardRows = store.rewardTransactions.filter((t) => t.userId === userId).slice(0, 30)
    const sessionHistory = Array.from(store.sessions.values())
      .filter((s) => s.userId === userId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
      .slice(0, 20)
    const dailyKey = getDailyChallengeDateKey()
    const dailyCompleted = store.dailyEntries.get(`${userId}:${dailyKey}`) ?? null
    const ach = await syncAchievementsServer(userId)

    return {
      profile,
      completedLevels,
      levelStats,
      walletTransactions: walletRows,
      rewardTransactions: rewardRows,
      sessionHistory,
      dailyChallenge: {
        dateKey: dailyKey,
        level: getDailyChallengeLevel(dailyKey),
        completedEntry: dailyCompleted,
      },
      achievements: ach,
    }
  }

  await ensureExtendedSchema()
  await db.insert(gameProfiles).values({ userId }).onConflictDoNothing()
  const [profile] = await db.select().from(gameProfiles).where(eq(gameProfiles.userId, userId)).limit(1)
  const progressRows = await db
    .select()
    .from(levelProgress)
    .where(and(eq(levelProgress.userId, userId), isNotNull(levelProgress.completedAt)))
  const completedLevels = Object.fromEntries(progressRows.map((p) => [p.levelId, p.stars]))
  const levelStats = Object.fromEntries(
    progressRows.map((p) => [p.levelId, { score: p.score, bestMoves: p.bestMoves, noUndoClear: p.noUndoClear }]),
  )
  const [walletRows, rewardRows, sessionHistory] = await Promise.all([
    db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, userId))
      .orderBy(desc(walletTransactions.createdAt))
      .limit(30),
    db
      .select()
      .from(rewardTransactions)
      .where(eq(rewardTransactions.userId, userId))
      .orderBy(desc(rewardTransactions.createdAt))
      .limit(30),
    db
      .select()
      .from(gameSessions)
      .where(eq(gameSessions.userId, userId))
      .orderBy(desc(gameSessions.updatedAt))
      .limit(20),
  ])
  const dailyKey = getDailyChallengeDateKey()
  const [dailyCompleted] = await db
    .select()
    .from(dailyChallengeEntries)
    .where(and(eq(dailyChallengeEntries.userId, userId), eq(dailyChallengeEntries.dateKey, dailyKey)))
    .limit(1)
  const ach = await syncAchievementsServer(userId)

  return {
    profile: {
      userId,
      currentLevel: profile?.currentLevel ?? 1,
      totalScore: Number(profile?.totalScore ?? 0),
      totalStars: profile?.totalStars ?? 0,
      coins: profile?.coins ?? 0,
      applesCollected: profile?.applesCollected ?? 0,
      rewardedAdsWatched: profile?.rewardedAdsWatched ?? 0,
      noUndoClears: profile?.noUndoClears ?? 0,
      birdsRescued: profile?.birdsRescued ?? 0,
      streakDays: profile?.streakDays ?? 0,
      bestStreak: profile?.bestStreak ?? 0,
      lastDailyAt: profile?.lastDailyAt ?? null,
      equippedSkin: (profile?.equippedSkin ?? 'emerald') as WormSkinId,
      unlockedSkins: profile?.unlockedSkins ?? ['emerald'],
      boosters: profile?.boosters ?? { safeMove: 1, extraMove: 1, removeObstacle: 1 },
      settings: (profile?.settings ?? {
        soundEnabled: true,
        musicEnabled: true,
        leaderboardOptIn: false,
        safeHint: false,
        hapticsEnabled: true,
      }) as PlayerSettings,
    },
    completedLevels,
    levelStats,
    walletTransactions: walletRows,
    rewardTransactions: rewardRows,
    sessionHistory,
    dailyChallenge: {
      dateKey: dailyKey,
      level: getDailyChallengeLevel(dailyKey),
      completedEntry: dailyCompleted ?? null,
    },
    achievements: ach,
  }
}

export async function getLeaderboardServer(period: 'all' | 'weekly' | 'monthly', currentUserId?: string) {
  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const entries = Array.from(store.profiles.values())
      .filter((p) => p.settings.leaderboardOptIn || p.userId === currentUserId)
      .map((p) => {
        const u = store.users.get(p.userId)
        return {
          userId: p.userId,
          name: (u?.name ?? 'Explorer').split(/\s+/)[0] || 'Explorer',
          totalScore: Number(p.totalScore),
          totalStars: p.totalStars,
          currentLevel: p.currentLevel,
          streakDays: p.streakDays,
          isCurrentUser: p.userId === currentUserId,
        }
      })
      .sort((a, b) => b.totalScore - a.totalScore || b.totalStars - a.totalStars)
    return entries.map((e, idx) => ({ ...e, rank: idx + 1 }))
  }

  await ensureExtendedSchema()
  const cutoff =
    period === 'weekly'
      ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      : period === 'monthly'
        ? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        : null

  const rows = await db
    .select({
      userId: gameProfiles.userId,
      name: authUser.name,
      totalScore: gameProfiles.totalScore,
      totalStars: gameProfiles.totalStars,
      currentLevel: gameProfiles.currentLevel,
      streakDays: gameProfiles.streakDays,
      updatedAt: gameProfiles.updatedAt,
    })
    .from(gameProfiles)
    .innerJoin(authUser, eq(gameProfiles.userId, authUser.id))
    .where(
      cutoff
        ? sql`${gameProfiles.settings}->>'leaderboardOptIn' = 'true' AND ${gameProfiles.updatedAt} >= ${cutoff}`
        : sql`${gameProfiles.settings}->>'leaderboardOptIn' = 'true'`,
    )
    .orderBy(desc(gameProfiles.totalScore), desc(gameProfiles.totalStars))
    .limit(50)

  return rows.map((entry, idx) => ({
    rank: idx + 1,
    userId: entry.userId,
    name: entry.name.split(/\s+/)[0] || 'Player',
    totalScore: Number(entry.totalScore),
    totalStars: entry.totalStars,
    currentLevel: entry.currentLevel,
    streakDays: entry.streakDays,
    isCurrentUser: entry.userId === currentUserId,
  }))
}
