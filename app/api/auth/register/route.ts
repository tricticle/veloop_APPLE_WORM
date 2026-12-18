import { randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { isDatabaseConfigured } from '@/lib/db'
import { ensurePreviewProfile, getPreviewStore } from '@/lib/db/preview-store'
import { hashSecret, setPreviewAuthCookie } from '@/lib/server/economy-service'

export async function POST(request: Request) {
  let body: { name?: unknown; email?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!name || !email.includes('@') || password.length < 8) {
    return NextResponse.json(
      { error: 'Please provide a valid name, email, and 8+ character password.' },
      { status: 400 },
    )
  }

  if (!isDatabaseConfigured) {
    const store = getPreviewStore()
    for (const u of store.users.values()) {
      if (u.email === email) {
        return NextResponse.json({ error: 'Account already exists with that email.' }, { status: 409 })
      }
    }
    const id = randomUUID()
    store.users.set(id, {
      id,
      name,
      email,
      passwordHash: hashSecret(password),
      createdAt: new Date(),
    })
    ensurePreviewProfile(id, name, email)
    await setPreviewAuthCookie({ userId: id, name, email })
    return NextResponse.json({ user: { id, name, email } }, { status: 201 })
  }

  try {
    const authRes = await auth.api.signUpEmail({
      headers: await headers(),
      body: { name, email, password },
      asResponse: true,
    })
    const payload = await authRes.json().catch(() => ({}))
    const response = NextResponse.json(
      authRes.ok ? { user: payload.user } : { error: payload.message ?? 'Unable to register account.' },
      { status: authRes.ok ? 201 : authRes.status || 400 },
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
      { error: err instanceof Error ? err.message : 'Unable to register account.' },
      { status: 400 },
    )
  }
}
