import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { isDatabaseConfigured } from '@/lib/db'
import { ensurePreviewProfile, getPreviewStore } from '@/lib/db/preview-store'
import { setPreviewAuthCookie, verifyHashedSecret } from '@/lib/server/economy-service'

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 })
  }

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    const match = Array.from(store.users.values()).find((u) => u.email === email)
    if (!match || !match.passwordHash || !verifyHashedSecret(password, match.passwordHash)) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
    }
    ensurePreviewProfile(match.id, match.name, match.email)
    await setPreviewAuthCookie({ userId: match.id, name: match.name, email: match.email })
    return NextResponse.json({ user: { id: match.id, name: match.name, email: match.email } })
  }

  try {
    const authRes = await auth.api.signInEmail({
      headers: await headers(),
      body: { email, password },
      asResponse: true,
    })
    const payload = await authRes.json().catch(() => ({}))
    const response = NextResponse.json(
      authRes.ok ? { user: payload.user } : { error: payload.message ?? 'Invalid email or password.' },
      { status: authRes.ok ? 200 : authRes.status || 401 },
    )
    const cookiesToSet =
      typeof authRes.headers.getSetCookie === 'function'
        ? authRes.headers.getSetCookie()
        : authRes.headers.get('set-cookie')
          ? [authRes.headers.get('set-cookie') as string]
          : []
    for (const cookie of cookiesToSet) {
      response.headers.append('set-cookie', cookie)
    }
    return response
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid email or password.' },
      { status: 401 },
    )
  }
}
