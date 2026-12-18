import { NextResponse } from 'next/server'
import { getEconomyConfigServer } from '@/lib/server/economy-service'
import { adProviderAdapter } from '@/services/ads/adProviderAdapter'

export async function GET() {
  const config = await getEconomyConfigServer()
  return NextResponse.json(
    {
      ...config,
      rewardedAdsAvailable: config.adProvider !== 'UNCONFIGURED' && adProviderAdapter.configured,
    },
    {
      headers: { 'Cache-Control': 'no-store' },
    },
  )
}
