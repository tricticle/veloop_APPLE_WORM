import { AppShell } from '@/components/layout/app-shell'
import { WalletShopClient } from '@/components/wallet/wallet-shop-client'
import type { WormSkinId } from '@/lib/game/types'
import { BOOSTERS_CATALOG, WORM_SKINS_CATALOG } from '@/lib/server/economy-service'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

export default async function WalletPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile

  const boosters = BOOSTERS_CATALOG.map((item) => ({
    ...item,
    cost:
      item.id === 'SAFE_MOVE'
        ? ctx.economyConfig.boosterCoinCost
        : Math.round(ctx.economyConfig.boosterCoinCost * (item.cost / 80)),
    owned: profile?.boosters[item.inventoryKey] ?? 0,
  }))

  const ledger = (ctx.snapshot?.walletTransactions ?? []).map((w) => ({
    id: w.id,
    type: w.type,
    amount: w.amount,
    balanceBefore: w.balanceBefore,
    balanceAfter: w.balanceAfter,
    source: w.source,
    createdAt: w.createdAt instanceof Date ? w.createdAt.toISOString() : String(w.createdAt),
  }))

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <WalletShopClient
        initialCoins={profile?.coins ?? 0}
        initialEquippedSkin={(profile?.equippedSkin as WormSkinId | undefined) ?? 'emerald'}
        initialUnlockedSkins={profile?.unlockedSkins ?? ['emerald']}
        skins={WORM_SKINS_CATALOG}
        boosters={boosters}
        walletLedger={ledger}
      />
    </AppShell>
  )
}
