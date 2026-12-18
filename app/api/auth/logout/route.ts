import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { isDatabaseConfigured } from '@/lib/db'
import { clearPreviewAuthCookie } from '@/lib/server/economy-service'

export async function POST() {
  if (!isDatabaseConfigured) {
    await clearPreviewAuthCookie()
    return NextResponse.json({ ok: true })
  }
  const response = NextResponse.json({ ok: true })
  try {
    const authRes = await auth.api.signOut({ headers: await headers(), asResponse: true })
    const cookiesToSet =
      typeof authRes.headers.getSetCookie === 'function'
        ? authRes.headers.getSetCookie()
        : authRes.headers.get('set-cookie')
          ? [authRes.headers.get('set-cookie') as string]
          : []
    for (const cookie of cookiesToSet) {
      response.headers.append('set-cookie', cookie)
    }
  } catch {
    // Ignore if already signed out
  }
  await clearPreviewAuthCookie()
  return response
}
