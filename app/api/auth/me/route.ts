import { NextResponse } from 'next/server'
import { getPlayerSnapshotServer, getServerActor } from '@/lib/server/economy-service'

export async function GET() {
  const actor = await getServerActor(false)
  if (!actor) return NextResponse.json({ authenticated: false, user: null, profile: null })
  const snapshot = await getPlayerSnapshotServer(actor.userId)
  return NextResponse.json({
    authenticated: true,
    user: { id: actor.userId, name: actor.name, email: actor.email, isGuestPreview: actor.isGuestPreview },
    profile: snapshot.profile,
  })
}
