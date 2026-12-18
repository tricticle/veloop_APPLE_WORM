import { desc } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db, ensureExtendedSchema, isDatabaseConfigured } from '@/lib/db'
import { getPreviewStore } from '@/lib/db/preview-store'
import { rewardTransactions, walletTransactions } from '@/lib/db/schema'
import { isAdminAuthenticated } from '@/lib/server/economy-service'

export async function GET() {
  const ok = await isAdminAuthenticated()
  if (!ok) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    return NextResponse.json({
      rewardTransactions: store.rewardTransactions.slice(0, 60).map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
      walletTransactions: store.walletTransactions.slice(0, 60).map((w) => ({
        ...w,
        createdAt: w.createdAt.toISOString(),
      })),
    })
  }

  await ensureExtendedSchema()
  const [rewards, wallets] = await Promise.all([
    db.select().from(rewardTransactions).orderBy(desc(rewardTransactions.createdAt)).limit(60),
    db.select().from(walletTransactions).orderBy(desc(walletTransactions.createdAt)).limit(60),
  ])

  return NextResponse.json({
    rewardTransactions: rewards.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    walletTransactions: wallets.map((w) => ({ ...w, createdAt: w.createdAt.toISOString() })),
  })
}
