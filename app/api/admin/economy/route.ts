import { NextResponse } from 'next/server'
import {
  getEconomyConfigServer,
  isAdminAuthenticated,
  logEconomyEvent,
  saveEconomyConfigServer,
} from '@/lib/server/economy-service'

export async function GET() {
  const ok = await isAdminAuthenticated()
  if (!ok) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })
  const config = await getEconomyConfigServer()
  return NextResponse.json({ config })
}

export async function PUT(request: Request) {
  const ok = await isAdminAuthenticated()
  if (!ok) return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const next = await saveEconomyConfigServer(body)
  await logEconomyEvent({
    eventName: 'admin_economy_updated',
    metadata: { updatedFields: Object.keys(body) },
  })
  return NextResponse.json({ config: next })
}
