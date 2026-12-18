'use client'

import { useState } from 'react'
import { Globe2, Medal, Star, Trophy } from 'lucide-react'

export type LeaderboardEntry = {
  rank?: number
  name: string
  totalScore: number
  totalStars: number
  currentLevel: number
  streakDays?: number
  isCurrentUser: boolean
}

type LeaderboardViewProps = {
  entries: LeaderboardEntry[]
  enableFilters?: boolean
}

export function LeaderboardView({ entries, enableFilters = true }: LeaderboardViewProps) {
  const [period, setPeriod] = useState<'all' | 'weekly' | 'monthly'>('all')
  const [rows, setRows] = useState<LeaderboardEntry[]>(entries)
  const [loading, setLoading] = useState(false)

  async function switchPeriod(next: 'all' | 'weekly' | 'monthly') {
    setPeriod(next)
    if (!enableFilters) return
    setLoading(true)
    try {
      const res = await fetch(`/api/leaderboard?period=${next}`)
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data?.entries)) setRows(data.entries)
      }
    } finally {
      setLoading(false)
    }
  }

  const currentUserRank = rows.findIndex((e) => e.isCurrentUser)

  return (
    <section className="view-panel leaderboard-view" aria-labelledby="leaderboard-title">
      <div className="view-heading">
        <div>
          <p className="eyebrow"><Globe2 aria-hidden="true" /> Shared by choice</p>
          <h2 id="leaderboard-title">The grove&apos;s most thoughtful trails.</h2>
          <p className="view-description">
            Only players who opt in to the public leaderboard appear here. Email addresses and account IDs are never shown.
          </p>
        </div>
        {enableFilters && (
          <div className="inline-flex rounded-xl border border-[#88c860]/25 bg-[#0e261a] p-1 text-xs font-bold">
            {(['all', 'weekly', 'monthly'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => switchPeriod(tab)}
                className={`rounded-lg px-3 py-1.5 capitalize transition ${
                  period === tab
                    ? 'bg-[#368846] text-white'
                    : 'text-[#b7c4ad] hover:text-white'
                }`}
              >
                {tab === 'all' ? 'All-Time' : tab}
              </button>
            ))}
          </div>
        )}
      </div>

      {currentUserRank >= 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f3b733]/35 bg-[#362809]/60 px-4 py-2.5 text-xs text-[#fde274]">
          <span className="font-bold">
            Your Personal Rank: #{currentUserRank + 1} · {rows[currentUserRank].totalScore.toLocaleString()} pts
          </span>
          <span className="tabular-nums">{rows[currentUserRank].totalStars} ★ earned</span>
        </div>
      )}

      {loading ? (
        <p className="py-6 text-center text-sm text-[#b9c6af]">Updating rankings…</p>
      ) : rows.length ? (
        <div className="leaderboard-table-wrap">
          <table className="leaderboard-table">
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">Player</th>
                <th scope="col">Level</th>
                <th scope="col">Stars</th>
                <th scope="col">Best score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry, index) => (
                <tr key={`${entry.name}-${index}`} className={entry.isCurrentUser ? 'leaderboard-current-player' : ''}>
                  <td>
                    <span className={`leaderboard-rank ${index < 3 ? 'leaderboard-rank-top' : ''}`}>
                      {index === 0 ? (
                        <Trophy aria-label="Top score" />
                      ) : index < 3 ? (
                        <Medal aria-label={`Rank ${index + 1}`} />
                      ) : (
                        index + 1
                      )}
                    </span>
                  </td>
                  <td>
                    <strong>{entry.name}</strong>
                    {entry.isCurrentUser && <span className="leaderboard-you">You</span>}
                  </td>
                  <td>{String(Math.min(entry.currentLevel, 50)).padStart(2, '0')}</td>
                  <td>
                    <span className="leaderboard-stars tabular-nums">
                      <Star aria-hidden="true" /> {entry.totalStars.toLocaleString()}
                    </span>
                  </td>
                  <td className="leaderboard-score tabular-nums">{entry.totalScore.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="leaderboard-empty">
          <span><Globe2 aria-hidden="true" /></span>
          <strong>No shared scores for this window yet.</strong>
          <p>Players can opt in from Settings. Your own scores stay private until you choose to share.</p>
        </div>
      )}
      <p className="leaderboard-footnote">
        <Star aria-hidden="true" /> Ranked by verified best score, then stars. Replaying a level never duplicates its first-clear coin reward.
      </p>
    </section>
  )
}
