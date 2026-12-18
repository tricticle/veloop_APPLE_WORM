import type { RewardPlacement } from '@/lib/game/reward-types'
import {
  getEligibilityOverview,
  requestRewardedAdOpportunity,
  verifyAndClaimRewardedAd,
} from './rewardedAdService'

export const adService = {
  getEligibility: getEligibilityOverview,
  requestPlacement: requestRewardedAdOpportunity,
  verifyAndClaim: verifyAndClaimRewardedAd,
  async requestAndVerifyHint(userId: string, sessionId: string | null) {
    return requestRewardedAdOpportunity({
      userId,
      placement: 'HINT',
      sessionId,
    })
  },
  isValidPlacement(value: unknown): value is RewardPlacement {
    return (
      typeof value === 'string' &&
      ['REVIVE', 'DOUBLE_SCORE', 'DOUBLE_COINS', 'EXTRA_MOVES', 'HINT', 'BOOSTER', 'DAILY_REWARD'].includes(
        value,
      )
    )
  },
}
