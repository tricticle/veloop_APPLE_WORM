'use client'

import { useState } from 'react'
import { Check, Coins, Eraser, Footprints, History, Palette, Shield, Sparkles } from 'lucide-react'
import type { BoosterInventory, BoosterType, WormSkinId } from '@/lib/game/types'

type SkinItem = {
  id: WormSkinId
  name: string
  description: string
  cost: number
  swatch: string
  accent: string
}

type BoosterItem = {
  id: BoosterType
  inventoryKey: keyof BoosterInventory
  name: string
  description: string
  cost: number
  owned: number
}

type WalletEntry = {
  id: string
  type: string
  amount: number
  balanceBefore: number
  balanceAfter: number
  source: string
  createdAt: string
}

type WalletShopClientProps = {
  initialCoins: number
  initialEquippedSkin: WormSkinId
  initialUnlockedSkins: string[]
  skins: SkinItem[]
  boosters: BoosterItem[]
  walletLedger: WalletEntry[]
}

export function WalletShopClient({
  initialCoins,
  initialEquippedSkin,
  initialUnlockedSkins,
  skins,
  boosters: initialBoosters,
  walletLedger,
}: WalletShopClientProps) {
  const [coins, setCoins] = useState(initialCoins)
  const [equippedSkin, setEquippedSkin] = useState<WormSkinId>(initialEquippedSkin)
  const [unlockedSkins, setUnlockedSkins] = useState<string[]>(initialUnlockedSkins)
  const [boosters, setBoosters] = useState<BoosterItem[]>(initialBoosters)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleSkinAction(skin: SkinItem, action: 'BUY_SKIN' | 'EQUIP_SKIN') {
    setBusyKey(skin.id)
    setMessage('')
    setError('')
    try {
      const res = await fetch('/api/shop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, skinId: skin.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error ?? 'Purchase could not be completed.')
        return
      }
      if (typeof data.coins === 'number') setCoins(data.coins)
      if (Array.isArray(data.unlockedSkins)) setUnlockedSkins(data.unlockedSkins)
      if (data.equippedSkin) setEquippedSkin(data.equippedSkin)
      setMessage(
        action === 'BUY_SKIN'
          ? `Unlocked & equipped ${skin.name}!`
          : `Equipped ${skin.name}!`,
      )
    } finally {
      setBusyKey(null)
    }
  }

  async function handleBuyBooster(booster: BoosterItem) {
    setBusyKey(booster.id)
    setMessage('')
    setError('')
    try {
      const res = await fetch('/api/shop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'BUY_BOOSTER', boosterId: booster.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error ?? 'Booster purchase failed.')
        return
      }
      if (typeof data.coins === 'number') setCoins(data.coins)
      if (data.boosters) {
        setBoosters((prev) =>
          prev.map((item) => ({
            ...item,
            owned: data.boosters[item.inventoryKey] ?? item.owned,
          })),
        )
      }
      setMessage(`Added +1 ${booster.name} to your pack!`)
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="space-y-7">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#f3b733]/35 bg-gradient-to-r from-[#231d0b] to-[#102819] p-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#fde274]">
            Wallet &amp; Grove Outfitter
          </p>
          <h1 className="mt-1 text-2xl font-black text-white">Worm Skins, Boosters &amp; Ledger</h1>
          <p className="mt-1 text-sm text-[#cbd6be]">
            Every purchase debits your server wallet atomically and writes an immutable ledger entry.
          </p>
        </div>
        <div className="rounded-xl border border-[#f3b733]/45 bg-[#3a2a0b]/80 px-5 py-3 text-right tabular-nums">
          <span className="block text-[11px] font-semibold text-[#e6cf84]">Available Balance</span>
          <strong className="mt-0.5 inline-flex items-center gap-2 text-2xl font-black text-[#fde274]">
            <Coins className="h-5 w-5" aria-hidden="true" />
            {coins.toLocaleString()}
          </strong>
        </div>
      </section>

      {message && (
        <p role="status" className="rounded-xl border border-[#86ed5f]/40 bg-[#183d25] px-4 py-2.5 text-xs font-bold text-[#c7ffaa]">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-4 py-2.5 text-xs font-bold text-rose-100">
          {error}
        </p>
      )}

      <section aria-labelledby="skins-shop-title">
        <div className="mb-3 flex items-center gap-2">
          <Palette className="h-5 w-5 text-[#86ed5f]" aria-hidden="true" />
          <h2 id="skins-shop-title" className="text-lg font-extrabold text-white">
            Unified Worm Skins
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skins.map((skin) => {
            const unlocked = unlockedSkins.includes(skin.id)
            const equipped = equippedSkin === skin.id
            return (
              <article
                key={skin.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  equipped
                    ? 'border-[#86ed5f]/60 bg-[#133320]'
                    : 'border-white/12 bg-[#0d2217]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-6 w-12 rounded-full border border-white/25 shadow-inner"
                        style={{
                          background: `linear-gradient(90deg, ${skin.swatch}, ${skin.accent})`,
                        }}
                        aria-hidden="true"
                      />
                      <h3 className="text-base font-extrabold text-white">{skin.name}</h3>
                    </div>
                    {equipped && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#6ef082]/20 px-2 py-0.5 text-[11px] font-bold text-[#a6fa68]">
                        <Check className="h-3 w-3" aria-hidden="true" /> Equipped
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-[#b7c6ae]">{skin.description}</p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#fde274] tabular-nums">
                    {skin.cost === 0 ? 'Starter' : `${skin.cost} acorns`}
                  </span>
                  {equipped ? (
                    <span className="text-xs font-bold text-[#86ed5f]">Active</span>
                  ) : unlocked ? (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => handleSkinAction(skin, 'EQUIP_SKIN')}
                      className="rounded-xl border border-[#86ed5f]/40 bg-[#183d25] px-4 py-1.5 text-xs font-bold text-[#d5ffbe] hover:bg-[#225433]"
                    >
                      Equip
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyKey !== null || coins < skin.cost}
                      onClick={() => handleSkinAction(skin, 'BUY_SKIN')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#f3b733] px-4 py-1.5 text-xs font-extrabold text-[#2a1d04] hover:bg-[#ffd05b] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      {busyKey === skin.id ? 'Unlocking…' : `Unlock (${skin.cost})`}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section aria-labelledby="boosters-shop-title">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="h-5 w-5 text-[#6ef082]" aria-hidden="true" />
          <h2 id="boosters-shop-title" className="text-lg font-extrabold text-white">
            Tactical Trail Boosters
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {boosters.map((item) => {
            const Icon =
              item.id === 'SAFE_MOVE'
                ? Shield
                : item.id === 'EXTRA_MOVE'
                  ? Footprints
                  : Eraser
            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-white/12 bg-[#0d2217] p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 bg-white/5 text-[#86ed5f]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-bold text-[#dbe6cf] tabular-nums">
                      Owned: {item.owned}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-extrabold text-white">{item.name}</h3>
                  <p className="mt-1 text-xs text-[#b5c4ab]">{item.description}</p>
                </div>
                <button
                  type="button"
                  disabled={busyKey !== null || coins < item.cost}
                  onClick={() => handleBuyBooster(item)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4cd14f] px-4 py-2 text-xs font-extrabold text-[#06210d] hover:bg-[#5ee060] disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
                >
                  <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                  {busyKey === item.id ? 'Purchasing…' : `Buy +1 for ${item.cost} acorns`}
                </button>
              </article>
            )
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-white">
          <History className="h-4 w-4 text-[#f3b733]" aria-hidden="true" /> Wallet Ledger (Credits &amp; Debits)
        </h2>
        {walletLedger.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-white/10 text-[#9db195]">
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Change</th>
                  <th className="py-2 pr-4">Balance After</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {walletLedger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-4 font-bold text-white">{entry.type}</td>
                    <td className="py-2.5 pr-4 text-[#b7c5ae]">{entry.source}</td>
                    <td
                      className={`py-2.5 pr-4 font-extrabold ${
                        entry.amount >= 0 ? 'text-[#6ef082]' : 'text-rose-300'
                      }`}
                    >
                      {entry.amount >= 0 ? '+' : ''}
                      {entry.amount.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 text-[#fde274]">{entry.balanceAfter.toLocaleString()}</td>
                    <td className="py-2.5 text-[#96a98e]">{entry.createdAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#9eb096]">No wallet ledger entries yet.</p>
        )}
      </section>
    </div>
  )
}
