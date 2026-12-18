'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Apple, CircleHelp, Coins, Gift, History, ShieldCheck, ShoppingBag, Sparkles } from 'lucide-react'
import { RewardClaimModal } from '@/components/rewards/reward-claim-modal'
import { RewardedAdModal, type AdVerifySuccessPayload, type PendingAdOpportunity } from '@/components/rewards/rewarded-ad-modal'
import type { EconomyConfig } from '@/lib/game/economy-config'
import type { RewardPlacement } from '@/lib/game/reward-types'

export type RewardHistoryItem = {
  id: string
  type: string
  amount: number
  source: string
  status?: string
  createdAt: string
}

type RewardsViewProps = {
  config: EconomyConfig
  coins: number | null
  signedIn: boolean
  adsAvailable: boolean
  history: RewardHistoryItem[]
  onCoinsUpdated?: (nextBalance: number) => void
}

export function RewardsView({
  config,
  coins,
  signedIn,
  adsAvailable,
  history,
  onCoinsUpdated,
}: RewardsViewProps) {
  const adsConnected = adsAvailable
  const [localCoins, setLocalCoins] = useState<number | null>(coins)
  const [localHistory, setLocalHistory] = useState<RewardHistoryItem[]>(history)
  const [pendingPlacement, setPendingPlacement] = useState<RewardPlacement>('DAILY_REWARD')
  const [opportunity, setOpportunity] = useState<PendingAdOpportunity | null>(null)
  const [adModalOpen, setAdModalOpen] = useState(false)
  const [claimResult, setClaimResult] = useState<AdVerifySuccessPayload | null>(null)
  const [statusError, setStatusError] = useState('')
  const [loadingPlacement, setLoadingPlacement] = useState<string | null>(null)

  const displayCoins = localCoins ?? coins

  async function requestAd(placement: RewardPlacement) {
    setStatusError('')
    setLoadingPlacement(placement)
    try {
      const res = await fetch('/api/rewards/ad/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ placement }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setStatusError(typeof data?.error === 'string' ? data.error : 'Ad reward unavailable right now.')
        return
      }
      setPendingPlacement(placement)
      setOpportunity(data as PendingAdOpportunity)
      setAdModalOpen(true)
    } catch {
      setStatusError('Could not connect to reward service.')
    } finally {
      setLoadingPlacement(null)
    }
  }

  function handleVerified(result: AdVerifySuccessPayload) {
    setAdModalOpen(false)
    setClaimResult(result)
    setLocalCoins(result.newBalance)
    onCoinsUpdated?.(result.newBalance)
    setLocalHistory((prev) => [
      {
        id: `ad-${Date.now()}`,
        type: result.rewardType,
        amount: result.coinsAwarded || 1,
        source: `AD_${result.rewardType}`,
        status: result.status,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ].slice(0, 12))
  }

  return (
    <section className="view-panel rewards-view" aria-labelledby="rewards-title">
      <div className="view-heading">
        <div>
          <p className="eyebrow">VELoop Reward Economy</p>
          <h2 id="rewards-title">Good runs grow good things.</h2>
          <p className="view-description">
            Every coin, booster, and video reward is validated server-side with unique event IDs, cooldowns, and daily caps.
          </p>
        </div>
        <Link
          href="/wallet"
          className="inline-flex items-center gap-2 rounded-xl border border-[#f3b733]/40 bg-[#3a2a0b]/70 px-4 py-2 text-xs font-bold text-[#fde274] hover:bg-[#4e380e]"
        >
          <ShoppingBag className="h-4 w-4" aria-hidden="true" /> Open Acorn Shop
        </Link>
      </div>

      <div className="reward-overview-grid">
        <article className="reward-balance-card">
          <div className="reward-card-icon"><Coins aria-hidden="true" /></div>
          <p className="reward-label">Your acorn wallet</p>
          <p className="reward-balance">
            {displayCoins !== null ? displayCoins.toLocaleString() : '—'} <span>acorns</span>
          </p>
          <p className="reward-card-note">
            {signedIn
              ? `Earn +${config.levelCompletionCoins} acorns on each first clear (+${config.threeStarBonusCoins} for 3★).`
              : 'Preview balance active. Sign in anytime to sync across devices.'}
          </p>
        </article>
        <article className="reward-earn-card">
          <div className="reward-card-icon reward-card-icon-coral"><Apple aria-hidden="true" /></div>
          <p className="reward-label">Level &amp; Daily Rewards</p>
          <p className="reward-balance">+{config.levelCompletionCoins} / +{config.dailyChallengeCoins} <span>acorns</span></p>
          <p className="reward-card-note">
            Daily Challenge grants +{config.dailyChallengeCoins} acorns once per day and grows your streak.
          </p>
        </article>
      </div>

      <article className="ad-provider-card">
        <div className="ad-provider-copy">
          <div className="ad-provider-icon"><Gift aria-hidden="true" /></div>
          <div className="ad-provider-text">
            <div className="provider-title-row">
              <h3>Opt-in video rewards</h3>
              <span className={`provider-status ${adsConnected ? 'provider-status-live' : ''}`}>
                {adsConnected ? 'Server Verified' : 'Not connected'}
              </span>
            </div>
            <p>
              {adsConnected
                ? `Watch short previews to earn +${Math.max(40, config.levelCompletionCoins * 2)} bonus acorns or a Safe Move Shield.`
                : 'Rewarded ads are currently paused by economy policy. Hints and level rewards remain active.'}
            </p>
          </div>
        </div>
        {adsConnected ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loadingPlacement !== null}
              onClick={() => requestAd('DAILY_REWARD')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4cd14f] px-4 py-2 text-xs font-extrabold text-[#06210d] hover:bg-[#5ce05f] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {loadingPlacement === 'DAILY_REWARD' ? 'Starting…' : `+${Math.max(40, config.levelCompletionCoins * 2)} Acorns`}
            </button>
            <button
              type="button"
              disabled={loadingPlacement !== null}
              onClick={() => requestAd('BOOSTER')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#86ed5f]/40 bg-[#183d25] px-4 py-2 text-xs font-bold text-[#d5ffbe] hover:bg-[#225233] disabled:opacity-50"
            >
              <Gift className="h-4 w-4" aria-hidden="true" />
              {loadingPlacement === 'BOOSTER' ? 'Starting…' : 'Free Shield'}
            </button>
          </div>
        ) : (
          <button className="disabled-provider-button" type="button" disabled aria-describedby="ad-provider-note">
            <Sparkles aria-hidden="true" /> Provider required
          </button>
        )}
      </article>

      {statusError && (
        <p role="alert" className="rounded-xl border border-amber-400/35 bg-amber-950/60 px-4 py-2.5 text-xs text-amber-200">
          {statusError}
        </p>
      )}

      <section className="reward-history" aria-labelledby="reward-history-title">
        <div className="reward-history-heading">
          <div><History aria-hidden="true" /><h3 id="reward-history-title">Recent wallet activity</h3></div>
          <span>Latest entries</span>
        </div>
        {localHistory.length ? (
          <ul className="reward-history-list">
            {localHistory.map((entry) => (
              <li key={entry.id}>
                <span className="history-entry-icon"><Coins aria-hidden="true" /></span>
                <span className="history-entry-copy">
                  <strong>{entry.type.replaceAll('_', ' ').toLowerCase()}</strong>
                  <small>{entry.status ?? entry.source.replaceAll('_', ' ').toLowerCase()} · {entry.createdAt.slice(0, 10)}</small>
                </span>
                <span className="history-entry-amount">{entry.amount >= 0 ? '+' : ''}{entry.amount.toLocaleString()}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="reward-history-empty">No wallet activity yet. Finish a level or claim a bonus crate to earn acorns.</p>
        )}
      </section>

      <p className="economy-note" id="ad-provider-note">
        <ShieldCheck aria-hidden="true" />
        <span>Ad events are verified server-side with HMAC challenge tokens, unique event IDs, cooldowns, and an immutable ledger.</span>
      </p>
      <div className="reward-footnote">
        <CircleHelp aria-hidden="true" />
        <p>Acorns are an in-game currency with no cash value. Visit <Link href="/rewards" className="underline">Reward Center</Link> for live eligibility caps.</p>
      </div>

      <RewardedAdModal
        open={adModalOpen}
        placement={pendingPlacement}
        opportunity={opportunity}
        onClose={() => setAdModalOpen(false)}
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
    </section>
  )
}
