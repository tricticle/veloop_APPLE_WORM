import { AppShell } from '@/components/layout/app-shell'
import { AchievementsView } from '@/components/game/achievements-view'
import { LEVELS } from '@/lib/game/levels'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

export default async function AchievementsPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile
  const completedLevels = ctx.snapshot?.completedLevels ?? {}
  const threeStarLevels = Object.values(completedLevels).filter((s) => s === 3).length
  const perfectChapters = [0, 1, 2, 3, 4].filter((w) =>
    LEVELS.slice(w * 10, w * 10 + 10).every((lvl) => (completedLevels[lvl.id] ?? 0) === 3),
  ).length

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <AchievementsView
        applesCollected={profile?.applesCollected ?? 0}
        completedLevels={Object.keys(completedLevels).length}
        totalStars={profile?.totalStars ?? 0}
        coins={profile?.coins ?? 0}
        threeStarLevels={threeStarLevels}
        perfectChapters={perfectChapters}
        noUndoClears={profile?.noUndoClears ?? 0}
        birdsRescued={profile?.birdsRescued ?? 0}
        signedIn={Boolean(ctx.actor && !ctx.actor.isGuestPreview)}
        serverAchievements={ctx.snapshot?.achievements}
      />
    </AppShell>
  )
}
