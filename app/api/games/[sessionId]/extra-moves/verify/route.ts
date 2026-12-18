import { handleSessionAdVerify } from '@/lib/server/session-ad-route'

export async function POST(request: Request) {
  return handleSessionAdVerify(request)
}
