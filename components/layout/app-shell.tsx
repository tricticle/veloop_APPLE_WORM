'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import {
  Apple,
  BookOpen,
  Coins,
  Gamepad2,
  Gift,
  LayoutDashboard,
  Leaf,
  LogOut,
  Map,
  Medal,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Trophy,
  UserRound,
} from 'lucide-react'
import { NetworkStatusTag, PWAInstallButton } from '@/components/pwa/pwa-manager'
import { GAME_NAME } from '@/src/config/gameConfig'

export type ShellUser = {
  id: string
  name: string
  email: string
  isGuestPreview?: boolean
} | null

type AppShellProps = {
  children: ReactNode
  user?: ShellUser
  coins?: number | null
  currentLevel?: number
}

const PRIMARY_NAV = [
  { href: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/levels', label: 'Levels', Icon: Map },
  { href: '/game/1', label: 'Play', Icon: Gamepad2, matchPrefix: '/game' },
  { href: '/rewards', label: 'Rewards', Icon: Gift },
  { href: '/wallet', label: 'Shop', Icon: ShoppingBag },
  { href: '/leaderboard', label: 'Ranks', Icon: Medal },
  { href: '/achievements', label: 'Badges', Icon: Trophy },
  { href: '/help', label: 'Guide', Icon: BookOpen },
  { href: '/settings', label: 'Settings', Icon: SlidersHorizontal },
  { href: '/admin', label: 'Admin', Icon: ShieldCheck, matchPrefix: '/admin' },
]

export function AppShell({ children, user, coins = null, currentLevel = 1 }: AppShellProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
      router.push('/')
      router.refresh()
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#081710] text-[#f3ecd8]">
      <header className="sticky top-0 z-40 border-b border-[#88c860]/20 bg-[#0c2017]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-3 px-3 py-2.5 sm:px-5">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[#f7f0d8] transition-opacity hover:opacity-90"
          >
            <span className="relative grid h-9 w-9 place-items-center rounded-xl border border-[#88c860]/35 bg-gradient-to-br from-[#235d35] to-[#133820] text-[#ff7b5c] shadow-sm">
              <Apple className="h-5 w-5" aria-hidden="true" />
              <Leaf className="absolute -right-1 -top-1 h-3.5 w-3.5 text-[#8cf06c]" aria-hidden="true" />
            </span>
            <span className="hidden text-sm font-extrabold tracking-tight sm:inline">
              {GAME_NAME}
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5 [scrollbar-width:none]"
          >
            {PRIMARY_NAV.map(({ href, label, Icon, matchPrefix }) => {
              const resolvedHref = href === '/game/1' ? `/game/${Math.min(50, Math.max(1, currentLevel))}` : href
              const active = matchPrefix
                ? pathname.startsWith(matchPrefix)
                : pathname === href
              return (
                <Link
                  key={href}
                  href={resolvedHref}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#368846]/35 text-[#e6ffbe] ring-1 ring-[#86ed5f]/40'
                      : 'text-[#d4ccb4]/85 hover:bg-white/5 hover:text-[#f8f1db]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <NetworkStatusTag />
            <PWAInstallButton className="hidden lg:inline-flex" />
            {coins !== null && (
              <Link
                href="/wallet"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#f3b733]/30 bg-[#3a2a0b]/60 px-2.5 py-1.5 text-xs font-bold text-[#fde274] tabular-nums hover:bg-[#4c370f]/75"
                title="Acorn Wallet & Shop"
              >
                <Coins className="h-3.5 w-3.5 text-[#f3b733]" aria-hidden="true" />
                <span>{coins.toLocaleString()}</span>
              </Link>
            )}
            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-[#f3ecd8] hover:bg-white/10"
                  title="Player Profile & Game History"
                >
                  <UserRound className="h-3.5 w-3.5 text-[#86ed5f]" aria-hidden="true" />
                  <span className="hidden sm:inline">{user.name.split(/\s+/)[0]}</span>
                </Link>
                {!user.isGuestPreview && (
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    aria-label="Sign out"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-white/15 bg-white/5 text-[#d4ccb4] hover:bg-white/10 hover:text-white disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3aa34b] px-3 py-1.5 text-xs font-bold text-[#071f0e] hover:bg-[#49be5b]"
              >
                <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign in</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1380px] flex-1 px-3 py-6 sm:px-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-[#88c860]/15 bg-[#091911]/90 py-5 text-xs text-[#b5beaa]">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2 font-semibold text-[#d9e5cf]">
            <Apple className="h-4 w-4 text-[#ff7b5c]" aria-hidden="true" />
            <span>{GAME_NAME}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/help" className="hover:text-white">How to Play</Link>
            <Link href="/rewards" className="hover:text-white">Reward Center</Link>
            <Link href="/wallet" className="hover:text-white">Acorn Shop</Link>
            <Link href="/admin" className="hover:text-white">Admin Console</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
