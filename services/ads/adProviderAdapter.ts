import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { RewardPlacement } from '@/lib/game/reward-types'

export type RewardedAdRequest = {
  opportunityId: string
  placement: RewardPlacement
  sessionId: string | null
  userId: string
  providerMode?: 'UNCONFIGURED' | 'VELOOP_WEB' | 'CONNECTED'
}

export type AdStartResult =
  | {
      status: 'AD_STARTED'
      provider: string
      providerSessionId: string
      challengeToken: string
      watchDurationSeconds: number
    }
  | { status: 'AD_UNAVAILABLE'; reason?: string }

export type RewardVerificationPayload = {
  opportunityId: string
  adEventId: string
  placement: RewardPlacement
  userId: string
  challengeToken?: string
  completed?: boolean
  skippedEarly?: boolean
  signature?: string
}

export type RewardVerification =
  | { verified: true; provider: string; eventId: string; placement: RewardPlacement }
  | { verified: false; reason: 'INVALID' | 'INCOMPLETE' | 'UNAVAILABLE' | 'EXPIRED' }

const MIN_WATCH_MS = 4500

const globalForSecret = globalThis as typeof globalThis & { __veloopAdSecret?: string }

function getSigningSecret(): string {
  const configured = process.env.AD_PROVIDER_SECRET || process.env.BETTER_AUTH_SECRET
  if (configured && configured.length >= 16) return configured
  globalForSecret.__veloopAdSecret ??= randomBytes(32).toString('hex')
  return globalForSecret.__veloopAdSecret
}

function signChallenge(parts: string[]): string {
  return createHmac('sha256', getSigningSecret()).update(parts.join('|')).digest('hex')
}

export function createChallengeToken(
  opportunityId: string,
  userId: string,
  placement: RewardPlacement,
  startedAtMs = Date.now(),
): string {
  const sig = signChallenge([opportunityId, userId, placement, String(startedAtMs)])
  const raw = `${opportunityId}.${userId}.${placement}.${startedAtMs}.${sig}`
  return Buffer.from(raw, 'utf8').toString('base64url')
}

export function verifyChallengeToken(
  token: string,
  expectedOpportunityId: string,
  expectedUserId: string,
  expectedPlacement: RewardPlacement,
  enforceDuration = true,
): { ok: true; startedAtMs: number } | { ok: false; reason: 'INVALID' | 'INCOMPLETE' | 'EXPIRED' } {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8')
    const [oppId, userId, placement, tsRaw, sig] = decoded.split('.')
    if (!oppId || !userId || !placement || !tsRaw || !sig) {
      return { ok: false, reason: 'INVALID' }
    }
    if (oppId !== expectedOpportunityId || userId !== expectedUserId || placement !== expectedPlacement) {
      return { ok: false, reason: 'INVALID' }
    }
    const startedAtMs = Number(tsRaw)
    if (!Number.isFinite(startedAtMs) || startedAtMs <= 0) {
      return { ok: false, reason: 'INVALID' }
    }
    const expectedSig = signChallenge([oppId, userId, placement, tsRaw])
    const sigBuf = Buffer.from(sig, 'hex')
    const expBuf = Buffer.from(expectedSig, 'hex')
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return { ok: false, reason: 'INVALID' }
    }
    const elapsed = Date.now() - startedAtMs
    if (elapsed > 15 * 60 * 1000) {
      return { ok: false, reason: 'EXPIRED' }
    }
    if (enforceDuration && elapsed < MIN_WATCH_MS) {
      return { ok: false, reason: 'INCOMPLETE' }
    }
    return { ok: true, startedAtMs }
  } catch {
    return { ok: false, reason: 'INVALID' }
  }
}

export interface AdProviderAdapter {
  readonly configured: boolean
  readonly providerName: string
  startRewardedAd(request: RewardedAdRequest): Promise<AdStartResult>
  verifyReward(payload: RewardVerificationPayload): Promise<RewardVerification>
}

export const adProviderAdapter: AdProviderAdapter = {
  get configured() {
    return process.env.AD_PROVIDER_MODE !== 'disabled'
  },
  get providerName() {
    if (process.env.AD_PROVIDER_MODE === 'disabled') return 'UNCONFIGURED'
    if (process.env.AD_PROVIDER_MODE === 'connected') return 'CONNECTED'
    return process.env.AD_PROVIDER_MODE === 'mock' || !process.env.AD_PROVIDER_MODE
      ? 'MOCK_VIDEO'
      : 'VELOOP_WEB'
  },
  async startRewardedAd(request: RewardedAdRequest): Promise<AdStartResult> {
    if (
      process.env.AD_PROVIDER_MODE === 'disabled' ||
      request.providerMode === 'UNCONFIGURED'
    ) {
      return { status: 'AD_UNAVAILABLE', reason: 'Ad provider is disabled.' }
    }
    const now = Date.now()
    const challengeToken = createChallengeToken(
      request.opportunityId,
      request.userId,
      request.placement,
      now,
    )
    const provider =
      request.providerMode === 'CONNECTED'
        ? 'CONNECTED'
        : process.env.AD_PROVIDER_MODE === 'mock' || !process.env.AD_PROVIDER_MODE
          ? 'MOCK_VIDEO'
          : 'VELOOP_WEB'
    return {
      status: 'AD_STARTED',
      provider,
      providerSessionId: `veloop-ad-${request.opportunityId.slice(0, 12)}`,
      challengeToken,
      watchDurationSeconds: 5,
    }
  },
  async verifyReward(payload: RewardVerificationPayload): Promise<RewardVerification> {
    if (process.env.AD_PROVIDER_MODE === 'disabled') {
      return { verified: false, reason: 'UNAVAILABLE' }
    }
    if (!payload.completed || payload.skippedEarly) {
      return { verified: false, reason: 'INCOMPLETE' }
    }
    if (!payload.challengeToken || !payload.adEventId || payload.adEventId.length < 6) {
      return { verified: false, reason: 'INVALID' }
    }
    const check = verifyChallengeToken(
      payload.challengeToken,
      payload.opportunityId,
      payload.userId,
      payload.placement,
      true,
    )
    if (!check.ok) {
      return { verified: false, reason: check.reason }
    }
    return {
      verified: true,
      provider: this.providerName,
      eventId: payload.adEventId,
      placement: payload.placement,
    }
  },
}
