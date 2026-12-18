import { NextResponse } from 'next/server'
import { activateSessionBoosterAction } from '@/app/actions/game'
import type { BoosterType } from '@/lib/game/types'

export async function POST(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await context.params
  let body: { booster?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (
    body.booster !== 'SAFE_MOVE' &&
    body.booster !== 'EXTRA_MOVE' &&
    body.booster !== 'REMOVE_OBSTACLE'
  ) {
    return NextResponse.json({ error: 'Invalid booster type' }, { status: 400 })
  }

  try {
    const res = await activateSessionBoosterAction(sessionId, body.booster as BoosterType)
    if (!res.applied) {
      return NextResponse.json({ error: res.error }, { status: 400 })
    }
    return NextResponse.json(res)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to apply booster' },
      { status: 400 },
    )
  }
}
