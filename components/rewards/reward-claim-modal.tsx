'use client'

import { Coins, Shield, Sparkles, Trophy, X } from 'lucide-react'

type RewardClaimModalProps = {
  open: boolean
  title?: string
  message: string
  coinsAwarded?: number
  scoreAwarded?: number
  boosterName?: string
  newBalance?: number
  onClose: () => void
}

export function RewardClaimModal({
  open,
  title = 'Reward Claimed!',
  message,
  coinsAwarded = 0,
  scoreAwarded = 0,
  boosterName,
  newBalance,
  onClose,
}: RewardClaimModalProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reward-claim-modal-title"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#f3b733]/45 bg-[#122b1d] p-6 text-center text-[#f7f0d8] shadow-2xl">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reward notification"
            className="rounded-lg p-1 text-[#c6ceb8] hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-2xl border border-[#f3b733]/50 bg-gradient-to-br from-[#473308] to-[#231904] text-[#fde274] shadow-lg">
          {scoreAwarded > 0 ? (
            <Trophy className="h-8 w-8" aria-hidden="true" />
          ) : boosterName ? (
            <Shield className="h-8 w-8 text-[#6ef082]" aria-hidden="true" />
          ) : (
            <Coins className="h-8 w-8" aria-hidden="true" />
          )}
        </div>

        <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-[#86ed5f]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Verified Server Grant
        </p>
        <h3 id="reward-claim-modal-title" className="mt-1 text-xl font-extrabold text-white">
          {title}
        </h3>
        <p className="mt-2 text-sm text-[#cbd8c2]">{message}</p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-bold tabular-nums">
          {coinsAwarded > 0 && (
            <span className="rounded-lg border border-[#f3b733]/40 bg-[#3a2a0b]/80 px-3 py-1.5 text-[#fde274]">
              +{coinsAwarded.toLocaleString()} Acorns
            </span>
          )}
          {scoreAwarded > 0 && (
            <span className="rounded-lg border border-[#86ed5f]/40 bg-[#1a4326]/80 px-3 py-1.5 text-[#a9f58b]">
              +{scoreAwarded.toLocaleString()} Score
            </span>
          )}
          {boosterName && (
            <span className="rounded-lg border border-sky-400/40 bg-sky-950/60 px-3 py-1.5 text-sky-200">
              +1 {boosterName}
            </span>
          )}
          {typeof newBalance === 'number' && (
            <span className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[#f4edd9]">
              Wallet: {newBalance.toLocaleString()}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-[#4cd14f] px-4 py-2.5 text-sm font-extrabold text-[#06210d] hover:bg-[#60df63]"
        >
          Continue Adventure
        </button>
      </div>
    </div>
  )
}
