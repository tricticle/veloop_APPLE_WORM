'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  BarChart3,
  Coins,
  KeyRound,
  LockKeyhole,
  LogOut,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import type { EconomyConfig } from '@/lib/game/economy-config'

type AdminSection = 'overview' | 'economy' | 'rewards' | 'analytics'

type AdminKpis = {
  opportunitiesToday: number
  completedAdsToday: number
  adCompletionRate: number
  reviveConversionRate: number
  doubleScoreConversionRate: number
  doubleCoinsUses: number
  coinsGranted: number
  coinsSpent: number
  avgAdsPerUser: number
  avgRewardPerUser: number
  totalUsers: number
  totalSessions: number
}

type AnalyticsEvent = {
  id: string
  userId: string | null
  sessionId: string | null
  eventName: string
  placement: string | null
  metadata: Record<string, unknown>
  createdAt: string
}

type RewardRow = {
  id: string
  userId: string
  rewardType: string
  amount: number
  source: string
  adProvider: string | null
  status: string
  createdAt: string
}

type WalletRow = {
  id: string
  userId: string
  type: string
  amount: number
  balanceAfter: number
  source: string
  createdAt: string
}

export function AdminDashboard({ section }: { section: AdminSection }) {
  const [authState, setAuthState] = useState<{ loading: boolean; configured: boolean; authenticated: boolean }>({
    loading: true,
    configured: false,
    authenticated: false,
  })
  const [passcode, setPasscode] = useState('')
  const [authError, setAuthError] = useState('')
  const [config, setConfig] = useState<EconomyConfig | null>(null)
  const [kpis, setKpis] = useState<AdminKpis | null>(null)
  const [events, setEvents] = useState<AnalyticsEvent[]>([])
  const [rewards, setRewards] = useState<RewardRow[]>([])
  const [wallets, setWallets] = useState<WalletRow[]>([])
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  const loadData = useCallback(async () => {
    const [econRes, analyticsRes, rewardsRes] = await Promise.all([
      fetch('/api/admin/economy'),
      fetch('/api/admin/analytics'),
      fetch('/api/admin/rewards'),
    ])
    if (econRes.ok) {
      const d = await econRes.json()
      setConfig(d.config)
    }
    if (analyticsRes.ok) {
      const d = await analyticsRes.json()
      setKpis(d.kpis)
      setEvents(d.events ?? [])
    }
    if (rewardsRes.ok) {
      const d = await rewardsRes.json()
      setRewards(d.rewardTransactions ?? [])
      setWallets(d.walletTransactions ?? [])
    }
  }, [])

  useEffect(() => {
    async function init() {
      const res = await fetch('/api/admin/claim')
      const data = await res.json().catch(() => ({ configured: false, authenticated: false }))
      setAuthState({
        loading: false,
        configured: Boolean(data.configured),
        authenticated: Boolean(data.authenticated),
      })
      if (data.authenticated) {
        await loadData()
      }
    }
    void init()
  }, [loadData])

  async function handleClaim(e: React.FormEvent) {
    e.preventDefault()
    setAuthError('')
    const res = await fetch('/api/admin/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setAuthError(data?.error ?? 'Authentication failed.')
      return
    }
    setPasscode('')
    setAuthState({ loading: false, configured: true, authenticated: true })
    await loadData()
  }

  async function handleLogout() {
    await fetch('/api/admin/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'LOGOUT' }),
    })
    setAuthState((prev) => ({ ...prev, authenticated: false }))
  }

  async function handleSaveEconomy(e: React.FormEvent) {
    e.preventDefault()
    if (!config) return
    setSaving(true)
    setNotice('')
    try {
      const res = await fetch('/api/admin/economy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setNotice(data?.error ?? 'Could not save economy config.')
        return
      }
      setConfig(data.config)
      setNotice('Economy rules saved & active across all clients.')
    } finally {
      setSaving(false)
    }
  }

  if (authState.loading) {
    return <p className="py-10 text-center text-sm text-[#c4d2bb]">Checking admin session…</p>
  }

  if (!authState.authenticated) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#f3b733]/35 bg-[#10261a] p-6 shadow-2xl">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#fde274]">
          <LockKeyhole className="h-4 w-4" aria-hidden="true" />
          <span>{authState.configured ? 'Admin Access Gate' : 'First-Run Admin Setup'}</span>
        </div>
        <h1 className="mt-2 text-xl font-black text-white">
          {authState.configured ? 'Unlock VELoop Console' : 'Create Admin Passcode'}
        </h1>
        <p className="mt-1 text-xs text-[#b8c7af]">
          {authState.configured
            ? 'Enter the administrator passcode (or ADMIN_PASSCODE environment secret) to access live economy controls.'
            : 'No admin passcode is configured yet. Set a 6+ character passcode to protect this console.'}
        </p>

        <form onSubmit={handleClaim} className="mt-4 space-y-3">
          <div>
            <label htmlFor="admin-passcode" className="block text-xs font-semibold text-[#dbe5d2]">
              Administrator Passcode
            </label>
            <input
              id="admin-passcode"
              type="password"
              required
              minLength={6}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white focus:border-[#86ed5f] focus:outline-none"
            />
          </div>
          {authError && (
            <p role="alert" className="text-xs font-bold text-rose-300">
              {authError}
            </p>
          )}
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f3b733] px-4 py-2.5 text-sm font-extrabold text-[#2a1d04] hover:bg-[#ffd05b]"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            {authState.configured ? 'Unlock Admin Console' : 'Initialize & Unlock'}
          </button>
        </form>
      </div>
    )
  }

  const tabs: Array<{ key: AdminSection; href: string; label: string; Icon: typeof ShieldCheck }> = [
    { key: 'overview', href: '/admin', label: 'Overview', Icon: ShieldCheck },
    { key: 'economy', href: '/admin/economy', label: 'Economy Config', Icon: Settings2 },
    { key: 'rewards', href: '/admin/rewards', label: 'Rewards & Ledger', Icon: Coins },
    { key: 'analytics', href: '/admin/analytics', label: 'Analytics & Telemetry', Icon: BarChart3 },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#88c860]/30 bg-[#10291b] p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#86ed5f]">
            VELoop Operations Console
          </p>
          <h1 className="mt-0.5 text-2xl font-black text-white">Economy, Rewards &amp; Telemetry</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map(({ key, href, label, Icon }) => (
            <Link
              key={key}
              href={href}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
                section === key
                  ? 'bg-[#4cd14f] text-[#06210d]'
                  : 'border border-white/15 bg-white/5 text-[#d4decb] hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-950/40 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-900/50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Lock
          </button>
        </div>
      </div>

      {(section === 'overview' || section === 'analytics') && kpis && (
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 tabular-nums">
          {[
            { label: 'Opportunities Today', val: kpis.opportunitiesToday },
            { label: 'Completed Ads Today', val: kpis.completedAdsToday },
            { label: 'Ad Completion Rate', val: `${kpis.adCompletionRate}%` },
            { label: 'Revive Conversion', val: `${kpis.reviveConversionRate}%` },
            { label: '2x Score Conversion', val: `${kpis.doubleScoreConversionRate}%` },
            { label: '2x Coins Uses', val: kpis.doubleCoinsUses },
            { label: 'Total Coins Granted', val: kpis.coinsGranted.toLocaleString() },
            { label: 'Total Coins Spent', val: kpis.coinsSpent.toLocaleString() },
            { label: 'Avg Ads / User', val: kpis.avgAdsPerUser },
            { label: 'Avg Reward / User', val: kpis.avgRewardPerUser },
          ].map((m) => (
            <article key={m.label} className="rounded-xl border border-white/10 bg-[#0d2217] p-4">
              <p className="text-[11px] font-semibold text-[#9eb196]">{m.label}</p>
              <p className="mt-1 text-xl font-black text-white">{m.val}</p>
            </article>
          ))}
        </section>
      )}

      {(section === 'overview' || section === 'economy') && config && (
        <form onSubmit={handleSaveEconomy} className="space-y-5 rounded-2xl border border-white/10 bg-[#0d2217] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white">Remote Economy Rules</h2>
              <p className="text-xs text-[#a9ba9f]">
                Adjust ad caps, cooldowns, reward multipliers, and shop pricing in real time.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4cd14f] px-4 py-2 text-xs font-extrabold text-[#06210d] hover:bg-[#5ee060] disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving…' : 'Save Economy Config'}
            </button>
          </div>

          {notice && (
            <p role="status" className="rounded-xl border border-[#86ed5f]/40 bg-[#173b23] px-3 py-2 text-xs font-bold text-[#c7ffaa]">
              {notice}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['reviveEnabled', 'Ad Revive Enabled'],
                ['doubleScoreEnabled', '2x Score Ad Enabled'],
                ['doubleCoinsEnabled', '2x Coins Ad Enabled'],
                ['extraMovesEnabled', 'Extra Moves Ad Enabled'],
                ['hintEnabled', 'Ad Hint Enabled'],
                ['boosterEnabled', 'Booster Ad Enabled'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-xs font-semibold text-white"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(config[key])}
                  onChange={(e) => setConfig({ ...config, [key]: e.target.checked })}
                  className="h-4 w-4 accent-[#4cd14f]"
                />
              </label>
            ))}

            <label className="flex flex-col rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs font-semibold text-[#c9d6be]">
              <span>Ad Provider Mode</span>
              <select
                value={config.adProvider}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    adProvider: e.target.value as EconomyConfig['adProvider'],
                  })
                }
                className="mt-1 rounded-lg border border-white/15 bg-[#0a1c12] px-2 py-1 text-white"
              >
                <option value="VELOOP_WEB">VELOOP_WEB (5s Mock Video)</option>
                <option value="CONNECTED">CONNECTED (Verified)</option>
                <option value="UNCONFIGURED">UNCONFIGURED (Disabled)</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4 tabular-nums">
            {(
              [
                ['minimumSecondsBetweenRewardedAds', 'Cooldown (sec)'],
                ['dailyRewardedAdCap', 'Daily Ad Cap'],
                ['hourlyRewardedAdCap', 'Hourly Ad Cap'],
                ['sessionRewardedAdCap', 'Session Ad Cap'],
                ['maxRevivesPerLevel', 'Max Revives / Level'],
                ['extraMoves', 'Extra Moves Grant'],
                ['doubleScoreMultiplier', '2x Score Mult'],
                ['doubleCoinsMultiplier', '2x Coins Mult'],
                ['hintCoinCost', 'Hint Cost (Acorns)'],
                ['boosterCoinCost', 'Shield Cost (Acorns)'],
                ['levelCompletionCoins', 'Level Clear Acorns'],
                ['threeStarBonusCoins', '3★ Bonus Acorns'],
                ['dailyChallengeCoins', 'Daily Clear Acorns'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex flex-col rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs font-semibold text-[#b8c6ae]"
              >
                <span>{label}</span>
                <input
                  type="number"
                  min={0}
                  value={Number(config[key])}
                  onChange={(e) =>
                    setConfig({ ...config, [key]: Number(e.target.value) || 0 })
                  }
                  className="mt-1 rounded-lg border border-white/15 bg-[#0a1c12] px-2 py-1.5 text-sm font-bold text-white"
                />
              </label>
            ))}
          </div>
        </form>
      )}

      {(section === 'overview' || section === 'rewards') && (
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-white">
              <Sparkles className="h-4 w-4 text-[#fde274]" aria-hidden="true" /> Reward Transactions
            </h2>
            <div className="mt-3 max-h-80 overflow-auto text-xs tabular-nums">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-white/10 text-[#9db195]">
                    <th className="py-2 pr-3">Placement</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">Provider</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {rewards.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 font-bold text-white">{r.rewardType}</td>
                      <td className="py-2 pr-3 text-[#6ef082]">+{r.amount}</td>
                      <td className="py-2 pr-3 text-[#b5c4ab]">{r.adProvider ?? r.source}</td>
                      <td className="py-2 text-[#93a78b]">{r.createdAt.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-white">
              <Coins className="h-4 w-4 text-[#f3b733]" aria-hidden="true" /> Global Wallet Ledger
            </h2>
            <div className="mt-3 max-h-80 overflow-auto text-xs tabular-nums">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-white/10 text-[#9db195]">
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Change</th>
                    <th className="py-2 pr-3">Balance</th>
                    <th className="py-2">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {wallets.map((w) => (
                    <tr key={w.id}>
                      <td className="py-2 pr-3 font-bold text-white">{w.type}</td>
                      <td className={`py-2 pr-3 font-bold ${w.amount >= 0 ? 'text-[#6ef082]' : 'text-rose-300'}`}>
                        {w.amount >= 0 ? '+' : ''}{w.amount}
                      </td>
                      <td className="py-2 pr-3 text-[#fde274]">{w.balanceAfter}</td>
                      <td className="py-2 text-[#a8b89f]">{w.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {(section === 'overview' || section === 'analytics') && (
        <section className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-white">
            <Activity className="h-4 w-4 text-sky-300" aria-hidden="true" /> Live Economy Telemetry Stream
          </h2>
          <div className="mt-3 max-h-80 overflow-auto text-xs tabular-nums">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/10 text-[#9db195]">
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Placement</th>
                  <th className="py-2 pr-3">Details</th>
                  <th className="py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-3 font-bold text-white">{ev.eventName}</td>
                    <td className="py-2 pr-3 text-[#fde274]">{ev.placement ?? '—'}</td>
                    <td className="py-2 pr-3 text-[#b5c4ab]">{JSON.stringify(ev.metadata)}</td>
                    <td className="py-2 text-[#93a78b]">{ev.createdAt.replace('T', ' ').slice(0, 19)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
