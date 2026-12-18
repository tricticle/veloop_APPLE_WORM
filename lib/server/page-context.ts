import { getDailyChallengeDateKey, getDailyChallengeLevel } from '@/lib/game/levels'
import type { EconomyConfig } from '@/lib/game/economy-config'
import {
  getEconomyConfigServer,
  getLeaderboardServer,
  getPlayerSnapshotServer,
  getServerActor,
  type ServerActor,
} from '@/lib/server/economy-service'
import { adProviderAdapter } from '@/services/ads/adProviderAdapter'

export type LoadedPageContext = {
  actor: ServerActor | null
  economyConfig: EconomyConfig
  adsAvailable: boolean
  snapshot: Awaited<ReturnType<typeof getPlayerSnapshotServer>> | null
  leaderboard: Awaited<ReturnType<typeof getLeaderboardServer>>
  daily: {
    dateKey: string
    level: ReturnType<typeof getDailyChallengeLevel>
  }
}

export async function loadPageContext(allowPreviewGuest = true): Promise<LoadedPageContext> {
  const actor = await getServerActor(allowPreviewGuest)
  const economyConfig = await getEconomyConfigServer()
  const adsAvailable = economyConfig.adProvider !== 'UNCONFIGURED' && adProviderAdapter.configured

  const [snapshot, leaderboard] = await Promise.all([
    actor ? getPlayerSnapshotServer(actor.userId).catch(() => null) : Promise.resolve(null),
    getLeaderboardServer('all', actor?.userId).catch(() => []),
  ])

  const dateKey = getDailyChallengeDateKey()
  const dailyLevel = getDailyChallengeLevel(dateKey)

  return {
    actor,
    economyConfig,
    adsAvailable,
    snapshot,
    leaderboard,
    daily: {
      dateKey,
      level: dailyLevel,
    },
  }
}
