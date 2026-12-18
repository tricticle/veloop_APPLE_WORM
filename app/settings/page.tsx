import { AppShell } from '@/components/layout/app-shell'
import { SettingsPageClient } from '@/components/settings/settings-page-client'
import { loadPageContext } from '@/lib/server/page-context'
import { GAME_NAME } from '@/src/config/gameConfig'

export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const ctx = await loadPageContext(true)
  const profile = ctx.snapshot?.profile

  return (
    <AppShell
      user={ctx.actor ? { id: ctx.actor.userId, name: ctx.actor.name, email: ctx.actor.email, isGuestPreview: ctx.actor.isGuestPreview } : null}
      coins={profile?.coins ?? null}
      currentLevel={profile?.currentLevel ?? 1}
    >
      <SettingsPageClient
        gameName={GAME_NAME}
        signedIn={Boolean(ctx.actor && !ctx.actor.isGuestPreview)}
        initialSettings={
          profile?.settings ?? {
            soundEnabled: true,
            musicEnabled: true,
            leaderboardOptIn: false,
            safeHint: false,
            hapticsEnabled: true,
          }
        }
      />
    </AppShell>
  )
}
