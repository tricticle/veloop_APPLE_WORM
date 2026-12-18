import { NextResponse } from 'next/server'
import { getPlayerSnapshotServer, getServerActor } from '@/lib/server/economy-service'

export async function GET() {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const snapshot = await getPlayerSnapshotServer(actor.userId)
  return NextResponse.json({
    balance: snapshot.profile.coins,
    profile: snapshot.profile,
  })
}
