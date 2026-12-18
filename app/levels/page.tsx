import { AppShell } from '@/components/layout/app-shell'
import { LevelsPageClient } from '@/components/levels/levels-page-client'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

export default async function LevelsPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <LevelsPageClient
        unlockedThrough={profile?.currentLevel ?? 1}
        completedLevels={ctx.snapshot?.completedLevels ?? {}}
        levelStats={ctx.snapshot?.levelStats ?? {}}
      />
    </AppShell>
  )
}
