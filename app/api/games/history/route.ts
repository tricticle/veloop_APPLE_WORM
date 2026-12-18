import { NextResponse } from 'next/server'
import { getPlayerSnapshotServer, getServerActor } from '@/lib/server/economy-service'

export async function GET() {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const snapshot = await getPlayerSnapshotServer(actor.userId)
  return NextResponse.json({
    sessions: snapshot.sessionHistory.map((s) => ({
      id: s.id,
      levelId: s.levelId,
      status: s.status,
      moveCount: s.moveCount,
      score: s.score,
      applesCollected: s.applesCollected,
      starsEarned: s.starsEarned,
      revivesUsed: s.revivesUsed,
      hintsUsed: s.hintsUsed,
      boostersUsed: s.boostersUsed,
      coinsEarned: s.coinsEarned,
      doubleScoreApplied: s.doubleScoreApplied,
      doubleCoinsApplied: s.doubleCoinsApplied,
      createdAt: s.createdAt instanceof Date ? s.createdAt.toISOString() : String(s.createdAt),
      completedAt: s.completedAt instanceof Date ? s.completedAt.toISOString() : s.completedAt,
    })),
  })
}
