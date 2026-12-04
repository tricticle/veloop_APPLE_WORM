import type { MetadataRoute } from 'next'
import { GAME_NAME } from '@/src/config/gameConfig'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: GAME_NAME,
    short_name: GAME_NAME,
    description: `A full-screen apple-collecting forest puzzle adventure in ${GAME_NAME}.`,
    start_url: '/',
    display: 'standalone',
    background_color: '#0c2017',
    theme_color: '#0c2017',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    ],
  }
}
