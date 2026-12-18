import { handleSessionAdRequest } from '@/lib/server/session-ad-route'

export async function POST(_req: Request, context: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await context.params
  return handleSessionAdRequest(sessionId, 'DOUBLE_COINS')
}
