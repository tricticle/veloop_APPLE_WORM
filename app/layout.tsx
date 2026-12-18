import type { Metadata, Viewport } from 'next'
import { JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from 'next/font/google'
import { OfflineIndicator, PwaRegistrar } from '@/components/pwa/pwa-manager'
import { GAME_NAME } from '@/src/config/gameConfig'
import './globals.css'

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-outfit',
  display: 'swap',
})

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-jetbrains',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: GAME_NAME,
    template: `%s | ${GAME_NAME}`,
  },
  description: `Guide a clever emerald worm through handcrafted wooden trails, collect apples, rescue birds, and unlock the portal in ${GAME_NAME}.`,
  applicationName: GAME_NAME,
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: GAME_NAME,
    description: `A full-screen forest puzzle adventure with dual-path mazes, expressive characters, and tactile controls.`,
    type: 'website',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#0c2017',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  userScalable: true,
  maximumScale: 5,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="antialiased">
        <PwaRegistrar />
        <OfflineIndicator />
        {children}
      </body>
    </html>
  )
}
