import Link from 'next/link'
import {
  Apple,
  ArrowRight,
  Bird,
  Box,
  Bug,
  CircleDashed,
  Clock,
  Disc,
  Flame,
  Gamepad2,
  Gift,
  KeyRound,
  ShieldCheck,
  Snowflake,
  Sparkles,
  ToggleRight,
  TriangleAlert,
  Wind,
} from 'lucide-react'
import { AppShell } from '@/components/layout/app-shell'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

const APPLE_TYPES = [
  {
    name: 'Red Apple',
    detail: 'Grows worm by +1 segment and unlocks the moonlit exit portal (+50 pts).',
    Icon: Apple,
    tone: 'text-[#ff7b5c]',
  },
  {
    name: 'Golden Apple',
    detail: 'Bonus +150 pts, bonus acorns on first clear, and counts toward 3★ mastery.',
    Icon: Sparkles,
    tone: 'text-[#fde274]',
  },
  {
    name: 'Chrono Apple',
    detail: 'Grants +2 moves to the puzzle move limit and +12s on timed stages (+80 pts).',
    Icon: Clock,
    tone: 'text-sky-300',
  },
  {
    name: 'Mystery Apple',
    detail: 'Surprises you with a Safe Move Shield charge or +100 bonus points.',
    Icon: Gift,
    tone: 'text-purple-300',
  },
  {
    name: 'Mega Apple',
    detail: 'Grows the worm +2 segments at once to bridge wide burrows (+120 pts).',
    Icon: Flame,
    tone: 'text-orange-400',
  },
]

const BOARD_ELEMENTS = [
  { name: '3★ Trail vs Safe Trail', detail: 'Compare shortest 3★ par path against the safer 1★ detour after clearing.', Icon: Sparkles },
  { name: 'Wall', detail: 'Solid carved timber block — blocks movement and anchors turns.', Icon: Box },
  { name: 'Key & Gate', detail: 'Step on matching keys to unlock color-coded gates.', Icon: KeyRound },
  { name: 'Switch Lever', detail: 'Flipping a switch permanently opens its matching gate or barrier.', Icon: ToggleRight },
  { name: 'Pressure Plate & Crate', detail: 'Push wooden crates onto floor plates to hold gates open.', Icon: Disc },
  { name: 'One-Way Wind Arch', detail: 'Only lets your worm enter from the direction the wind points.', Icon: Wind },
  { name: 'Frost Tile', detail: 'Slides straight until your worm hits a solid block or safe ground.', Icon: Snowflake },
  { name: 'Fragile Plank', detail: 'Cracks on first step, then collapses into an open pit afterward.', Icon: TriangleAlert },
  { name: 'Warp A / B', detail: 'Stepping on a rune pad teleports your head to its paired stone.', Icon: CircleDashed },
  { name: 'Caged Bird', detail: 'Move onto a cage to free the songbird before entering the portal.', Icon: Bird },
  { name: 'Thorns & Beetle / Hawk', detail: 'Sharp hazards and patrolling wildlife end the run unless shielded.', Icon: Bug },
]

export default async function HelpPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <div className="space-y-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#88c860]/25 bg-[#10291b] p-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#86ed5f]">
              Adventurer&apos;s Field Guide
            </p>
            <h1 className="mt-1 text-2xl font-black text-white">Rules, Mechanics &amp; Fair-Play Economy</h1>
            <p className="mt-1 text-sm text-[#c4d2bb]">
              Controls: Arrow keys, WASD, touch swipe, tap adjacent tile, or on-screen D-Pad.
            </p>
          </div>
          <Link
            href="/game/1"
            className="inline-flex items-center gap-2 rounded-xl bg-[#4cd14f] px-4 py-2.5 text-xs font-extrabold text-[#06210d]"
          >
            <Gamepad2 className="h-4 w-4" aria-hidden="true" /> Jump Into Game
          </Link>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
          <h2 className="text-base font-extrabold text-white">Five Apple Varieties</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {APPLE_TYPES.map(({ name, detail, Icon, tone }) => (
              <article key={name} className="rounded-xl border border-white/10 bg-black/25 p-4">
                <div className="flex items-center gap-2">
                  <Icon className={`h-5 w-5 ${tone}`} aria-hidden="true" />
                  <h3 className="text-sm font-extrabold text-white">{name}</h3>
                </div>
                <p className="mt-1.5 text-xs text-[#b9c7b0]">{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
          <h2 className="text-base font-extrabold text-white">Trail Obstacles &amp; Routes</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {BOARD_ELEMENTS.map(({ name, detail, Icon }) => (
              <article key={name} className="rounded-xl border border-white/10 bg-black/25 p-4">
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-[#86ed5f]" aria-hidden="true" />
                  <h3 className="text-sm font-extrabold text-white">{name}</h3>
                </div>
                <p className="mt-1.5 text-xs text-[#b9c7b0]">{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#f3b733]/30 bg-[#1a1a0b] p-5">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-[#fde274]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" /> Rewarded Economy Safety Rules
          </h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-[#d6cba8]">
            <li>All rewarded ads are 100% opt-in and never interrupt puzzle solving unexpectedly.</li>
            <li>Server limits active: max {ctx.economyConfig.dailyRewardedAdCap}/day, {ctx.economyConfig.hourlyRewardedAdCap}/hour, {ctx.economyConfig.sessionRewardedAdCap}/session, {ctx.economyConfig.minimumSecondsBetweenRewardedAds}s cooldown.</li>
            <li>First-clear acorns (+{ctx.economyConfig.levelCompletionCoins}) are granted once per level; replays improve star/score records only.</li>
            <li>Every reward claim requires server HMAC verification and a unique single-use adEventId.</li>
          </ul>
          <div className="mt-4">
            <Link
              href="/rewards"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#fde274] hover:underline"
            >
              View Live Reward Eligibility <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </AppShell>
  )
}
