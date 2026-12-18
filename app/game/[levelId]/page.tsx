import { GameApp } from '@/components/game/game-app'
import type { RewardHistoryItem } from '@/components/game/rewards-view'
import { getDailyChallengeDateKey, getDailyChallengeLevel } from '@/lib/game/levels'
import { loadPageContext } from '@/lib/server/page-context'
import type { WormSkinId } from '@/lib/game/types'
import { GAME_NAME } from '@/src/config/gameConfig'

export const dynamic = 'force-dynamic'

export default async function GameLevelPage(context: {
  params: Promise<{ levelId: string }>
}) {
  const { levelId } = await context.params
  const isDaily = levelId === 'daily'
  const numeric = Number(levelId)
  const resolvedLevelId = isDaily
    ? getDailyChallengeLevel(getDailyChallengeDateKey()).id
    : Number.isInteger(numeric) && ((numeric >= 1 && numeric <= 55) || numeric >= 1000)
      ? numeric
      : 1

  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile

  const initialRewardHistory: RewardHistoryItem[] = (ctx.snapshot?.rewardTransactions ?? [])
    .slice(0, 12)
    .map((entry) => ({
      id: entry.id,
      type: entry.rewardType,
      amount: entry.amount,
      source: entry.source,
      status: entry.status,
      createdAt: entry.createdAt instanceof Date ? entry.createdAt.toISOString() : String(entry.createdAt),
    }))

  return (
    <GameApp
      gameName={GAME_NAME}
      user={
        ctx.actor && !ctx.actor.isGuestPreview
          ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email }
          : null
      }
      initialProfile={
        profile
          ? {
              currentLevel: profile.currentLevel,
              totalScore: profile.totalScore,
              totalStars: profile.totalStars,
              coins: profile.coins,
              applesCollected: profile.applesCollected,
              rewardedAdsWatched: profile.rewardedAdsWatched,
              noUndoClears: profile.noUndoClears,
              birdsRescued: profile.birdsRescued,
              settings: profile.settings,
            }
          : null
      }
      initialCompletedLevels={ctx.snapshot?.completedLevels ?? {}}
      initialLevelStats={ctx.snapshot?.levelStats ?? {}}
      initialRewardHistory={initialRewardHistory}
      initialActiveGame={null}
      economyConfig={ctx.economyConfig}
      adsAvailable={ctx.adsAvailable}
      leaderboard={ctx.leaderboard}
      initialLevelId={resolvedLevelId}
      initialDaily={isDaily}
      initialEquippedSkin={(profile?.equippedSkin as WormSkinId | undefined) ?? 'emerald'}
      initialBoosters={profile?.boosters ?? { safeMove: 1, extraMove: 1, removeObstacle: 1 }}
    />
  )
}
