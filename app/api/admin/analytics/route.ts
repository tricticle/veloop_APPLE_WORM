import { desc } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db, ensureExtendedSchema, isDatabaseConfigured } from '@/lib/db'
import { getPreviewStore } from '@/lib/db/preview-store'
import {
  adOpportunities,
  economyAnalyticsEvents,
  gameProfiles,
  gameSessions,
  rewardTransactions,
  walletTransactions,
} from '@/lib/db/schema'
import { isAdminAuthenticated } from '@/lib/server/economy-service'

export async function GET() {
  const ok = await isAdminAuthenticated()
  if (!ok) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })

  const now = new Date()
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const oppsToday = Array.from(store.adOpportunities.values()).filter((o) => o.createdAt >= dayAgo)
    const completedToday = oppsToday.filter((o) => o.status === 'GRANTED')
    const completionRate = oppsToday.length ? Math.round((completedToday.length / oppsToday.length) * 100) : 0

    const revivesCount = store.rewardTransactions.filter((r) => r.rewardType === 'REVIVE').length
    const doubleScoreCount = store.rewardTransactions.filter((r) => r.rewardType === 'DOUBLE_SCORE').length
    const doubleCoinsCount = store.rewardTransactions.filter((r) => r.rewardType === 'DOUBLE_COINS').length
    const coinsGranted = store.walletTransactions
      .filter((w) => w.amount > 0)
      .reduce((acc, w) => acc + w.amount, 0)
    const coinsSpent = store.walletTransactions
      .filter((w) => w.amount < 0)
      .reduce((acc, w) => acc + Math.abs(w.amount), 0)

    const userCount = Math.max(1, store.profiles.size)
    const completedTotal = store.rewardTransactions.filter((r) => r.adProvider).length

    return NextResponse.json({
      kpis: {
        opportunitiesToday: oppsToday.length,
        completedAdsToday: completedToday.length,
        adCompletionRate: completionRate,
        reviveConversionRate: oppsToday.length ? Math.round((revivesCount / oppsToday.length) * 100) : 0,
        doubleScoreConversionRate: oppsToday.length ? Math.round((doubleScoreCount / oppsToday.length) * 100) : 0,
        doubleCoinsUses: doubleCoinsCount,
        coinsGranted,
        coinsSpent,
        avgAdsPerUser: Number((completedTotal / userCount).toFixed(2)),
        avgRewardPerUser: Number((coinsGranted / userCount).toFixed(1)),
        totalUsers: store.profiles.size,
        totalSessions: store.sessions.size,
      },
      events: store.analyticsEvents.slice(0, 60).map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
      })),
    })
  }

  await ensureExtendedSchema()
  const [opps, rewards, wallets, profiles, sessions, events] = await Promise.all([
    db.select().from(adOpportunities).orderBy(desc(adOpportunities.createdAt)).limit(500),
    db.select().from(rewardTransactions).orderBy(desc(rewardTransactions.createdAt)).limit(500),
    db.select().from(walletTransactions).orderBy(desc(walletTransactions.createdAt)).limit(500),
    db.select({ userId: gameProfiles.userId }).from(gameProfiles),
    db.select({ id: gameSessions.id }).from(gameSessions),
    db.select().from(economyAnalyticsEvents).orderBy(desc(economyAnalyticsEvents.createdAt)).limit(60),
  ])

  const oppsToday = opps.filter((o) => o.createdAt >= dayAgo)
  const completedToday = oppsToday.filter((o) => o.status === 'GRANTED')
  const completionRate = oppsToday.length ? Math.round((completedToday.length / oppsToday.length) * 100) : 0
  const revivesCount = rewards.filter((r) => r.rewardType === 'REVIVE').length
  const doubleScoreCount = rewards.filter((r) => r.rewardType === 'DOUBLE_SCORE').length
  const doubleCoinsCount = rewards.filter((r) => r.rewardType === 'DOUBLE_COINS').length
  const coinsGranted = wallets.filter((w) => w.amount > 0).reduce((s, w) => s + w.amount, 0)
  const coinsSpent = wallets.filter((w) => w.amount < 0).reduce((s, w) => s + Math.abs(w.amount), 0)
  const userCount = Math.max(1, profiles.length)
  const completedTotal = rewards.filter((r) => r.adProvider).length

  return NextResponse.json({
    kpis: {
      opportunitiesToday: oppsToday.length,
      completedAdsToday: completedToday.length,
      adCompletionRate: completionRate,
      reviveConversionRate: oppsToday.length ? Math.round((revivesCount / oppsToday.length) * 100) : 0,
      doubleScoreConversionRate: oppsToday.length ? Math.round((doubleScoreCount / oppsToday.length) * 100) : 0,
      doubleCoinsUses: doubleCoinsCount,
      coinsGranted,
      coinsSpent,
      avgAdsPerUser: Number((completedTotal / userCount).toFixed(2)),
      avgRewardPerUser: Number((coinsGranted / userCount).toFixed(1)),
      totalUsers: profiles.length,
      totalSessions: sessions.length,
    },
    events: events.map((e) => ({
      ...e,
      createdAt: e.createdAt.toISOString(),
    })),
  })
}
