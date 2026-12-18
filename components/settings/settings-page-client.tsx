'use client'

import { useState } from 'react'
import { updatePlayerSettingsAction } from '@/app/actions/game'
import { SettingsView } from '@/components/game/settings-view'
import type { PlayerSettings } from '@/lib/game/types'

type SettingsPageClientProps = {
  gameName: string
  initialSettings: PlayerSettings
  signedIn: boolean
}

export function SettingsPageClient({
  gameName,
  initialSettings,
  signedIn,
}: SettingsPageClientProps) {
  const [settings, setSettings] = useState<PlayerSettings>(initialSettings)
  const [notice, setNotice] = useState('')

  async function handleChange(next: PlayerSettings) {
    setSettings(next)
    setNotice('')
    try {
      await updatePlayerSettingsAction(next)
      setNotice('Preferences updated.')
    } catch {
      setNotice('Updated locally; sign in or check connection to sync.')
    }
  }

  return (
    <div className="space-y-3">
      {notice && (
        <p role="status" className="rounded-xl border border-[#86ed5f]/40 bg-[#183d25] px-4 py-2 text-xs font-bold text-[#c7ffaa]">
          {notice}
        </p>
      )}
      <SettingsView
        gameName={gameName}
        settings={settings}
        signedIn={signedIn}
        onChange={handleChange}
      />
    </div>
  )
}
