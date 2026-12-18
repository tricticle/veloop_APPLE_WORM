import Link from 'next/link'
import {
  Apple,
  ArrowRight,
  CalendarDays,
  Coins,
  Compass,
  Gamepad2,
  Gift,
  LayoutDashboard,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react'
import { AppShell } from '@/components/layout/app-shell'
import { loadPageContext } from '@/lib/server/page-context'
import { GAME_NAME } from '@/src/config/gameConfig'

export const dynamic = 'force-dynamic'

export default async function LandingPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile
  const currentLevel = Math.min(50, Math.max(1, profile?.currentLevel ?? 1))
  const completedCount = Object.keys(ctx.snapshot?.completedLevels ?? {}).length

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={currentLevel}
    >
      <div className="space-y-8">
        <section className="relative overflow-hidden rounded-3xl border border-[#88c860]/30 bg-gradient-to-br from-[#133521] via-[#0e2618] to-[#081710] p-6 sm:p-10 shadow-2xl">
          <div className="grid gap-8 lg:grid-cols-[1.3fr_0.9fr] lg:items-center">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#86ed5f]/30 bg-[#1a4326]/70 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#a6fa68]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>50 Campaign Trails + 5 Showcase Vaults</span>
              </div>

              <div>
                <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl">
                  {GAME_NAME}
                </h1>
                <p className="mt-2 text-lg font-extrabold tracking-wide text-[#f3b733]">
                  EAT. GROW. SOLVE.
                </p>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#cad6c1] sm:text-base">
                  Guide your woodland worm across carved timber trails, frost glides, paired rune warps,
                  switches, and caged birds. Find the 3★ shortcut or claim verified acorn rewards to
                  unlock skins and tactical boosters.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={`/game/${currentLevel}`}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#4cd14f] to-[#34a241] px-6 py-3.5 text-sm font-black tracking-wide text-[#06210d] shadow-lg transition hover:brightness-105"
                >
                  <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                  <span>{completedCount > 0 ? `PLAY LEVEL ${String(currentLevel).padStart(2, '0')}` : 'PLAY NOW'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/levels"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#88c860]/35 bg-[#163824]/80 px-5 py-3.5 text-sm font-bold text-[#e8f5da] hover:bg-[#1e4a30]"
                >
                  <Compass className="h-4 w-4 text-[#86ed5f]" aria-hidden="true" />
                  <span>Browse 55 Levels</span>
                </Link>

                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3.5 text-sm font-semibold text-[#e6dec6] hover:bg-white/10"
                >
                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                  <span>Player Hub</span>
                </Link>
              </div>
            </div>

            <div className="grid gap-3.5">
              <div className="rounded-2xl border border-[#f3b733]/40 bg-[#28210a]/80 p-5 shadow-lg">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#fde274]">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> Daily Challenge
                    </p>
                    <h2 className="mt-1 text-lg font-extrabold text-white">
                      {ctx.daily.level.name}
                    </h2>
                    <p className="mt-1 text-xs text-[#d6cba8]">
                      Seed {ctx.daily.dateKey} · Par ≤{ctx.daily.level.optimalMoves} moves · +{ctx.economyConfig.dailyChallengeCoins} acorns
                    </p>
                  </div>
                  <span className="rounded-lg border border-[#f3b733]/40 bg-[#473309] px-2.5 py-1 text-xs font-extrabold text-[#fde274] tabular-nums">
                    +{ctx.economyConfig.dailyChallengeCoins}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-xs text-[#cbbd94] tabular-nums">
                    Streak: <strong className="text-white">{profile?.streakDays ?? 0}d</strong>
                  </span>
                  <Link
                    href="/game/daily"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#f3b733] px-3.5 py-2 text-xs font-extrabold text-[#2a1d04] hover:bg-[#ffd05b]"
                  >
                    <span>Play Daily</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {profile && (
                <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-white/12 bg-[#0d2317]/90 p-4 text-center tabular-nums">
                  <div>
                    <p className="text-[11px] text-[#9eb095]">Acorns</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#fde274]">
                      {profile.coins.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#9eb095]">Stars</p>
                    <p className="mt-0.5 text-lg font-extrabold text-[#86ed5f]">
                      {profile.totalStars}★
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#9eb095]">Best Score</p>
                    <p className="mt-0.5 text-lg font-extrabold text-white">
                      {profile.totalScore.toLocaleString()}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-4">
          <Link
            href="/rewards"
            className="group rounded-2xl border border-[#88c860]/25 bg-[#0f2619] p-5 transition hover:border-[#86ed5f]/60"
          >
            <Gift className="h-6 w-6 text-[#6ef082]" aria-hidden="true" />
            <h3 className="mt-3 text-base font-extrabold text-white group-hover:text-[#a6fa68]">
              Reward Center
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#b9c7b0]">
              Watch verified sponsor previews for revives, +5 moves, 2x score, 2x coins, and shields.
            </p>
          </Link>

          <Link
            href="/wallet"
            className="group rounded-2xl border border-[#f3b733]/25 bg-[#122618] p-5 transition hover:border-[#f3b733]/60"
          >
            <ShoppingBag className="h-6 w-6 text-[#f3b733]" aria-hidden="true" />
            <h3 className="mt-3 text-base font-extrabold text-white group-hover:text-[#fde274]">
              Worm Skins &amp; Boosters
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#b9c7b0]">
              Spend acorns on Golden, Azure, Berry, or Frost skins plus Safe Shield &amp; Trail Clearers.
            </p>
          </Link>

          <Link
            href="/achievements"
            className="group rounded-2xl border border-[#88c860]/25 bg-[#0f2619] p-5 transition hover:border-[#86ed5f]/60"
          >
            <Trophy className="h-6 w-6 text-amber-300" aria-hidden="true" />
            <h3 className="mt-3 text-base font-extrabold text-white group-hover:text-amber-200">
              Milestones &amp; Ranks
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#b9c7b0]">
              Track 3★ masteries, no-undo clears, bird rescues, and compete on filtered leaderboards.
            </p>
          </Link>

          <Link
            href="/help"
            className="group rounded-2xl border border-[#88c860]/25 bg-[#0f2619] p-5 transition hover:border-[#86ed5f]/60"
          >
            <ShieldCheck className="h-6 w-6 text-sky-300" aria-hidden="true" />
            <h3 className="mt-3 text-base font-extrabold text-white group-hover:text-sky-200">
              Field Guide &amp; Rules
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#b9c7b0]">
              Learn Chrono, Mystery &amp; Mega apples, Switches, Pressure Plates, Crates &amp; Ad caps.
            </p>
          </Link>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0c2015] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Apple className="h-6 w-6 text-[#ff7b5c]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-extrabold text-white">Fair-Play Server Economy</h2>
                <p className="text-xs text-[#aebda5]">
                  Every ad event uses HMAC challenge tokens, server cooldowns ({ctx.economyConfig.minimumSecondsBetweenRewardedAds}s), daily cap ({ctx.economyConfig.dailyRewardedAdCap}), and immutable wallet ledgers.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
              <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[#fde274]">
                <Coins className="h-3.5 w-3.5" aria-hidden="true" /> +{ctx.economyConfig.levelCompletionCoins} / level
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[#86ed5f]">
                <Star className="h-3.5 w-3.5" aria-hidden="true" /> +{ctx.economyConfig.threeStarBonusCoins} / 3★
              </span>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  )
}
