import { NextResponse } from 'next/server'
import { startGameAction } from '@/app/actions/game'

export async function POST(request: Request) {
  let body: { levelId?: unknown; previousSessionId?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const levelId = typeof body.levelId === 'number' ? body.levelId : 1
  const prevId = typeof body.previousSessionId === 'string' ? body.previousSessionId : undefined
  try {
    const result = await startGameAction(levelId, prevId)
    return NextResponse.json(result, { status: 201 })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to start level' },
      { status: 400 },
    )
  }
}
