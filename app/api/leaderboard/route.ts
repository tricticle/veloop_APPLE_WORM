import { NextResponse } from 'next/server'
import { getLeaderboardServer, getServerActor } from '@/lib/server/economy-service'

export async function GET(request: Request) {
  const actor = await getServerActor(true)
  const { searchParams } = new URL(request.url)
  const rawPeriod = searchParams.get('period')
  const period =
    rawPeriod === 'weekly' || rawPeriod === 'monthly' ? rawPeriod : 'all'

  const entries = await getLeaderboardServer(period, actor?.userId)
  const personalEntry = entries.find((e) => e.isCurrentUser) ?? null

  return NextResponse.json({
    period,
    entries,
    personalRank: personalEntry?.rank ?? null,
  })
}
