import { AppShell } from '@/components/layout/app-shell'
import { RewardCenterClient } from '@/components/rewards/reward-center-client'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

export default async function RewardsPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile
  const history = (ctx.snapshot?.rewardTransactions ?? []).map((r) => ({
    id: r.id,
    rewardType: r.rewardType,
    amount: r.amount,
    source: r.source,
    status: r.status,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  }))

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <RewardCenterClient initialCoins={profile?.coins ?? 0} initialHistory={history} />
    </AppShell>
  )
}
