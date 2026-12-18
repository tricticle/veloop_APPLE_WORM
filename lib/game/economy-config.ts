export type EconomyConfig = {
  levelCompletionCoins: number
  threeStarBonusCoins: number
  goldenAppleCoins: number
  dailyChallengeCoins: number
  doubleCoinsMultiplier: number
  doubleScoreMultiplier: number
  extraMoves: number
  hintEnabled: boolean
  reviveEnabled: boolean
  doubleScoreEnabled: boolean
  doubleCoinsEnabled: boolean
  extraMovesEnabled: boolean
  boosterEnabled: boolean
  firstUndoFree: boolean
  dailyRewardedAdCap: number
  hourlyRewardedAdCap: number
  sessionRewardedAdCap: number
  maxRevivesPerLevel: number
  maxDoubleScorePerLevel: number
  maxDoubleCoinsPerLevel: number
  maxExtraMovesPerLevel: number
  minimumSecondsBetweenRewardedAds: number
  interstitialCooldownSeconds: number
  hintCoinCost: number
  extraUndoCoinCost: number
  boosterCoinCost: number
  adProvider: 'UNCONFIGURED' | 'VELOOP_WEB' | 'CONNECTED'
}

export function readEconomyConfig(value: unknown): EconomyConfig {
  if (!value || typeof value !== 'object') return DEFAULT_ECONOMY_CONFIG
  const config = value as Partial<EconomyConfig>
  const validLimit = (candidate: unknown, fallback: number) =>
    Number.isInteger(candidate) && Number(candidate) >= 0 ? Number(candidate) : fallback

  const providerValue: EconomyConfig['adProvider'] =
    config.adProvider === 'CONNECTED'
      ? 'CONNECTED'
      : config.adProvider === 'UNCONFIGURED'
        ? 'UNCONFIGURED'
        : 'VELOOP_WEB'

  return {
    ...DEFAULT_ECONOMY_CONFIG,
    levelCompletionCoins: validLimit(config.levelCompletionCoins, DEFAULT_ECONOMY_CONFIG.levelCompletionCoins),
    threeStarBonusCoins: validLimit(config.threeStarBonusCoins, DEFAULT_ECONOMY_CONFIG.threeStarBonusCoins),
    goldenAppleCoins: validLimit(config.goldenAppleCoins, DEFAULT_ECONOMY_CONFIG.goldenAppleCoins),
    dailyChallengeCoins: validLimit(config.dailyChallengeCoins, DEFAULT_ECONOMY_CONFIG.dailyChallengeCoins),
    doubleCoinsMultiplier: Math.max(1, validLimit(config.doubleCoinsMultiplier, DEFAULT_ECONOMY_CONFIG.doubleCoinsMultiplier)),
    doubleScoreMultiplier: Math.max(1, validLimit(config.doubleScoreMultiplier, DEFAULT_ECONOMY_CONFIG.doubleScoreMultiplier)),
    extraMoves: Math.max(1, validLimit(config.extraMoves, DEFAULT_ECONOMY_CONFIG.extraMoves)),
    hintEnabled: config.hintEnabled !== false,
    reviveEnabled: config.reviveEnabled !== false,
    doubleScoreEnabled: config.doubleScoreEnabled !== false,
    doubleCoinsEnabled: config.doubleCoinsEnabled !== false,
    extraMovesEnabled: config.extraMovesEnabled !== false,
    boosterEnabled: config.boosterEnabled !== false,
    firstUndoFree: config.firstUndoFree !== false,
    dailyRewardedAdCap: validLimit(config.dailyRewardedAdCap, DEFAULT_ECONOMY_CONFIG.dailyRewardedAdCap),
    hourlyRewardedAdCap: validLimit(config.hourlyRewardedAdCap, DEFAULT_ECONOMY_CONFIG.hourlyRewardedAdCap),
    sessionRewardedAdCap: validLimit(config.sessionRewardedAdCap, DEFAULT_ECONOMY_CONFIG.sessionRewardedAdCap),
    maxRevivesPerLevel: validLimit(config.maxRevivesPerLevel, DEFAULT_ECONOMY_CONFIG.maxRevivesPerLevel),
    maxDoubleScorePerLevel: validLimit(config.maxDoubleScorePerLevel, DEFAULT_ECONOMY_CONFIG.maxDoubleScorePerLevel),
    maxDoubleCoinsPerLevel: validLimit(config.maxDoubleCoinsPerLevel, DEFAULT_ECONOMY_CONFIG.maxDoubleCoinsPerLevel),
    maxExtraMovesPerLevel: validLimit(config.maxExtraMovesPerLevel, DEFAULT_ECONOMY_CONFIG.maxExtraMovesPerLevel),
    minimumSecondsBetweenRewardedAds: validLimit(
      config.minimumSecondsBetweenRewardedAds,
      DEFAULT_ECONOMY_CONFIG.minimumSecondsBetweenRewardedAds,
    ),
    interstitialCooldownSeconds: validLimit(
      config.interstitialCooldownSeconds,
      DEFAULT_ECONOMY_CONFIG.interstitialCooldownSeconds,
    ),
    hintCoinCost: validLimit(config.hintCoinCost, DEFAULT_ECONOMY_CONFIG.hintCoinCost),
    extraUndoCoinCost: validLimit(config.extraUndoCoinCost, DEFAULT_ECONOMY_CONFIG.extraUndoCoinCost),
    boosterCoinCost: validLimit(config.boosterCoinCost, DEFAULT_ECONOMY_CONFIG.boosterCoinCost),
    adProvider: providerValue,
  }
}

export const DEFAULT_ECONOMY_CONFIG: EconomyConfig = {
  levelCompletionCoins: 25,
  threeStarBonusCoins: 20,
  goldenAppleCoins: 10,
  dailyChallengeCoins: 100,
  doubleCoinsMultiplier: 2,
  doubleScoreMultiplier: 2,
  extraMoves: 5,
  hintEnabled: true,
  reviveEnabled: true,
  doubleScoreEnabled: true,
  doubleCoinsEnabled: true,
  extraMovesEnabled: true,
  boosterEnabled: true,
  firstUndoFree: true,
  dailyRewardedAdCap: 10,
  hourlyRewardedAdCap: 8,
  sessionRewardedAdCap: 5,
  maxRevivesPerLevel: 1,
  maxDoubleScorePerLevel: 1,
  maxDoubleCoinsPerLevel: 1,
  maxExtraMovesPerLevel: 1,
  minimumSecondsBetweenRewardedAds: 15,
  interstitialCooldownSeconds: 120,
  hintCoinCost: 50,
  extraUndoCoinCost: 40,
  boosterCoinCost: 100,
  adProvider: 'VELOOP_WEB',
}

