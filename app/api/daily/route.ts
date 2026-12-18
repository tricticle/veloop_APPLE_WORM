import { NextResponse } from 'next/server'
import { getEconomyConfigServer, getPlayerSnapshotServer, getServerActor } from '@/lib/server/economy-service'

export async function GET() {
  const actor = await getServerActor(true)
  const config = await getEconomyConfigServer()
  if (!actor) {
    const { getDailyChallengeDateKey, getDailyChallengeLevel } = await import('@/lib/game/levels')
    const dateKey = getDailyChallengeDateKey()
    return NextResponse.json({
      dateKey,
      level: getDailyChallengeLevel(dateKey),
      rewardCoins: config.dailyChallengeCoins,
      streakDays: 0,
      bestStreak: 0,
      completedEntry: null,
    })
  }
  const snapshot = await getPlayerSnapshotServer(actor.userId)
  return NextResponse.json({
    dateKey: snapshot.dailyChallenge.dateKey,
    level: snapshot.dailyChallenge.level,
    rewardCoins: config.dailyChallengeCoins,
    streakDays: snapshot.profile.streakDays,
    bestStreak: snapshot.profile.bestStreak,
    completedEntry: snapshot.dailyChallenge.completedEntry,
  })
}
