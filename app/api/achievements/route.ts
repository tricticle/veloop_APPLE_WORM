import { and, eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db, isDatabaseConfigured } from '@/lib/db'
import { getPreviewStore } from '@/lib/db/preview-store'
import { userAchievements } from '@/lib/db/schema'
import {
  ACHIEVEMENT_CATALOG,
  creditCoinsServer,
  getServerActor,
  logEconomyEvent,
  syncAchievementsServer,
} from '@/lib/server/economy-service'

export async function GET() {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const achievements = await syncAchievementsServer(actor.userId)
  return NextResponse.json({ achievements })
}

export async function POST(request: Request) {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { achievementKey?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const key = typeof body.achievementKey === 'string' ? body.achievementKey : ''
  const def = ACHIEVEMENT_CATALOG.find((a) => a.key === key)
  if (!def) return NextResponse.json({ error: 'Achievement not found' }, { status: 404 })

  const list = await syncAchievementsServer(actor.userId)
  const item = list.find((a) => a.key === key)
  if (!item || !item.unlocked) {
    return NextResponse.json({ error: 'Achievement is not unlocked yet.' }, { status: 400 })
  }
  if (item.claimed) {
    return NextResponse.json({ error: 'Achievement reward already claimed.' }, { status: 409 })
  }

  if (!isDatabaseConfigured) {
    const entry = getPreviewStore().userAchievements.get(`${actor.userId}:${key}`)
    if (entry) entry.claimedAt = new Date()
  } else {
    await db
      .update(userAchievements)
      .set({ claimedAt: new Date() })
      .where(and(eq(userAchievements.userId, actor.userId), eq(userAchievements.achievementKey, key)))
  }

  const credit = await creditCoinsServer({
    userId: actor.userId,
    amount: def.rewardCoins,
    type: 'BONUS',
    source: `ACHIEVEMENT_${def.key.toUpperCase()}`,
  })

  await logEconomyEvent({
    userId: actor.userId,
    eventName: 'achievement_claimed',
    metadata: { achievementKey: key, rewardCoins: def.rewardCoins },
  })

  return NextResponse.json({
    ok: true,
    rewardCoins: def.rewardCoins,
    balance: credit.balanceAfter,
    achievements: await syncAchievementsServer(actor.userId),
  })
}
