'use client'

import Link from 'next/link'
import { Coins, Eraser, Footprints, Lightbulb, Palette, Shield, Sparkles } from 'lucide-react'
import type { BoosterInventory, BoosterType, WormSkinId } from '@/lib/game/types'

type BoosterBarProps = {
  boosters: BoosterInventory
  shieldCharges: number
  coins: number
  hintCoinCost: number
  equippedSkin: WormSkinId
  adsAvailable: boolean
  disabled?: boolean
  onUseBooster: (booster: BoosterType) => void
  onBuyHintWithCoins: () => void
  onWatchAdHint: () => void
  onWatchAdBooster: () => void
}

const SKIN_LABELS: Record<WormSkinId, { label: string; color: string }> = {
  emerald: { label: 'Emerald', color: '#4cd14f' },
  golden: { label: 'Golden', color: '#f3b733' },
  cobalt: { label: 'Azure', color: '#4993f2' },
  berry: { label: 'Berry', color: '#e64d94' },
  frost: { label: 'Frost', color: '#57c9df' },
}

export function BoosterBar({
  boosters,
  shieldCharges,
  coins,
  hintCoinCost,
  equippedSkin,
  adsAvailable,
  disabled,
  onUseBooster,
  onBuyHintWithCoins,
  onWatchAdHint,
  onWatchAdBooster,
}: BoosterBarProps) {
  const skinMeta = SKIN_LABELS[equippedSkin] ?? SKIN_LABELS.emerald

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#88c860]/20 bg-[#0d2217]/90 px-3 py-2 text-xs text-[#e5ecd8]">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={disabled || boosters.safeMove <= 0}
          onClick={() => onUseBooster('SAFE_MOVE')}
          title="Safe Move Shield: absorbs 1 fatal hazard hit"
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-950/60 px-2.5 py-1.5 font-semibold text-emerald-100 transition hover:bg-emerald-900/70 disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
        >
          <Shield className="h-3.5 w-3.5 text-[#6ef082]" aria-hidden="true" />
          <span>Shield ({boosters.safeMove})</span>
          {shieldCharges > 0 && (
            <span className="rounded bg-[#6ef082]/25 px-1 text-[10px] font-bold text-[#a6fa68]">
              ACTIVE
            </span>
          )}
        </button>

        <button
          type="button"
          disabled={disabled || boosters.extraMove <= 0}
          onClick={() => onUseBooster('EXTRA_MOVE')}
          title="Add +5 Extra Moves immediately"
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-950/50 px-2.5 py-1.5 font-semibold text-amber-100 transition hover:bg-amber-900/60 disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
        >
          <Footprints className="h-3.5 w-3.5 text-[#fde274]" aria-hidden="true" />
          <span>+5 Moves ({boosters.extraMove})</span>
        </button>

        <button
          type="button"
          disabled={disabled || boosters.removeObstacle <= 0}
          onClick={() => onUseBooster('REMOVE_OBSTACLE')}
          title="Remove an adjacent thorn, hollow, gate, or inner timber wall"
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/30 bg-sky-950/50 px-2.5 py-1.5 font-semibold text-sky-100 transition hover:bg-sky-900/60 disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
        >
          <Eraser className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
          <span>Clear ({boosters.removeObstacle})</span>
        </button>

        <button
          type="button"
          disabled={disabled || coins < hintCoinCost}
          onClick={onBuyHintWithCoins}
          title={`Reveal optimal hint step for ${hintCoinCost} acorns`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#f3b733]/35 bg-[#332508]/75 px-2.5 py-1.5 font-semibold text-[#fde274] transition hover:bg-[#49360c] disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
        >
          <Lightbulb className="h-3.5 w-3.5 text-[#f3b733]" aria-hidden="true" />
          <span>Coin Hint ({hintCoinCost})</span>
        </button>

        {adsAvailable && (
          <>
            <button
              type="button"
              disabled={disabled}
              onClick={onWatchAdHint}
              className="inline-flex items-center gap-1 rounded-lg border border-lime-400/35 bg-lime-950/50 px-2.5 py-1.5 font-semibold text-lime-200 transition hover:bg-lime-900/60 disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5 text-lime-300" aria-hidden="true" />
              <span>Ad Hint</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={onWatchAdBooster}
              className="inline-flex items-center gap-1 rounded-lg border border-purple-400/35 bg-purple-950/50 px-2.5 py-1.5 font-semibold text-purple-200 transition hover:bg-purple-900/60 disabled:opacity-45"
            >
              <Shield className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
              <span>Free Shield Ad</span>
            </button>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Link
          href="/wallet"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-semibold text-[#d4ccb4] hover:bg-white/10 hover:text-white tabular-nums"
          title="Open Acorn Shop & Skins"
        >
          <Palette className="h-3.5 w-3.5" style={{ color: skinMeta.color }} aria-hidden="true" />
          <span>{skinMeta.label}</span>
          <span className="text-[#fde274] inline-flex items-center gap-0.5 ml-1">
            <Coins className="h-3 w-3" aria-hidden="true" />
            {coins}
          </span>
        </Link>
      </div>
    </div>
  )
}
