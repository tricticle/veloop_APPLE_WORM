import { NextResponse } from 'next/server'
import { getServerActor } from '@/lib/server/economy-service'
import { adService } from '@/services/ads/adService'

export async function POST(request: Request) {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: {
    opportunityId?: unknown
    adEventId?: unknown
    challengeToken?: unknown
    completed?: unknown
    skippedEarly?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (
    typeof body.opportunityId !== 'string' ||
    typeof body.adEventId !== 'string' ||
    typeof body.challengeToken !== 'string'
  ) {
    return NextResponse.json({ error: 'Missing required verification fields' }, { status: 400 })
  }

  const res = await adService.verifyAndClaim({
    userId: actor.userId,
    opportunityId: body.opportunityId,
    adEventId: body.adEventId,
    challengeToken: body.challengeToken,
    completed: body.completed === true,
    skippedEarly: body.skippedEarly === true,
  })

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.code })
  }
  return NextResponse.json(res)
}
