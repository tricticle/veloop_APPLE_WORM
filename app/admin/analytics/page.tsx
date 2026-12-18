import { AdminDashboard } from '@/components/admin/admin-dashboard'
import { AppShell } from '@/components/layout/app-shell'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

export default async function AdminAnalyticsPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <AdminDashboard section="analytics" />
    </AppShell>
  )
}
