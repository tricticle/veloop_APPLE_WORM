import { AppShell } from '@/components/layout/app-shell'
import { LeaderboardView } from '@/components/game/leaderboard-view'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

export default async function LeaderboardPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <LeaderboardView entries={ctx.leaderboard} enableFilters />
    </AppShell>
  )
}
