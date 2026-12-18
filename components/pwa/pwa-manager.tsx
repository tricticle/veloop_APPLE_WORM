'use client'

import { Download, Wifi, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ALL_LEVELS } from '@/lib/game/levels'
import { cacheLevelsOffline } from '@/lib/game/offline-store'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function useOnlineStatus() {
  const [online, setOnline] = useState(true)

  useEffect(() => {
    if (typeof window === 'undefined') return
    setOnline(window.navigator.onLine)
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  return online
}

export function usePWAInstall() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (window.matchMedia?.('(display-mode: standalone)').matches) {
      setInstalled(true)
    }
    const handler = (e: Event) => {
      e.preventDefault()
      setPromptEvent(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPromptEvent(null)
    }
    window.addEventListener('beforeinstallprompt', handler)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handler)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = async () => {
    if (!promptEvent) return false
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    if (choice.outcome === 'accepted') {
      setInstalled(true)
      setPromptEvent(null)
      return true
    }
    return false
  }

  return { canInstall: Boolean(promptEvent) && !installed, installed, install }
}

export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined') return
    void cacheLevelsOffline(ALL_LEVELS)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
  }, [])
  return null
}

export function PWAInstallButton({ className = '' }: { className?: string }) {
  const { canInstall, installed, install } = usePWAInstall()
  if (installed) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200">
        Installed as App
      </span>
    )
  }
  if (!canInstall) {
    return null
  }
  return (
    <button
      type="button"
      onClick={() => void install()}
      className={`inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-100 transition hover:bg-emerald-500/30 ${className}`}
    >
      <Download className="h-4 w-4" />
      Install App
    </button>
  )
}

export function OfflineIndicator() {
  const online = useOnlineStatus()
  if (online) return null
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b border-amber-400/30 bg-amber-950/90 px-3 py-1.5 text-xs font-medium text-amber-100"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
      <span>
        Offline mode active — puzzles remain playable from cache, while rewarded ads & leaderboard sync require internet.
      </span>
    </div>
  )
}

export function NetworkStatusTag() {
  const online = useOnlineStatus()
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-200/75">
      {online ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-amber-400" />}
      {online ? 'Online' : 'Offline'}
    </span>
  )
}
