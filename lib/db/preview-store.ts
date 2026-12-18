import { DEFAULT_ECONOMY_CONFIG, readEconomyConfig, type EconomyConfig } from '@/lib/game/economy-config'
import type { BoosterInventory, GameState, PlayerSettings } from '@/lib/game/types'

export type PreviewUser = {
  id: string
  name: string
  email: string
  passwordHash?: string
  createdAt: Date
}

export type PreviewProfile = {
  userId: string
  currentLevel: number
  totalScore: number
  totalStars: number
  coins: number
  applesCollected: number
  rewardedAdsWatched: number
  noUndoClears: number
  birdsRescued: number
  streakDays: number
  bestStreak: number
  lastDailyAt: Date | null
  equippedSkin: string
  unlockedSkins: string[]
  boosters: BoosterInventory
  role: string
  settings: PlayerSettings
  createdAt: Date
  updatedAt: Date
}

export type PreviewLevelProgress = {
  userId: string
  levelId: number
  stars: number
  score: number
  bestMoves: number | null
  bestRouteType: string
  noUndoClear: boolean
  completedAt: Date | null
}

export type PreviewSession = {
  id: string
  userId: string
  levelId: number
  status: string
  moveCount: number
  score: number
  applesCollected: number
  usedUndo: boolean
  starsEarned: number | null
  revivesUsed: number
  hintsUsed: number
  boostersUsed: number
  invalidAttempts: number
  extraMovesGranted: number
  doubleScoreApplied: boolean
  doubleCoinsApplied: boolean
  coinsEarned: number
  checkpointMove: number
  checkpointScore: number
  checkpointTimestamp: Date
  state: { current: GameState; history: GameState[] }
  checkpointState: GameState
  createdAt: Date
  updatedAt: Date
  completedAt: Date | null
}

export type PreviewWalletTx = {
  id: string
  userId: string
  type: string
  amount: number
  balanceBefore: number
  balanceAfter: number
  source: string
  referenceId: string | null
  createdAt: Date
}

export type PreviewRewardTx = {
  id: string
  userId: string
  sessionId: string | null
  levelId: number | null
  rewardType: string
  amount: number
  multiplier: number
  source: string
  adProvider: string | null
  adEventId: string | null
  status: string
  createdAt: Date
}

export type PreviewAdOpportunity = {
  id: string
  userId: string
  sessionId: string | null
  levelId: number | null
  placement: string
  status: string
  expiresAt: Date
  adProvider: string | null
  adEventId: string | null
  createdAt: Date
}

export type PreviewDailyEntry = {
  userId: string
  dateKey: string
  score: number
  moves: number
  stars: number
  coinsAwarded: number
  completedAt: Date
}

export type PreviewAchievementState = {
  userId: string
  achievementKey: string
  progress: number
  unlockedAt: Date | null
  claimedAt: Date | null
}

export type PreviewAnalyticsEvent = {
  id: string
  userId: string | null
  sessionId: string | null
  eventName: string
  placement: string | null
  metadata: Record<string, unknown>
  createdAt: Date
}

export type PreviewStoreState = {
  users: Map<string, PreviewUser>
  profiles: Map<string, PreviewProfile>
  levelProgress: Map<string, PreviewLevelProgress>
  sessions: Map<string, PreviewSession>
  walletTransactions: PreviewWalletTx[]
  rewardTransactions: PreviewRewardTx[]
  adOpportunities: Map<string, PreviewAdOpportunity>
  usedAdEventIds: Set<string>
  dailyEntries: Map<string, PreviewDailyEntry>
  userAchievements: Map<string, PreviewAchievementState>
  analyticsEvents: PreviewAnalyticsEvent[]
  economyConfig: EconomyConfig
  adminPasscodeHash: string | null
}

const globalForPreview = globalThis as typeof globalThis & { __veloopPreviewStore?: PreviewStoreState }

export function getPreviewStore(): PreviewStoreState {
  if (!globalForPreview.__veloopPreviewStore) {
    globalForPreview.__veloopPreviewStore = {
      users: new Map(),
      profiles: new Map(),
      levelProgress: new Map(),
      sessions: new Map(),
      walletTransactions: [],
      rewardTransactions: [],
      adOpportunities: new Map(),
      usedAdEventIds: new Set(),
      dailyEntries: new Map(),
      userAchievements: new Map(),
      analyticsEvents: [],
      economyConfig: readEconomyConfig(DEFAULT_ECONOMY_CONFIG),
      adminPasscodeHash: null,
    }
  }
  return globalForPreview.__veloopPreviewStore
}

export function ensurePreviewProfile(userId: string, name?: string, email?: string): PreviewProfile {
  const store = getPreviewStore()
  if (name && !store.users.has(userId)) {
    store.users.set(userId, {
      id: userId,
      name,
      email: email ?? `${userId}@guest.local`,
      createdAt: new Date(),
    })
  }
  let profile = store.profiles.get(userId)
  if (!profile) {
    const now = new Date()
    profile = {
      userId,
      currentLevel: 1,
      totalScore: 0,
      totalStars: 0,
      coins: 50,
      applesCollected: 0,
      rewardedAdsWatched: 0,
      noUndoClears: 0,
      birdsRescued: 0,
      streakDays: 0,
      bestStreak: 0,
      lastDailyAt: null,
      equippedSkin: 'emerald',
      unlockedSkins: ['emerald'],
      boosters: { safeMove: 1, extraMove: 1, removeObstacle: 1 },
      role: 'USER',
      settings: {
        soundEnabled: true,
        musicEnabled: true,
        leaderboardOptIn: false,
        safeHint: false,
        hapticsEnabled: true,
      },
      createdAt: now,
      updatedAt: now,
    }
    store.profiles.set(userId, profile)
  }
  return profile
}
