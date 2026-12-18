'use client'

import { useState } from 'react'
import { Apple, Bird, Coins, Crown, Footprints, Gem, Leaf, ShieldCheck, Sparkles, Star, Trophy } from 'lucide-react'

export type ServerAchievementItem = {
  key: string
  title: string
  description: string
  category: string
  rewardCoins: number
  targetValue: number
  progress: number
  unlocked: boolean
  claimed: boolean
}

type AchievementsViewProps = {
  applesCollected: number
  completedLevels: number
  totalStars: number
  coins: number
  threeStarLevels: number
  perfectChapters: number
  noUndoClears: number
  birdsRescued: number
  signedIn: boolean
  serverAchievements?: ServerAchievementItem[]
  onCoinsUpdated?: (newBalance: number) => void
}

const milestones = [
  { title: 'First Fruit', detail: 'Collect your first apple.', Icon: Apple, target: 1, metric: 'apples' as const },
  { title: 'Orchard Guest', detail: 'Collect 50 apples across your runs.', Icon: Apple, target: 50, metric: 'apples' as const },
  { title: 'Trailblazer', detail: 'Finish your first puzzle.', Icon: Footprints, target: 1, metric: 'levels' as const },
  { title: 'First 3★', detail: 'Master the 3-star optimal route on any trail.', Icon: Sparkles, target: 1, metric: 'threeStarLevels' as const },
  { title: 'No-Undo Clear', detail: 'Finish a trail without using Undo.', Icon: ShieldCheck, target: 1, metric: 'noUndoClears' as const },
  { title: 'Bird Saver', detail: 'Rescue 5 trapped bird friends across the grove.', Icon: Bird, target: 5, metric: 'birdsRescued' as const },
  { title: 'Perfect Chapter', detail: 'Earn all 30 stars in any 10-level world.', Icon: Crown, target: 1, metric: 'perfectChapters' as const },
  { title: 'Worm Beginner', detail: 'Finish 5 different levels.', Icon: Leaf, target: 5, metric: 'levels' as const },
  { title: 'Portal Finder', detail: 'Finish 10 different levels.', Icon: Trophy, target: 10, metric: 'levels' as const },
  { title: 'Master Solver', detail: 'Finish 25 different levels.', Icon: Gem, target: 25, metric: 'levels' as const },
  { title: 'Worm Legend', detail: 'Finish every level in the grove.', Icon: Trophy, target: 50, metric: 'levels' as const },
  { title: 'Bright Path', detail: 'Collect 10 stars across the grove.', Icon: Star, target: 10, metric: 'stars' as const },
  { title: 'Star Collector', detail: 'Earn 100 stars.', Icon: Star, target: 100, metric: 'stars' as const },
  { title: 'Acorn Saver', detail: 'Grow your wallet to 500 acorns.', Icon: Gem, target: 500, metric: 'coins' as const },
]

export function AchievementsView({
  applesCollected,
  completedLevels,
  totalStars,
  coins,
  threeStarLevels,
  perfectChapters,
  noUndoClears,
  birdsRescued,
  signedIn,
  serverAchievements,
  onCoinsUpdated,
}: AchievementsViewProps) {
  const [serverItems, setServerItems] = useState<ServerAchievementItem[] | undefined>(serverAchievements)
  const [claimingKey, setClaimingKey] = useState<string | null>(null)
  const [notice, setNotice] = useState('')

  const values = {
    apples: applesCollected,
    levels: completedLevels,
    stars: totalStars,
    coins,
    threeStarLevels,
    perfectChapters,
    noUndoClears,
    birdsRescued,
  }

  async function claimAchievement(key: string) {
    setClaimingKey(key)
    setNotice('')
    try {
      const res = await fetch('/api/achievements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ achievementKey: key }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setNotice(data?.error ?? 'Could not claim achievement reward.')
        return
      }
      if (Array.isArray(data?.achievements)) setServerItems(data.achievements)
      if (typeof data?.balance === 'number') onCoinsUpdated?.(data.balance)
      setNotice(`Claimed +${data.rewardCoins} acorns!`)
    } finally {
      setClaimingKey(null)
    }
  }

  return (
    <section className="view-panel" aria-labelledby="achievements-title">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Little milestones</p>
          <h2 id="achievements-title">Every good trail leaves a mark.</h2>
          <p className="view-description">
            Achievements update from verified server progress
            {signedIn ? ' and award bonus acorns.' : ' in your active profile.'}
          </p>
        </div>
      </div>

      {notice && (
        <p role="status" className="mb-4 rounded-xl border border-[#86ed5f]/40 bg-[#183b24] px-4 py-2 text-xs font-bold text-[#c7ffaa]">
          {notice}
        </p>
      )}

      {serverItems && serverItems.length > 0 && (
        <div className="mb-6">
          <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-[#f3b733]">
            Economy &amp; Skill Bounties (Claimable Acorns)
          </h3>
          <div className="achievement-grid">
            {serverItems.map((item) => {
              const percent = Math.min(100, Math.round((item.progress / Math.max(1, item.targetValue)) * 100))
              return (
                <article
                  key={item.key}
                  className={`achievement-card ${item.unlocked ? 'achievement-unlocked' : ''}`}
                >
                  <div className="achievement-icon">
                    <Trophy aria-hidden="true" />
                  </div>
                  <div className="achievement-copy">
                    <div className="achievement-title-row">
                      <h3>{item.title}</h3>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Coins className="h-3 w-3 text-[#f3b733]" aria-hidden="true" />+{item.rewardCoins}
                      </span>
                    </div>
                    <p>{item.description}</p>
                    <div className="achievement-progress" aria-label={`${percent}% complete`}>
                      <span style={{ width: `${percent}%` }} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="text-[#a9b9a0] tabular-nums">
                        {item.progress}/{item.targetValue}
                      </span>
                      {item.claimed ? (
                        <span className="font-bold text-[#86ed5f]">Claimed</span>
                      ) : item.unlocked ? (
                        <button
                          type="button"
                          disabled={claimingKey === item.key}
                          onClick={() => claimAchievement(item.key)}
                          className="rounded-lg bg-[#f3b733] px-2.5 py-1 font-extrabold text-[#2a1d04] hover:bg-[#ffcf56] disabled:opacity-50"
                        >
                          {claimingKey === item.key ? 'Claiming…' : `Claim +${item.rewardCoins}`}
                        </button>
                      ) : (
                        <span className="text-[#8e9e86]">In progress</span>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      )}

      <div className="achievement-grid">
        {milestones.map(({ title, detail, Icon, target, metric }) => {
          const value = values[metric]
          const unlocked = value >= target
          const percent = Math.min(100, Math.round((value / target) * 100))
          return (
            <article key={title} className={`achievement-card ${unlocked ? 'achievement-unlocked' : ''}`}>
              <div className="achievement-icon">
                <Icon aria-hidden="true" />
              </div>
              <div className="achievement-copy">
                <div className="achievement-title-row">
                  <h3>{title}</h3>
                  <span className="tabular-nums">{unlocked ? 'Earned' : `${value}/${target}`}</span>
                </div>
                <p>{detail}</p>
                <div className="achievement-progress" aria-label={`${percent}% complete`}>
                  <span style={{ width: `${percent}%` }} />
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
