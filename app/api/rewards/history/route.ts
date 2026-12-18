import { NextResponse } from 'next/server'
import { getPlayerSnapshotServer, getServerActor } from '@/lib/server/economy-service'

export async function GET() {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const snapshot = await getPlayerSnapshotServer(actor.userId)

  const rewardIds = new Set(
    snapshot.rewardTransactions.map((r) => r.sessionId).filter((s): s is string => Boolean(s)),
  )
  const combined = [
    ...snapshot.rewardTransactions.map((r) => ({
      id: r.id,
      type: r.rewardType,
      amount: r.amount,
      source: r.source,
      status: r.status,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    })),
    ...snapshot.walletTransactions
      .filter((w) => !w.referenceId || !rewardIds.has(w.referenceId))
      .map((w) => ({
        id: w.id,
        type: w.type,
        amount: w.amount,
        source: w.source,
        createdAt: w.createdAt instanceof Date ? w.createdAt.toISOString() : String(w.createdAt),
      })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 30)

  return NextResponse.json({
    history: combined,
    walletTransactions: snapshot.walletTransactions,
    rewardTransactions: snapshot.rewardTransactions,
  })
}
