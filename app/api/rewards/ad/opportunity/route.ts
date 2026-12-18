import { NextResponse } from 'next/server'
import { getServerActor } from '@/lib/server/economy-service'
import { adService } from '@/services/ads/adService'

export async function POST(request: Request) {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { placement?: unknown; sessionId?: unknown; levelId?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  if (!adService.isValidPlacement(body.placement)) {
    return NextResponse.json({ error: 'Invalid reward placement' }, { status: 400 })
  }

  const sessionId = typeof body.sessionId === 'string' && body.sessionId.length <= 64 ? body.sessionId : null
  const levelId = typeof body.levelId === 'number' && Number.isInteger(body.levelId) ? body.levelId : null

  const res = await adService.requestPlacement({
    userId: actor.userId,
    placement: body.placement,
    sessionId,
    levelId,
  })

  if (res.status === 'COOLDOWN' || res.status === 'LIMIT_REACHED') {
    return NextResponse.json(res, { status: 429 })
  }
  if (res.status === 'AD_UNAVAILABLE' || res.status === 'DISABLED') {
    return NextResponse.json(res, { status: 503 })
  }
  if (res.status === 'NOT_FOUND') {
    return NextResponse.json(res, { status: 404 })
  }
  return NextResponse.json(res)
}
