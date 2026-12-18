import { NextResponse } from 'next/server'
import { getServerActor } from '@/lib/server/economy-service'
import { adService } from '@/services/ads/adService'

export async function GET(request: Request) {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const sessionId = searchParams.get('sessionId')
  const overview = await adService.getEligibility(actor.userId, sessionId)
  return NextResponse.json(overview, { headers: { 'Cache-Control': 'no-store' } })
}
