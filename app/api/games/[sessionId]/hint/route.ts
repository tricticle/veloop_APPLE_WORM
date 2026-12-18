import { NextResponse } from 'next/server'
import { buyHintWithCoinsAction } from '@/app/actions/game'
import { handleSessionAdRequest } from '@/lib/server/session-ad-route'

export async function POST(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await context.params
  let body: { method?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    body = {}
  }

  if (body.method === 'COINS') {
    const res = await buyHintWithCoinsAction(sessionId)
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 })
    return NextResponse.json({ status: 'GRANTED', balance: res.balance })
  }

  return handleSessionAdRequest(sessionId, 'HINT')
}
