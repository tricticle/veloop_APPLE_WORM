'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react'
import { useOnlineStatus } from '@/components/pwa/pwa-manager'
import type { RewardPlacement } from '@/lib/game/reward-types'
import type { GameState } from '@/lib/game/types'

export type PendingAdOpportunity = {
  opportunityId: string
  provider: string
  providerSessionId: string
  challengeToken: string
  watchDurationSeconds: number
  rewardSummary: string
}

export type AdVerifySuccessPayload = {
  ok: true
  status: 'GRANTED' | 'ALREADY_GRANTED'
  rewardType: RewardPlacement
  coinsAwarded: number
  scoreAwarded: number
  newBalance: number
  message: string
  updatedState?: GameState
  grantedBooster?: string
}

type RewardedAdModalProps = {
  open: boolean
  placement: RewardPlacement
  opportunity: PendingAdOpportunity | null
  verifyUrl?: string
  onClose: () => void
  onVerified: (result: AdVerifySuccessPayload) => void
}

const PLACEMENT_TITLES: Record<RewardPlacement, string> = {
  REVIVE: 'Revive at Safe Checkpoint',
  DOUBLE_SCORE: '2x Final Trail Score',
  DOUBLE_COINS: '2x Completion Acorns',
  EXTRA_MOVES: 'Bonus Moves Boost',
  HINT: 'Unlock Optimal Path Hint',
  BOOSTER: 'Claim Safe Shield Booster',
  DAILY_REWARD: 'Daily Reward Crate',
}

function playMockAdUnlockChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const now = ctx.currentTime
    ;[523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.08)
      gain.gain.setValueAtTime(0.06, now + idx * 0.08)
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.24)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.08)
      osc.stop(now + idx * 0.08 + 0.25)
    })
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined)
    }, 650)
  } catch {
    // Ignore audio context blocks
  }
}

export function RewardedAdModal({
  open,
  placement,
  opportunity,
  verifyUrl = '/api/rewards/ad/verify',
  onClose,
  onVerified,
}: RewardedAdModalProps) {
  const isOnline = useOnlineStatus()
  const totalSeconds = Math.max(5, Math.ceil(opportunity?.watchDurationSeconds ?? 5))
  const [elapsed, setElapsed] = useState(0)
  const [muted, setMuted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const chimePlayedRef = useRef(false)
  const mutedRef = useRef(muted)

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    if (!open || !opportunity) {
      setElapsed(0)
      setErrorMsg('')
      setSubmitting(false)
      chimePlayedRef.current = false
      return
    }
    setElapsed(0)
    setErrorMsg('')
    setSubmitting(false)
    chimePlayedRef.current = false

    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      const next = (Date.now() - startedAt) / 1000
      setElapsed(Math.min(totalSeconds, next))
      if (next >= totalSeconds) {
        window.clearInterval(timer)
        if (!chimePlayedRef.current) {
          chimePlayedRef.current = true
          if (!mutedRef.current) playMockAdUnlockChime()
        }
      }
    }, 50)
    return () => window.clearInterval(timer)
  }, [open, opportunity, totalSeconds])

  // 5-second mock sponsor video animation loop on HTML5 Canvas
  useEffect(() => {
    if (!open || !opportunity) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    let rafId = 0
    const startMs = Date.now()
    const durationMs = totalSeconds * 1000

    const drawFrame = () => {
      const t = reducedMotion ? 0.65 : Math.min(1, (Date.now() - startMs) / durationMs)
      const w = canvas.width
      const h = canvas.height

      // Deep woodland twilight backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, h)
      sky.addColorStop(0, '#091a12')
      sky.addColorStop(0.6, '#123120')
      sky.addColorStop(1, '#1a2d1b')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, w, h)

      // Moving golden sunbeam
      const beamX = w * (0.15 + t * 0.72)
      const beam = ctx.createRadialGradient(beamX, h * 0.25, 10, beamX, h * 0.45, w * 0.55)
      beam.addColorStop(0, 'rgba(250, 212, 92, 0.26)')
      beam.addColorStop(1, 'rgba(250, 212, 92, 0)')
      ctx.fillStyle = beam
      ctx.fillRect(0, 0, w, h)

      // Stylized puzzle board tiles strip
      const tileY = h * 0.62
      const tileSize = 44
      const tilesCount = 7
      const startX = (w - tilesCount * (tileSize + 6)) / 2
      for (let i = 0; i < tilesCount; i++) {
        const tx = startX + i * (tileSize + 6)
        ctx.fillStyle = i % 2 === 0 ? '#3a2a18' : '#4a351e'
        ctx.beginPath()
        ctx.roundRect(tx, tileY, tileSize, tileSize, 8)
        ctx.fill()
        ctx.strokeStyle = 'rgba(216, 178, 108, 0.22)'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }

      // Portal swirl on right tile
      const portalX = startX + (tilesCount - 1) * (tileSize + 6) + tileSize / 2
      const portalY = tileY + tileSize / 2
      const pulse = 1 + Math.sin(t * Math.PI * 8) * 0.1
      const portalGrad = ctx.createRadialGradient(portalX, portalY, 3, portalX, portalY, 24 * pulse)
      portalGrad.addColorStop(0, '#c6ffdd')
      portalGrad.addColorStop(0.45, '#4cd14f')
      portalGrad.addColorStop(1, 'rgba(76, 209, 79, 0)')
      ctx.fillStyle = portalGrad
      ctx.beginPath()
      ctx.arc(portalX, portalY, 24 * pulse, 0, Math.PI * 2)
      ctx.fill()

      // Golden apple mid-track (collected smoothly around 62% of the 5s clip)
      const appleX = startX + 3 * (tileSize + 6) + tileSize / 2
      const appleY = tileY + tileSize / 2
      if (t < 0.62) {
        const bob = Math.sin(t * Math.PI * 10) * 3
        ctx.fillStyle = '#f3b733'
        ctx.beginPath()
        ctx.arc(appleX, appleY + bob, 11, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#8be866'
        ctx.beginPath()
        ctx.ellipse(appleX + 4, appleY + bob - 11, 5, 2.5, -0.4, 0, Math.PI * 2)
        ctx.fill()
      }

      // Animated emerald worm gliding across tiles -> portal
      const headX = startX + 20 + t * ((tilesCount - 1.2) * (tileSize + 6))
      const segCount = 5
      for (let s = segCount - 1; s >= 0; s--) {
        const sx = headX - s * 15
        const sy = tileY + tileSize / 2 + Math.sin(t * Math.PI * 14 - s * 0.7) * 3.5
        const r = s === 0 ? 13 : Math.max(7.5, 11.5 - s * 0.9)
        ctx.fillStyle = s === 0 ? '#5cf06b' : s % 2 === 0 ? '#3ec44e' : '#31a843'
        ctx.beginPath()
        ctx.arc(sx, sy, r, 0, Math.PI * 2)
        ctx.fill()
      }
      // Cute eyes on worm head
      const hy = tileY + tileSize / 2 + Math.sin(t * Math.PI * 14) * 3.5
      ctx.fillStyle = '#071c0d'
      ctx.beginPath()
      ctx.arc(headX + 5, hy - 3, 2.2, 0, Math.PI * 2)
      ctx.arc(headX + 5, hy + 3, 2.2, 0, Math.PI * 2)
      ctx.fill()

      // Floating reward sparkles
      for (let p = 0; p < 8; p++) {
        const px = ((p * 97 + t * 180) % (w - 40)) + 20
        const py = h * 0.2 + ((p * 53 + Math.sin(t * 6 + p) * 28) % (h * 0.35))
        ctx.fillStyle = p % 2 === 0 ? 'rgba(253, 226, 116, 0.55)' : 'rgba(134, 237, 95, 0.45)'
        ctx.beginPath()
        ctx.arc(px, py, 2.4, 0, Math.PI * 2)
        ctx.fill()
      }

      // Promo title card inside the mock video
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(248, 244, 228, 0.95)'
      ctx.font = '800 20px system-ui, -apple-system, sans-serif'
      ctx.fillText(
        t >= 1 ? 'Reward Ready to Claim' : PLACEMENT_TITLES[placement],
        w / 2,
        h * 0.3,
      )
      ctx.fillStyle = '#fde274'
      ctx.font = '700 14px system-ui, -apple-system, sans-serif'
      ctx.fillText(opportunity.rewardSummary, w / 2, h * 0.41)

      if (t < 1 && !reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame)
      }
    }

    drawFrame()
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [open, opportunity, placement, totalSeconds])

  if (!open || !opportunity) return null

  const completed = elapsed >= totalSeconds
  const remaining = Math.max(0, Math.ceil(totalSeconds - elapsed))
  const progressPct = Math.min(100, (elapsed / totalSeconds) * 100)
  const ringRadius = 14
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference * (1 - progressPct / 100)

  function formatTime(sec: number) {
    const whole = Math.min(totalSeconds, Math.floor(sec))
    return `0:0${whole}`
  }

  function handleExitEarly() {
    if (!opportunity || submitting) return
    if (isOnline) {
      const adEventId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ad-skip-${Date.now()}`
      void fetch(verifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          opportunityId: opportunity.opportunityId,
          adEventId,
          challengeToken: opportunity.challengeToken,
          completed: false,
          skippedEarly: true,
        }),
      }).catch(() => undefined)
    }
    onClose()
  }

  async function submitVerification() {
    if (!opportunity) return
    if (errorMsg) {
      onClose()
      return
    }
    if (!isOnline) {
      setErrorMsg('You are offline. Connect to the internet to verify and claim rewarded ads.')
      return
    }

    setSubmitting(true)
    setErrorMsg('')
    try {
      const adEventId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ad-${Date.now()}-${Math.random().toString(36).slice(2)}`

      const res = await fetch(verifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          opportunityId: opportunity.opportunityId,
          adEventId,
          challengeToken: opportunity.challengeToken,
          completed: true,
          skippedEarly: false,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrorMsg(typeof data?.error === 'string' ? data.error : 'Reward could not be verified.')
        return
      }
      onVerified(data as AdVerifySuccessPayload)
    } catch {
      setErrorMsg('Network failure while verifying reward. No reward was granted.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reward-ad-modal-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#88c860]/35 bg-[#0e2217] text-[#f4edd9] shadow-2xl">
        {/* Clean video top metadata bar (no early close button during playback, just like usual ads) */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#132b1d] px-4 py-3 text-xs text-[#b5c4ab]">
          <div className="flex items-center gap-2 font-semibold">
            <span className="font-bold text-[#9ee870]">Sponsored Video</span>
            <span aria-hidden="true">·</span>
            <span>Mock Ad ({totalSeconds}s)</span>
          </div>
          <span className="tabular-nums text-[11px] text-[#9cb094]">
            {completed ? 'Reward unlocked' : `Close unlocks in ${remaining}s`}
          </span>
        </div>

        {/* 16:9 Mock Video Player Frame */}
        <div className="relative aspect-video w-full bg-[#07130c]">
          <canvas
            ref={canvasRef}
            width={640}
            height={360}
            className="h-full w-full object-cover"
          />

          {/* Top-left subtle AD label */}
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded bg-black/60 px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#f4edd9]">
            <span>AD</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#c6d4be]">Preview</span>
          </div>

          {/* Top-right: Countdown ring for 5 seconds, then real Close [X] button appears */}
          <div className="absolute right-3 top-3">
            {completed ? (
              <button
                type="button"
                disabled={submitting}
                onClick={submitVerification}
                aria-label={errorMsg ? 'Dismiss ad modal' : 'Close ad and claim reward'}
                className="grid h-10 w-10 place-items-center rounded-full border border-white/30 bg-black/75 text-white shadow-lg transition hover:scale-105 hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4cd14f] disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <div
                className="relative grid h-10 w-10 place-items-center rounded-full bg-black/65 text-xs font-extrabold text-white tabular-nums"
                aria-label={`Ad countdown: ${remaining} seconds remaining`}
              >
                <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke="#6ef082"
                    strokeWidth="2.5"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span className="absolute">{remaining}</span>
              </div>
            )}
          </div>

          {/* Completion overlay highlight when 5s ends */}
          {completed && (
            <div className="pointer-events-none absolute inset-x-0 bottom-10 flex justify-center px-4">
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#6ef082]/40 bg-[#081a0f]/85 px-3.5 py-1.5 text-xs font-bold text-[#8be866] shadow-lg backdrop-blur-sm">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Video finished — tap × or Claim Reward below</span>
              </div>
            </div>
          )}

          {/* Bottom Video Player Scrubber & Mute Bar */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 pb-2.5 pt-6">
            <div className="mb-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#4cd14f] to-[#f3b733] transition-[width] duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#d7e2cf] tabular-nums">
              <span>
                {formatTime(elapsed)} / 0:0{totalSeconds}
              </span>
              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                aria-label={muted ? 'Unmute ad chime' : 'Mute ad chime'}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[#d7e2cf] hover:bg-white/10 hover:text-white"
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{muted ? 'Muted' : 'Sound On'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Details & Action Footer */}
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="reward-ad-modal-title" className="text-base font-extrabold text-white">
              {PLACEMENT_TITLES[placement]}
            </h3>
            <span className="text-xs font-bold text-[#fde274]">{opportunity.rewardSummary}</span>
          </div>

          {!isOnline && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-950/50 px-3 py-2 text-xs text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Offline mode: connect to the internet to verify and claim your reward.</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-950/55 px-3 py-2.5 text-xs text-rose-100"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {!completed ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleExitEarly}
                className="text-xs font-medium text-[#9fb298] underline-offset-2 hover:text-[#dce6d5] hover:underline disabled:opacity-50"
              >
                Exit without reward
              </button>
            ) : (
              <span className="text-xs text-[#9ee870]">
                {errorMsg ? 'Close modal to continue' : '5s ad completed · Ready to claim'}
              </span>
            )}

            <button
              type="button"
              disabled={!completed || submitting || (!errorMsg && !isOnline)}
              onClick={submitVerification}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#4cd14f] to-[#369e43] px-5 py-2 text-sm font-extrabold text-[#06210d] shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Verifying…'
                  : errorMsg
                    ? 'Close'
                    : completed
                      ? 'Close & Claim Reward'
                      : `Watch Ad (${remaining}s)`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
