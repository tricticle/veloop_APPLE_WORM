import Link from 'next/link'
import { Flame, Gamepad2, History, Palette, Star, UserRound } from 'lucide-react'
import { AppShell } from '@/components/layout/app-shell'
import { loadPageContext } from '@/lib/server/page-context'

export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile
  const history = ctx.snapshot?.sessionHistory ?? []

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <div className="space-y-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#88c860]/25 bg-[#10291b] p-6">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-2xl border border-[#86ed5f]/40 bg-[#1a4326] text-[#a6fa68]">
              <UserRound className="h-7 w-7" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-black text-white">{ctx.actor?.name ?? 'Explorer'}</h1>
              <p className="text-xs text-[#b8c7af]">
                {ctx.actor?.email} {ctx.actor?.isGuestPreview ? '· Preview Profile' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-[#fde274]">
              <Palette className="h-4 w-4" aria-hidden="true" /> Skin: {profile?.equippedSkin ?? 'emerald'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-orange-300">
              <Flame className="h-4 w-4" aria-hidden="true" /> Streak: {profile?.streakDays ?? 0}d (Best {profile?.bestStreak ?? 0}d)
            </span>
            <Link
              href={`/game/${Math.min(50, profile?.currentLevel ?? 1)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4cd14f] px-4 py-2 font-extrabold text-[#06210d]"
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" /> Resume Play
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0d2217] p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
              <History className="h-4 w-4 text-[#86ed5f]" aria-hidden="true" /> Game History Table
            </h2>
            <span className="text-xs text-[#9cb094]">Last {history.length} sessions</span>
          </div>

          {history.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-white/10 text-[#9db195]">
                    <th className="py-2 pr-3">Level</th>
                    <th className="py-2 pr-3">Score</th>
                    <th className="py-2 pr-3">Moves</th>
                    <th className="py-2 pr-3">Stars</th>
                    <th className="py-2 pr-3">Apples</th>
                    <th className="py-2 pr-3">Revives</th>
                    <th className="py-2 pr-3">Boosters</th>
                    <th className="py-2 pr-3">Coins Earned</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {history.map((s) => (
                    <tr key={s.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3 font-bold text-white">
                        {s.levelId >= 1000 ? 'Daily' : `#${String(s.levelId).padStart(2, '0')}`}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#a6fa68]">
                        {s.score.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-[#d5e0cb]">{s.moveCount}</td>
                      <td className="py-2.5 pr-3 text-[#fde274]">
                        {s.starsEarned ? (
                          <span className="inline-flex items-center gap-0.5">
                            {s.starsEarned}
                            <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-[#d5e0cb]">{s.applesCollected}</td>
                      <td className="py-2.5 pr-3 text-[#d5e0cb]">{s.revivesUsed}</td>
                      <td className="py-2.5 pr-3 text-[#d5e0cb]">{s.boostersUsed}</td>
                      <td className="py-2.5 pr-3 font-bold text-[#f3b733]">
                        {s.coinsEarned > 0 ? `+${s.coinsEarned}` : '0'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            s.status === 'COMPLETED'
                              ? 'bg-emerald-900/70 text-emerald-200'
                              : s.status === 'FAILED'
                                ? 'bg-rose-900/70 text-rose-200'
                                : 'bg-white/10 text-[#cbd5c2]'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-[#98ab90]">
                        {(s.createdAt instanceof Date
                          ? s.createdAt.toISOString()
                          : String(s.createdAt)
                        ).slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#9db195]">
              No sessions recorded yet. Play any level to see your complete history here.
            </p>
          )}
        </section>
      </div>
    </AppShell>
  )
}
