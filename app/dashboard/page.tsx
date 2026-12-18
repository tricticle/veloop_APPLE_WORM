import Link from 'next/link'
import {
  Apple,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Coins,
  Flame,
  Gamepad2,
  Gift,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react'
import { AppShell } from '@/components/layout/app-shell'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile
  const completedCount = Object.keys(ctx.snapshot?.completedLevels ?? {}).length
  const unlockedAchCount = (ctx.snapshot?.achievements ?? []).filter((a) => a.unlocked).length
  const currentLevel = Math.min(50, Math.max(1, profile?.currentLevel ?? 1))

  const stats = [
    { label: 'Current Level', value: `${currentLevel} / 50`, Icon: Gamepad2, tone: 'text-[#86ed5f]' },
    { label: 'Completed Levels', value: completedCount.toLocaleString(), Icon: CheckCircle2, tone: 'text-emerald-300' },
    { label: 'Total Stars', value: `${(profile?.totalStars ?? 0).toLocaleString()} ★`, Icon: Star, tone: 'text-[#fde274]' },
    { label: 'Total Score', value: (profile?.totalScore ?? 0).toLocaleString(), Icon: Sparkles, tone: 'text-sky-300' },
    { label: 'Coin Balance', value: `${(profile?.coins ?? 0).toLocaleString()} acorns`, Icon: Coins, tone: 'text-[#f3b733]' },
    { label: 'Apples Collected', value: (profile?.applesCollected ?? 0).toLocaleString(), Icon: Apple, tone: 'text-rose-300' },
    { label: 'Best Streak', value: `${profile?.bestStreak ?? 0} days`, Icon: Flame, tone: 'text-orange-300' },
    { label: 'Achievements', value: `${unlockedAchCount} / ${ctx.snapshot?.achievements.length ?? 9}`, Icon: Trophy, tone: 'text-amber-300' },
    { label: 'Rewarded Ads', value: (profile?.rewardedAdsWatched ?? 0).toLocaleString(), Icon: Gift, tone: 'text-purple-300' },
  ]

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={currentLevel}
    >
      <div className="space-y-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#88c860]/25 bg-[#10291b] p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#86ed5f]">Player Dashboard</p>
            <h1 className="mt-1 text-2xl font-black text-white">
              Welcome back, {ctx.actor?.name ?? 'Explorer'}
            </h1>
            <p className="mt-1 text-sm text-[#c2d1b9]">
              Equipped skin: <strong className="capitalize text-[#fde274]">{profile?.equippedSkin ?? 'emerald'}</strong> ·
              Shields: <strong className="text-white">{profile?.boosters.safeMove ?? 0}</strong> ·
              +5 Moves: <strong className="text-white">{profile?.boosters.extraMove ?? 0}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/game/${currentLevel}`}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4cd14f] px-5 py-2.5 text-sm font-extrabold text-[#06210d] hover:bg-[#5ce05f]"
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" /> Continue Level {currentLevel}
            </Link>
            <Link
              href="/wallet"
              className="inline-flex items-center gap-2 rounded-xl border border-[#f3b733]/40 bg-[#3a2a0b]/70 px-4 py-2.5 text-xs font-bold text-[#fde274] hover:bg-[#4e380e]"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" /> Acorn Shop
            </Link>
          </div>
        </section>

        <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Player Metrics">
          {stats.map(({ label, value, Icon, tone }) => (
            <article
              key={label}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0d2217] p-4"
            >
              <div>
                <p className="text-xs font-semibold text-[#9eb196]">{label}</p>
                <p className="mt-1 text-xl font-black text-white tabular-nums">{value}</p>
              </div>
              <span className={`grid h-10 w-10 place-items-center rounded-xl bg-white/5 ${tone}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
            </article>
          ))}
        </section>

        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#f3b733]/35 bg-[#201c0b] p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#fde274]">
                <CalendarDays className="h-4 w-4" aria-hidden="true" /> Today&apos;s Daily Challenge
              </p>
              <span className="text-xs font-bold text-[#fde274] tabular-nums">
                +{ctx.economyConfig.dailyChallengeCoins} acorns
              </span>
            </div>
            <h2 className="mt-2 text-lg font-extrabold text-white">{ctx.daily.level.name}</h2>
            <p className="mt-1 text-xs text-[#cfc39f]">{ctx.daily.level.challengeText}</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#b9c7b0]">
                Status:{' '}
                {ctx.snapshot?.dailyChallenge.completedEntry ? (
                  <strong className="text-[#86ed5f]">Completed Today!</strong>
                ) : (
                  <strong className="text-amber-200">Available</strong>
                )}
              </span>
              <Link
                href="/game/daily"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#f3b733] px-4 py-2 text-xs font-extrabold text-[#2a1d04] hover:bg-[#ffcf56]"
              >
                <span>Play Daily</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#c9d7bf]">
                Recent Runs
              </h2>
              <Link href="/profile" className="text-xs font-bold text-[#86ed5f] hover:underline">
                Full Game History →
              </Link>
            </div>
            {ctx.snapshot?.sessionHistory.length ? (
              <ul className="mt-3 divide-y divide-white/10 text-xs">
                {ctx.snapshot.sessionHistory.slice(0, 5).map((s) => (
                  <li key={s.id} className="flex items-center justify-between py-2.5 tabular-nums">
                    <div>
                      <span className="font-bold text-white">
                        {s.levelId >= 1000 ? 'Daily Challenge' : `Level ${String(s.levelId).padStart(2, '0')}`}
                      </span>
                      <span className="ml-2 text-[#9bb094]">{s.status}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[#d9e4cf]">
                      <span>{s.moveCount} moves</span>
                      <span className="font-bold text-[#fde274]">{s.score.toLocaleString()} pts</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-xs text-[#9cb094]">
                No recent sessions yet. Play a level to record your runs!
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  )
}
