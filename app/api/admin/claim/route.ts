import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import {
  hasAdminPasscodeConfigured,
  isAdminAuthenticated,
  verifyOrSetAdminPasscode,
} from '@/lib/server/economy-service'

export async function GET() {
  const [configured, authenticated] = await Promise.all([
    hasAdminPasscodeConfigured(),
    isAdminAuthenticated(),
  ])
  return NextResponse.json({ configured, authenticated })
}

export async function POST(request: Request) {
  let body: { passcode?: unknown; action?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (body.action === 'LOGOUT') {
    const cookieStore = await cookies()
    cookieStore.delete('veloop_admin_token')
    return NextResponse.json({ authenticated: false })
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode : ''
  const configured = await hasAdminPasscodeConfigured()
  const res = await verifyOrSetAdminPasscode(passcode, !configured)
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 401 })
  }
  return NextResponse.json({ authenticated: true, configured: true })
}
