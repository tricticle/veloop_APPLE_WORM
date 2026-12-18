'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Coins, Gift, RefreshCw, ShieldCheck, Sparkles, XCircle } from 'lucide-react'
import { RewardClaimModal } from '@/components/rewards/reward-claim-modal'
import { RewardedAdModal, type AdVerifySuccessPayload, type PendingAdOpportunity } from '@/components/rewards/rewarded-ad-modal'
import type { RewardPlacement } from '@/lib/game/reward-types'
import type { OpportunityEligibility } from '@/services/ads/rewardedAdService'

type RewardHistoryEntry = {
  id: string
  rewardType: string
  amount: number
  source: string
  status: string
  createdAt: string
}

type RewardCenterClientProps = {
  initialCoins: number
  initialHistory: RewardHistoryEntry[]
}

export function RewardCenterClient({ initialCoins, initialHistory }: RewardCenterClientProps) {
  const [coins, setCoins] = useState(initialCoins)
  const [history, setHistory] = useState<RewardHistoryEntry[]>(initialHistory)
  const [eligibility, setEligibility] = useState<{
    adsAvailable: boolean
    cooldownRemainingSeconds: number
    dailyUsed: number
    dailyCap: number
    hourlyUsed: number
    hourlyCap: number
    placements: OpportunityEligibility[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [requesting, setRequesting] = useState<RewardPlacement | null>(null)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [modalPlacement, setModalPlacement] = useState<RewardPlacement>('DAILY_REWARD')
  const [opportunity, setOpportunity] = useState<PendingAdOpportunity | null>(null)
  const [claimResult, setClaimResult] = useState<AdVerifySuccessPayload | null>(null)

  async function refreshEligibility() {
    setLoading(true)
    try {
      const [eligRes, histRes] = await Promise.all([
        fetch('/api/rewards/eligibility'),
        fetch('/api/rewards/history'),
      ])
      if (eligRes.ok) setEligibility(await eligRes.json())
      if (histRes.ok) {
        const hData = await histRes.json()
        if (typeof hData?.coins === 'number') setCoins(hData.coins)
        if (Array.isArray(hData?.rewards)) setHistory(hData.rewards)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshEligibility()
  }, [])

  async function triggerAd(placement: RewardPlacement) {
    setError('')
    setRequesting(placement)
    try {
      const res = await fetch('/api/rewards/ad/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placement }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error ?? 'Could not request rewarded ad.')
        await refreshEligibility()
        return
      }
      setModalPlacement(placement)
      setOpportunity(data as PendingAdOpportunity)
      setModalOpen(true)
    } finally {
      setRequesting(null)
    }
  }

  function handleVerified(result: AdVerifySuccessPayload) {
    setModalOpen(false)
    setClaimResult(result)
    setCoins(result.newBalance)
    void refreshEligibility()
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#88c860]/30 bg-[#10291b] p-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#86ed5f]">
            VELoop Reward Center
          </p>
          <h1 className="mt-1 text-2xl font-black text-white">Server-Verified Rewarded Economy</h1>
          <p className="mt-1 text-sm text-[#c4d2bb]">
            Every ad opportunity enforces server cooldowns, daily/hourly limits, and HMAC-SHA256 verification.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-[#f3b733]/40 bg-[#3a2a0b]/70 px-4 py-2 text-right tabular-nums">
            <span className="block text-[11px] text-[#e7cf85]">Wallet Balance</span>
            <strong className="text-lg font-black text-[#fde274] inline-flex items-center gap-1.5">
              <Coins className="h-4 w-4" aria-hidden="true" /> {coins.toLocaleString()}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => void refreshEligibility()}
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/15 bg-white/5 text-[#d7e2cc] hover:bg-white/10"
            aria-label="Refresh reward eligibility"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </section>

      {eligibility && (
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#0d2217] p-4 tabular-nums">
            <p className="text-xs text-[#a2b49a]">Cooldown Status</p>
            <p className="mt-1 flex items-center gap-2 text-lg font-extrabold text-white">
              <Clock className="h-4 w-4 text-sky-300" aria-hidden="true" />
              {eligibility.cooldownRemainingSeconds > 0
                ? `${eligibility.cooldownRemainingSeconds}s wait`
                : 'Ready now'}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0d2217] p-4 tabular-nums">
            <p className="text-xs text-[#a2b49a]">Daily Cap Used</p>
            <p className="mt-1 text-lg font-extrabold text-white">
              {eligibility.dailyUsed} / {eligibility.dailyCap}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0d2217] p-4 tabular-nums">
            <p className="text-xs text-[#a2b49a]">Hourly Cap Used</p>
            <p className="mt-1 text-lg font-extrabold text-white">
              {eligibility.hourlyUsed} / {eligibility.hourlyCap}
            </p>
          </div>
        </section>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-100">
          {error}
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(eligibility?.placements ?? []).map((p) => {
          const isHubClaimable = p.placement === 'DAILY_REWARD' || p.placement === 'BOOSTER'
          return (
            <article
              key={p.placement}
              className="flex flex-col justify-between rounded-2xl border border-white/12 bg-[#0e2418] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#fde274]">
                    <Gift className="h-4 w-4" aria-hidden="true" /> {p.placement.replaceAll('_', ' ')}
                  </span>
                  {p.eligible ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6ef082]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Eligible
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Gated
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm font-bold text-white">{p.rewardSummary}</p>
                <p className="mt-1 text-xs text-[#a6b99d]">
                  {p.reason ?? 'Available during active levels or right here in Reward Center.'}
                </p>
              </div>
              <div className="mt-4 pt-2">
                {isHubClaimable ? (
                  <button
                    type="button"
                    disabled={!p.eligible || requesting !== null}
                    onClick={() => triggerAd(p.placement)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#4cd14f] px-4 py-2 text-xs font-extrabold text-[#06210d] hover:bg-[#5ee060] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {requesting === p.placement ? 'Opening…' : 'Watch Ad & Claim'}
                  </button>
                ) : (
                  <span className="block rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-center text-[11px] font-semibold text-[#b8c6ae]">
                    Triggered directly inside active puzzle runs
                  </span>
                )}
              </div>
            </article>
          )
        })}
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-white">
            <ShieldCheck className="h-4 w-4 text-[#6ef082]" aria-hidden="true" /> Immutable Reward Audit Log
          </h2>
          <span className="text-xs text-[#9cb094]">Latest {history.length} events</span>
        </div>
        {history.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-white/10 text-[#9db195]">
                  <th className="py-2 pr-4">Reward Type</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-4 font-bold text-white">{item.rewardType}</td>
                    <td className="py-2.5 pr-4 font-bold text-[#fde274]">+{item.amount.toLocaleString()}</td>
                    <td className="py-2.5 pr-4 text-[#b8c7af]">{item.source}</td>
                    <td className="py-2.5 pr-4 text-[#86ed5f]">{item.status}</td>
                    <td className="py-2.5 text-[#98ab90]">{item.createdAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#9eb096]">No rewards logged yet.</p>
        )}
      </section>

      <RewardedAdModal
        open={modalOpen}
        placement={modalPlacement}
        opportunity={opportunity}
        onClose={() => setModalOpen(false)}
        onVerified={handleVerified}
      />

      <RewardClaimModal
        open={Boolean(claimResult)}
        message={claimResult?.message ?? ''}
        coinsAwarded={claimResult?.coinsAwarded}
        scoreAwarded={claimResult?.scoreAwarded}
        boosterName={claimResult?.grantedBooster ? 'Safe Move Shield' : undefined}
        newBalance={claimResult?.newBalance}
        onClose={() => setClaimResult(null)}
      />
    </div>
  )
}
