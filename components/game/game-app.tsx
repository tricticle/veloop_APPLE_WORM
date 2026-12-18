'use client'

import { useCallback, useEffect, useRef, useState, type TouchEvent as ReactTouchEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Apple,
  ArrowUpRight,
  Bird,
  Bug,
  Check,
  ChevronRight,
  CircleDashed,
  Clock,
  Coins,
  Compass,
  Eye,
  EyeOff,
  Footprints,
  Gamepad2,
  Gift,
  KeyRound,
  Leaf,
  LockKeyhole,
  LockOpen,
  LogOut,
  Map,
  Medal,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  Target,
  TriangleAlert,
  Trophy,
  Undo2,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import {
  abandonGameAction,
  moveGameAction,
  startGameAction,
  undoGameAction,
  updatePlayerSettingsAction,
} from '@/app/actions/game'
import { AchievementsView } from '@/components/game/achievements-view'
import { BirdCompanion, type BirdMood } from '@/components/game/bird-companion'
import { BoosterBar } from '@/components/game/booster-bar'
import { GameBoard, type EatBurstInfo } from '@/components/game/game-board'
import { GameControls } from '@/components/game/game-controls'
import { LeaderboardView, type LeaderboardEntry } from '@/components/game/leaderboard-view'
import { LevelSelect } from '@/components/game/level-select'
import { RewardsView, type RewardHistoryItem } from '@/components/game/rewards-view'
import { SettingsView } from '@/components/game/settings-view'
import { RewardClaimModal } from '@/components/rewards/reward-claim-modal'
import {
  RewardedAdModal,
  type AdVerifySuccessPayload,
  type PendingAdOpportunity,
} from '@/components/rewards/rewarded-ad-modal'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import {
  playAppleComboSound,
  playGameSound,
  startAmbientMusic,
  triggerHaptic,
} from '@/lib/game/audio'
import { DEFAULT_ECONOMY_CONFIG, type EconomyConfig } from '@/lib/game/economy-config'
import {
  calculateStars,
  countGoldenCollected,
  countNormalCollected,
  createInitialState,
  findHintDirection,
  getStarThresholds,
  isPortalReady,
  moveGame,
  type Direction,
  type FailureCause,
  type GameState,
  type MoveEvent,
  type PlayerSettings,
} from '@/lib/game/engine'
import {
  BONUS_LEVELS,
  getDailyChallengeDateKey,
  getDailyChallengeLevel,
  getLevel,
  LEVELS,
  type GameLevel,
} from '@/lib/game/levels'
import { saveOfflineRun } from '@/lib/game/offline-store'
import type { RewardPlacement } from '@/lib/game/reward-types'
import type { BoosterInventory, BoosterType, WormSkinId } from '@/lib/game/types'

type PlayerProfile = {
  currentLevel: number
  totalScore: number
  totalStars: number
  coins: number
  applesCollected: number
  rewardedAdsWatched: number
  noUndoClears?: number
  birdsRescued?: number
  settings: PlayerSettings
}

type SavedGame = {
  sessionId: string
  levelId: number
  state: GameState
  history: GameState[]
}

type CompletionSummary = {
  stars: number
  rewardCoins: number
  firstCompletion: boolean
  score: number
}

type View = 'adventure' | 'levels' | 'rewards' | 'achievements' | 'leaderboard' | 'settings'

type GameAppProps = {
  gameName: string
  user: { id: string; name: string; email: string } | null
  initialProfile: PlayerProfile | null
  initialCompletedLevels: Record<number, number>
  initialLevelStats: Record<number, { score: number; bestMoves: number | null; noUndoClear?: boolean }>
  initialRewardHistory: RewardHistoryItem[]
  initialActiveGame: SavedGame | null
  economyConfig: EconomyConfig
  adsAvailable: boolean
  leaderboard: LeaderboardEntry[]
  initialLevelId?: number
  initialDaily?: boolean
  initialEquippedSkin?: WormSkinId
  initialBoosters?: BoosterInventory
}

const navItems: Array<{ key: View; label: string; Icon: typeof Gamepad2 }> = [
  { key: 'adventure', label: 'Play', Icon: Gamepad2 },
  { key: 'levels', label: 'Levels', Icon: Map },
  { key: 'rewards', label: 'Rewards', Icon: Gift },
  { key: 'achievements', label: 'Badges', Icon: Trophy },
  { key: 'leaderboard', label: 'Ranks', Icon: Medal },
  { key: 'settings', label: 'Settings', Icon: SlidersHorizontal },
]

function levelHeading(level: GameLevel) {
  return level.id >= 1000 ? 'Daily' : `Level ${String(level.id).padStart(2, '0')}`
}

const failureStories: Record<
  FailureCause,
  { title: string; description: string; Icon: typeof TriangleAlert }
> = {
  edge: {
    title: 'Off the trail!',
    description: 'The worm slipped beyond the path. Undo a step and find another way through.',
    Icon: Compass,
  },
  moves: {
    title: 'Out of moves!',
    description: 'This run ran out of steps. Undo a step, watch an ad for extra moves, or retry.',
    Icon: Footprints,
  },
  time: {
    title: 'Out of time!',
    description: 'The chrono timer hit zero. Watch an ad to revive with bonus time or retry.',
    Icon: Clock,
  },
  thorn: {
    title: 'A thorny surprise!',
    description: 'A bramble stopped the worm in its tracks. Undo a step or revive at checkpoint.',
    Icon: TriangleAlert,
  },
  pit: {
    title: 'Down the burrow!',
    description: 'The plank gave way beneath the worm. Undo a step or revive at checkpoint.',
    Icon: ShieldAlert,
  },
  tail: {
    title: 'Tail chomp!',
    description: 'The worm doubled back and bit its own tail. Undo a step and take a wider loop.',
    Icon: RotateCcw,
  },
  bird: {
    title: 'A swooping hawk!',
    description: 'A forest hawk crossed the trail. Undo a step and wait for a clear opening.',
    Icon: Bird,
  },
  beetle: {
    title: 'Eaten by the beetle!',
    description: 'A hungry jungle beetle blocked the trail. Undo a step or steer around it.',
    Icon: Bug,
  },
}

function playMoveFeedback(
  event: MoveEvent,
  level: GameLevel,
  previous: GameState,
  next: GameState,
  soundEnabled: boolean,
  hapticsEnabled: boolean,
) {
  if (event === 'failed') {
    playGameSound('failure', soundEnabled)
    triggerHaptic([30, 30, 50], hapticsEnabled)
    return
  }
  if (event === 'completed') {
    playGameSound('portal', soundEnabled)
    playGameSound('complete', soundEnabled)
    triggerHaptic([18, 40, 22, 40, 36], hapticsEnabled)
    return
  }
  if (event === 'blocked') {
    playGameSound('blocked', soundEnabled)
    triggerHaptic([12, 18], hapticsEnabled)
    return
  }

  const portalJustOpened = !isPortalReady(level, previous) && isPortalReady(level, next)
  const plankJustCracked = (next.crackedTiles?.length ?? 0) > (previous.crackedTiles?.length ?? 0)

  if (event === 'apple') {
    const eatenApple = previous.remainingApples.find(
      (apple) => !next.remainingApples.some((rem) => rem.x === apple.x && rem.y === apple.y),
    )
    playAppleComboSound(next.combo ?? 1, eatenApple?.type === 'golden', soundEnabled)
    if (portalJustOpened) {
      window.setTimeout(() => playGameSound('portalOpen', soundEnabled), 140)
    }
    triggerHaptic([12, 24, 14], hapticsEnabled)
    return
  }
  if (event === 'rescue') {
    playGameSound('rescue', soundEnabled)
    if (portalJustOpened) {
      window.setTimeout(() => playGameSound('portalOpen', soundEnabled), 180)
    }
    triggerHaptic([14, 24, 18], hapticsEnabled)
    return
  }
  if (event === 'key') {
    playGameSound('key', soundEnabled)
    triggerHaptic(14, hapticsEnabled)
    return
  }
  if (event === 'teleport') {
    playGameSound('teleport', soundEnabled)
    triggerHaptic([10, 20, 14], hapticsEnabled)
    return
  }
  if (event === 'ice') {
    playGameSound('ice', soundEnabled)
    triggerHaptic(10, hapticsEnabled)
    return
  }
  if (event === 'incomplete-portal') {
    playGameSound('locked', soundEnabled)
    triggerHaptic([10, 20], hapticsEnabled)
    return
  }
  if (plankJustCracked) {
    playGameSound('crack', soundEnabled)
    triggerHaptic([10, 16], hapticsEnabled)
    return
  }
  if (event === 'moved') {
    playGameSound('move', soundEnabled)
    triggerHaptic(6, hapticsEnabled)
  }
}

export function GameApp({
  gameName,
  user,
  initialProfile,
  initialCompletedLevels,
  initialLevelStats,
  initialRewardHistory,
  initialActiveGame,
  economyConfig,
  adsAvailable,
  leaderboard,
  initialLevelId,
  initialDaily,
  initialEquippedSkin = 'emerald',
  initialBoosters = { safeMove: 1, extraMove: 1, removeObstacle: 1 },
}: GameAppProps) {
  const router = useRouter()
  const resolvedStartLevel = initialDaily
    ? getDailyChallengeLevel(getDailyChallengeDateKey())
    : initialLevelId
      ? getLevel(initialLevelId)
      : initialActiveGame?.levelId
        ? getLevel(initialActiveGame.levelId)
        : LEVELS[0]

  const shouldUseActive =
    initialActiveGame &&
    !initialDaily &&
    (!initialLevelId || initialLevelId === initialActiveGame.levelId)

  const [activeView, setActiveView] = useState<View>('adventure')
  const [activeLevelId, setActiveLevelId] = useState(resolvedStartLevel.id)
  const [game, setGame] = useState<GameState>(
    shouldUseActive ? initialActiveGame!.state : createInitialState(resolvedStartLevel),
  )
  const [history, setHistory] = useState<GameState[]>(
    shouldUseActive ? initialActiveGame!.history : [],
  )
  const [serverSessionId, setServerSessionId] = useState<string | null>(
    shouldUseActive ? initialActiveGame!.sessionId : null,
  )
  const [profile, setProfile] = useState<PlayerProfile | null>(initialProfile)
  const [equippedSkin, setEquippedSkin] = useState<WormSkinId>(initialEquippedSkin)
  const [boosters, setBoosters] = useState<BoosterInventory>(initialBoosters)
  const [completedLevels, setCompletedLevels] = useState(initialCompletedLevels)
  const [levelStats, setLevelStats] = useState(initialLevelStats)
  const [rewardHistory, setRewardHistory] = useState(initialRewardHistory)
  const [guestUnlockedThrough, setGuestUnlockedThrough] = useState(1)
  const [guestApplesCollected, setGuestApplesCollected] = useState(0)
  const [guestNoUndoClears, setGuestNoUndoClears] = useState(0)
  const [guestBirdsRescued, setGuestBirdsRescued] = useState(0)
  const [completion, setCompletion] = useState<CompletionSummary | null>(null)
  const [revealedStars, setRevealedStars] = useState(0)
  const [showPathReveal, setShowPathReveal] = useState(false)
  const [lastMoveEvent, setLastMoveEvent] = useState<MoveEvent | null>(null)
  const [blockedBumpCount, setBlockedBumpCount] = useState(0)
  const [eatBurst, setEatBurst] = useState<EatBurstInfo | null>(null)
  const [justUndid, setJustUndid] = useState(false)
  const [justReset, setJustReset] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [mobileGuideOpen, setMobileGuideOpen] = useState(false)
  const [mobileAuthOpen, setMobileAuthOpen] = useState(false)
  const [hintDirection, setHintDirection] = useState<Direction | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [signOutPending, setSignOutPending] = useState(false)
  const [timeRemaining, setTimeRemaining] = useState<number | null>(
    resolvedStartLevel.timeLimitSeconds ?? null,
  )
  const prevBonusTimeRef = useRef(0)

  // Rewarded Ad & Claim Modals
  const [adModalState, setAdModalState] = useState<{
    open: boolean
    placement: RewardPlacement
    verifyUrl: string
    opportunity: PendingAdOpportunity | null
  }>({ open: false, placement: 'REVIVE', verifyUrl: '/api/rewards/ad/verify', opportunity: null })
  const [claimModalState, setClaimModalState] = useState<{
    open: boolean
    title: string
    message: string
    coinsAwarded?: number
    scoreAwarded?: number
    boosterName?: string
    newBalance?: number
  }>({ open: false, title: 'Reward Claimed!', message: '' })
  const [doubleScoreClaimed, setDoubleScoreClaimed] = useState(false)
  const [doubleCoinsClaimed, setDoubleCoinsClaimed] = useState(false)
  const [revivedUsedThisRun, setRevivedUsedThisRun] = useState(false)
  const [serverSyncDisabled, setServerSyncDisabled] = useState(false)

  const [audioPreferences, setAudioPreferences] = useState<PlayerSettings>(
    initialProfile?.settings ?? {
      soundEnabled: true,
      musicEnabled: true,
      leaderboardOptIn: false,
      safeHint: false,
      hapticsEnabled: true,
    },
  )

  const shellRef = useRef<HTMLDivElement | null>(null)
  const busyRef = useRef(false)
  const stopMusicRef = useRef<(() => void) | null>(null)
  const musicRequestedRef = useRef(false)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const level = getLevel(activeLevelId)
  const unlockedThrough = Math.max(guestUnlockedThrough, profile?.currentLevel ?? 1)
  const isFinished = game.status === 'completed'
  const isFailed = game.status === 'failed'
  const movementDisabled = isBusy || isFinished || isFailed || isPaused

  const effectiveMoveLimit = level.moveLimit + (game.extraMovesGranted ?? 0)
  const normalDone = countNormalCollected(level, game)
  const goldenDone = countGoldenCollected(level, game)
  const totalGolden = level.apples.filter((a) => a.type === 'golden').length
  const birdsDone = game.rescuedBirds?.length ?? 0
  const remainingApples = Math.max(0, level.requiredApples - normalDone)
  const remainingBirds = Math.max(0, level.requiredBirds - birdsDone)
  const portalOpen = isPortalReady(level, game)
  const starThresholds = getStarThresholds(level)
  const failureStory = isFailed && game.failureCause ? failureStories[game.failureCause] : null

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      stopMusicRef.current?.()
      stopMusicRef.current = null
    }
  }, [])

  // Sync extra bonus seconds from chrono 'time' apples
  useEffect(() => {
    const nextBonus = game.bonusTimeSeconds ?? 0
    if (nextBonus > prevBonusTimeRef.current && timeRemaining !== null) {
      const diff = nextBonus - prevBonusTimeRef.current
      setTimeRemaining((prev) => (prev !== null ? prev + diff : null))
    }
    prevBonusTimeRef.current = nextBonus
  }, [game.bonusTimeSeconds, timeRemaining])

  // Timed level countdown loop
  useEffect(() => {
    if (!level.timeLimitSeconds || isPaused || game.status !== 'playing') return
    const timer = window.setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev === null) return null
        if (prev <= 1) {
          setGame((curr) =>
            curr.status === 'playing'
              ? {
                  ...curr,
                  status: 'failed',
                  failureCause: 'time',
                  feedback: 'Time ran out! Watch an ad to revive with +12s or restart.',
                }
              : curr,
          )
          playGameSound('failure', audioPreferences.soundEnabled)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [audioPreferences.soundEnabled, game.status, isPaused, level.timeLimitSeconds])

  useEffect(() => {
    if (isPaused || !audioPreferences.musicEnabled) {
      stopMusicRef.current?.()
      stopMusicRef.current = null
      return
    }
    if (musicRequestedRef.current && !stopMusicRef.current) {
      stopMusicRef.current = startAmbientMusic()
    }
  }, [audioPreferences.musicEnabled, isPaused])

  useEffect(() => {
    if (!isFinished || !completion) {
      setRevealedStars(0)
      return
    }
    setIsPaused(false)
    setRevealedStars(0)
    const timers: number[] = []
    for (let s = 1; s <= completion.stars; s += 1) {
      const t = window.setTimeout(() => {
        setRevealedStars(s)
        const cue = s === 1 ? 'star1' : s === 2 ? 'star2' : 'star3'
        playGameSound(cue, audioPreferences.soundEnabled)
      }, s * 220)
      timers.push(t)
    }
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [isFinished, completion, audioPreferences.soundEnabled])

  const handleMove = useCallback(
    async (direction: Direction) => {
      if (
        isBusy ||
        busyRef.current ||
        isPaused ||
        game.status === 'failed' ||
        game.status === 'completed'
      ) {
        return
      }
      busyRef.current = true
      setIsBusy(true)
      setHintDirection(null)
      setNotice('')
      musicRequestedRef.current = true
      if (audioPreferences.musicEnabled && !stopMusicRef.current) {
        stopMusicRef.current = startAmbientMusic()
      }

      const hapticsOn = audioPreferences.hapticsEnabled !== false

      const triggerEatBurstIfAny = (prevState: GameState, nextState: GameState) => {
        const eatenApple = prevState.remainingApples.find(
          (apple) => !nextState.remainingApples.some((rem) => rem.x === apple.x && rem.y === apple.y),
        )
        if (eatenApple) {
          setEatBurst({
            x: eatenApple.x,
            y: eatenApple.y,
            type: eatenApple.type,
            key: nextState.moves,
          })
        } else {
          setEatBurst(null)
        }
      }

      try {
        const online = typeof navigator === 'undefined' ? true : navigator.onLine
        const canTryServer = online && !serverSyncDisabled
        if (canTryServer) {
          let sessionId = serverSessionId
          if (!sessionId) {
            try {
              const started = await startGameAction(activeLevelId)
              sessionId = started.sessionId
              setServerSessionId(sessionId)
            } catch (startErr) {
              if (startErr instanceof Error && startErr.message.includes('Unauthorized')) {
                setServerSyncDisabled(true)
                sessionId = null
              } else {
                throw startErr
              }
            }
          }
          if (sessionId) {
            const result = await moveGameAction(sessionId, direction)
          setLastMoveEvent(result.event)
          if (result.event === 'blocked') {
            setBlockedBumpCount((c) => c + 1)
          }
          triggerEatBurstIfAny(game, result.state)
          playMoveFeedback(
            result.event,
            level,
            game,
            result.state,
            audioPreferences.soundEnabled,
            hapticsOn,
          )
          setGame(result.state)
          setHistory(result.history)

          if ('completion' in result && result.completion) {
            const summary = result.completion
            setCompletion({
              stars: summary.stars,
              rewardCoins: summary.rewardCoins,
              firstCompletion: summary.firstCompletion,
              score: summary.score,
            })
            setShowPathReveal(false)
            setProfile(summary.profile)
            setCompletedLevels((current) => ({
              ...current,
              [activeLevelId]: Math.max(current[activeLevelId] ?? 0, summary.stars),
            }))
            setLevelStats((current) => ({
              ...current,
              [activeLevelId]: {
                score: Math.max(current[activeLevelId]?.score ?? 0, summary.score),
                bestMoves:
                  current[activeLevelId]?.bestMoves == null
                    ? result.state.moves
                    : Math.min(current[activeLevelId].bestMoves, result.state.moves),
                noUndoClear: Boolean(
                  current[activeLevelId]?.noUndoClear || summary.noUndo,
                ),
              },
            }))
            if (summary.rewardCoins > 0) {
              setRewardHistory((current) =>
                [
                  {
                    id: `confirmed-${activeLevelId}-${result.state.moves}`,
                    type: 'LEVEL_REWARD',
                    amount: summary.rewardCoins,
                    source: 'LEVEL_COMPLETION',
                    status: 'GRANTED',
                    createdAt: new Date().toISOString(),
                  },
                  ...current,
                ].slice(0, 12),
              )
              playGameSound('coin', audioPreferences.soundEnabled)
            }
          }
          }
        } else {
          // Local/Offline fallback engine move
          const result = moveGame(level, game, direction)
          setLastMoveEvent(result.event)
          if (result.event === 'blocked') {
            setBlockedBumpCount((c) => c + 1)
          }
          triggerEatBurstIfAny(game, result.state)
          playMoveFeedback(
            result.event,
            level,
            game,
            result.state,
            audioPreferences.soundEnabled,
            hapticsOn,
          )
          if (
            [
              'moved',
              'apple',
              'key',
              'teleport',
              'ice',
              'rescue',
              'incomplete-portal',
              'completed',
            ].includes(result.event)
          ) {
            setHistory((current) => [...current, game].slice(-60))
          }
          if (result.event === 'apple') {
            setGuestApplesCollected((c) => c + 1)
          }
          if (result.event === 'rescue') {
            setGuestBirdsRescued((c) => c + 1)
          }
          setGame(result.state)

          if (result.event === 'completed') {
            const stars = calculateStars(level, result.state)
            const noUndo = !result.state.usedUndo
            setCompletion({
              stars,
              rewardCoins: 0,
              firstCompletion: false,
              score: result.state.score,
            })
            setShowPathReveal(false)
            if (noUndo && !levelStats[activeLevelId]?.noUndoClear) {
              setGuestNoUndoClears((c) => c + 1)
            }
            setCompletedLevels((current) => ({
              ...current,
              [activeLevelId]: Math.max(current[activeLevelId] ?? 0, stars),
            }))
            setLevelStats((current) => ({
              ...current,
              [activeLevelId]: {
                score: Math.max(current[activeLevelId]?.score ?? 0, result.state.score),
                bestMoves:
                  current[activeLevelId]?.bestMoves == null
                    ? result.state.moves
                    : Math.min(current[activeLevelId].bestMoves, result.state.moves),
                noUndoClear: Boolean(current[activeLevelId]?.noUndoClear || noUndo),
              },
            }))
            setGuestUnlockedThrough((current) => Math.max(current, Math.min(50, activeLevelId + 1)))
            void saveOfflineRun({
              id: `offline-${activeLevelId}-${Date.now()}`,
              levelId: activeLevelId,
              stars,
              score: result.state.score,
              moves: result.state.moves,
              completedAt: new Date().toISOString(),
            }).catch(() => undefined)
          }
        }
      } catch {
        // Fallback offline/transient move
        const fallback = moveGame(level, game, direction)
        setGame(fallback.state)
        setNotice('Saved locally — sync will resume when connection returns.')
      } finally {
        busyRef.current = false
        setIsBusy(false)
      }
    },
    [activeLevelId, audioPreferences, game, isBusy, isPaused, level, levelStats, serverSessionId, serverSyncDisabled],
  )

  const togglePause = useCallback(() => {
    if (isFinished || isFailed) return
    playGameSound('toggle', audioPreferences.soundEnabled)
    setIsPaused((prev) => !prev)
  }, [audioPreferences.soundEnabled, isFailed, isFinished])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        const target = shellRef.current ?? document.documentElement
        if (target.requestFullscreen) {
          await target.requestFullscreen()
        }
      }
    } catch {
      // Browser blocked or unsupported fullscreen API
    }
  }, [])

  function selectLevel(levelId: number) {
    if (levelId <= 50 && levelId > unlockedThrough) return
    const nextLevel = getLevel(levelId)
    if (serverSessionId) void abandonGameAction(serverSessionId).catch(() => undefined)
    setActiveLevelId(nextLevel.id)
    setGame(createInitialState(nextLevel))
    setHistory([])
    setServerSessionId(null)
    setCompletion(null)
    setShowPathReveal(false)
    setIsPaused(false)
    setMobileGuideOpen(false)
    setLastMoveEvent(null)
    setEatBurst(null)
    setHintDirection(null)
    setNotice('')
    setDoubleScoreClaimed(false)
    setDoubleCoinsClaimed(false)
    setRevivedUsedThisRun(false)
    setTimeRemaining(nextLevel.timeLimitSeconds ?? null)
    prevBonusTimeRef.current = 0
    setActiveView('adventure')
  }

  const handleUndo = useCallback(async () => {
    if (isBusy || busyRef.current || isPaused || isFinished) return
    if (!isFailed && history.length === 0 && !serverSessionId) return
    setHintDirection(null)
    setNotice('')
    setEatBurst(null)
    setJustUndid(true)
    window.setTimeout(() => setJustUndid(false), 260)
    playGameSound('undo', audioPreferences.soundEnabled)
    triggerHaptic(10, audioPreferences.hapticsEnabled !== false)

    if (serverSessionId) {
      busyRef.current = true
      setIsBusy(true)
      try {
        const result = await undoGameAction(serverSessionId)
        setGame(result.state)
        setHistory(result.history)
        setLastMoveEvent('moved')
      } catch {
        setNotice('That step could not be undone. Try restarting the level.')
      } finally {
        busyRef.current = false
        setIsBusy(false)
      }
      return
    }

    if (isFailed) {
      setGame((current) => ({
        ...current,
        status: current.moves > 0 ? 'playing' : 'ready',
        failureCause: null,
        usedUndo: true,
        lastComboPoints: 0,
        lastEventDetail: '',
        feedback: 'Stepped back safely — choose another turn.',
      }))
      setLastMoveEvent('moved')
      return
    }

    const previous = history.at(-1)
    if (previous) {
      setGame({ ...previous, usedUndo: true, feedback: 'Step undone.' })
      setHistory((current) => current.slice(0, -1))
      setLastMoveEvent('moved')
    }
  }, [
    audioPreferences.hapticsEnabled,
    audioPreferences.soundEnabled,
    history,
    isBusy,
    isFailed,
    isFinished,
    isPaused,
    serverSessionId,
  ])

  const restartLevel = useCallback(() => {
    if (serverSessionId) void abandonGameAction(serverSessionId).catch(() => undefined)
    setJustReset(true)
    window.setTimeout(() => setJustReset(false), 260)
    playGameSound('toggle', audioPreferences.soundEnabled)
    setGame(createInitialState(level))
    setHistory([])
    setServerSessionId(null)
    setCompletion(null)
    setShowPathReveal(false)
    setIsPaused(false)
    setLastMoveEvent(null)
    setEatBurst(null)
    setHintDirection(null)
    setNotice('')
    setDoubleScoreClaimed(false)
    setDoubleCoinsClaimed(false)
    setRevivedUsedThisRun(false)
    setTimeRemaining(level.timeLimitSeconds ?? null)
    prevBonusTimeRef.current = 0
  }, [audioPreferences.soundEnabled, level, serverSessionId])

  const showHint = useCallback(() => {
    if (isPaused || isFinished || isFailed) return
    const mode = audioPreferences.safeHint ? 'safe' : 'optimal'
    const direction = findHintDirection(level, game, mode)
    playGameSound('hint', audioPreferences.soundEnabled)
    setHintDirection(direction)
    setNotice(
      direction
        ? `${mode === 'safe' ? 'Safe 1★ hint' : '3★ shortcut hint'}: try heading ${direction}.`
        : 'No clear path from here. Undo a move or restart this trail.',
    )
  }, [audioPreferences.safeHint, audioPreferences.soundEnabled, game, isFailed, isFinished, isPaused, level])

  const ensureSessionForAction = useCallback(async () => {
    if (serverSessionId) return serverSessionId
    const started = await startGameAction(activeLevelId)
    setServerSessionId(started.sessionId)
    return started.sessionId
  }, [activeLevelId, serverSessionId])

  const handleUseBooster = useCallback(
    async (booster: BoosterType) => {
      if (isPaused || isFinished) return
      try {
        const sid = await ensureSessionForAction()
        const res = await fetch(`/api/games/${sid}/booster`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ booster }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data?.applied) {
          setNotice(data?.error ?? 'Could not activate booster.')
          return
        }
        playGameSound('booster', audioPreferences.soundEnabled)
        setGame(data.state)
        if (data.boosters) setBoosters(data.boosters)
        setNotice(data.detail ?? 'Booster active!')
      } catch {
        setNotice('Boosters require an active online connection or signed-in profile.')
      }
    },
    [audioPreferences.soundEnabled, ensureSessionForAction, isFinished, isPaused],
  )

  const handleBuyHintWithCoins = useCallback(async () => {
    if (isPaused || isFinished || isFailed) return
    try {
      const sid = await ensureSessionForAction()
      const res = await fetch(`/api/games/${sid}/hint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: 'COINS' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setNotice(data?.error ?? 'Not enough acorns for a hint.')
        return
      }
      if (typeof data.balance === 'number') {
        setProfile((prev) => (prev ? { ...prev, coins: data.balance } : prev))
      }
      showHint()
    } catch {
      setNotice('Unable to purchase hint right now.')
    }
  }, [ensureSessionForAction, isFailed, isFinished, isPaused, showHint])

  const triggerSessionAd = useCallback(
    async (placement: RewardPlacement, actionSlug?: string) => {
      try {
        const sid = await ensureSessionForAction()
        const reqUrl = actionSlug
          ? `/api/games/${sid}/${actionSlug}/request`
          : '/api/rewards/ad/request'
        const verifyUrl = actionSlug
          ? `/api/games/${sid}/${actionSlug}/verify`
          : '/api/rewards/ad/verify'

        const res = await fetch(reqUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: actionSlug ? '{}' : JSON.stringify({ placement, sessionId: sid, levelId: activeLevelId }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setNotice(data?.error ?? 'Ad reward not available right now.')
          return
        }
        setAdModalState({
          open: true,
          placement,
          verifyUrl,
          opportunity: data as PendingAdOpportunity,
        })
      } catch {
        setNotice('Ad rewards require an active connection.')
      }
    },
    [activeLevelId, ensureSessionForAction],
  )

  const handleAdVerified = useCallback(
    (result: AdVerifySuccessPayload) => {
      setAdModalState((prev) => ({ ...prev, open: false }))
      if (result.updatedState) {
        setGame(result.updatedState)
      }
      if (typeof result.newBalance === 'number') {
        setProfile((prev) => (prev ? { ...prev, coins: result.newBalance } : prev))
      }
      if (result.rewardType === 'REVIVE') {
        setRevivedUsedThisRun(true)
        if (level.timeLimitSeconds) setTimeRemaining((prev) => Math.max(12, prev ?? 12))
        playGameSound('revive', audioPreferences.soundEnabled)
      } else if (result.rewardType === 'EXTRA_MOVES') {
        playGameSound('booster', audioPreferences.soundEnabled)
      } else if (result.rewardType === 'DOUBLE_SCORE') {
        setDoubleScoreClaimed(true)
        setCompletion((prev) =>
          prev ? { ...prev, score: prev.score + result.scoreAwarded } : prev,
        )
        playGameSound('doubleReward', audioPreferences.soundEnabled)
      } else if (result.rewardType === 'DOUBLE_COINS') {
        setDoubleCoinsClaimed(true)
        setCompletion((prev) =>
          prev ? { ...prev, rewardCoins: prev.rewardCoins + result.coinsAwarded } : prev,
        )
        playGameSound('doubleReward', audioPreferences.soundEnabled)
      } else if (result.rewardType === 'BOOSTER') {
        setBoosters((prev) => ({ ...prev, safeMove: prev.safeMove + 1 }))
        playGameSound('booster', audioPreferences.soundEnabled)
      } else if (result.rewardType === 'HINT') {
        showHint()
      }

      setClaimModalState({
        open: true,
        title: 'Reward Unlocked!',
        message: result.message,
        coinsAwarded: result.coinsAwarded,
        scoreAwarded: result.scoreAwarded,
        boosterName: result.grantedBooster ? 'Safe Move Shield' : undefined,
        newBalance: result.newBalance,
      })
    },
    [audioPreferences.soundEnabled, level.timeLimitSeconds, showHint],
  )

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return
      }
      if (event.isComposing || event.keyCode === 229) return

      if (event.key === 'Escape' && mobileAuthOpen) {
        setMobileAuthOpen(false)
        return
      }

      if (activeView === 'adventure') {
        if (event.key === 'Escape' || event.key === 'p' || event.key === 'P') {
          if (mobileGuideOpen) {
            setMobileGuideOpen(false)
            return
          }
          if (!isFinished && !isFailed) {
            event.preventDefault()
            togglePause()
          }
          return
        }
        if (event.key === 'u' || event.key === 'U' || event.key === 'Backspace') {
          if (!isPaused && (history.length > 0 || isFailed)) {
            event.preventDefault()
            void handleUndo()
          }
          return
        }
        if (event.key === 'h' || event.key === 'H') {
          event.preventDefault()
          showHint()
          return
        }
        if (event.key === 'r' || event.key === 'R') {
          event.preventDefault()
          restartLevel()
          return
        }
      }

      const directions: Record<string, Direction> = {
        ArrowUp: 'up',
        w: 'up',
        W: 'up',
        ArrowRight: 'right',
        d: 'right',
        D: 'right',
        ArrowDown: 'down',
        s: 'down',
        S: 'down',
        ArrowLeft: 'left',
        a: 'left',
        A: 'left',
      }
      const direction = directions[event.key]
      if (!direction) return
      event.preventDefault()
      void handleMove(direction)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    activeView,
    handleMove,
    handleUndo,
    history.length,
    isFailed,
    isFinished,
    isPaused,
    mobileAuthOpen,
    mobileGuideOpen,
    restartLevel,
    showHint,
    togglePause,
  ])

  function handleTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    const touch = event.touches[0]
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY }
  }

  function handleTouchEnd(event: ReactTouchEvent<HTMLDivElement>) {
    const start = touchStart.current
    const touch = event.changedTouches[0]
    touchStart.current = null
    if (!start || !touch) return
    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 20) return
    void handleMove(
      Math.abs(deltaX) > Math.abs(deltaY)
        ? deltaX > 0
          ? 'right'
          : 'left'
        : deltaY > 0
          ? 'down'
          : 'up',
    )
  }

  function changeAudioPreferences(next: PlayerSettings) {
    setAudioPreferences(next)
    if (next.musicEnabled) {
      musicRequestedRef.current = true
      if (!isPaused && !stopMusicRef.current) stopMusicRef.current = startAmbientMusic()
    } else {
      musicRequestedRef.current = false
      stopMusicRef.current?.()
      stopMusicRef.current = null
    }
    playGameSound('toggle', next.soundEnabled)
    if (user) {
      void updatePlayerSettingsAction(next).catch(() => {
        setNotice('Your preferences changed for this visit but could not be saved to your account.')
      })
    }
  }

  async function handleSignOut() {
    setSignOutPending(true)
    try {
      await authClient.signOut()
      router.refresh()
    } finally {
      setSignOutPending(false)
    }
  }

  let birdMood: BirdMood = 'idle'
  let birdMessage = level.tutorialHint ?? level.challengeText
  if (isPaused) {
    birdMood = 'idle'
    birdMessage = 'Resting on a branch — resume whenever you are ready!'
  } else if (isFailed) {
    birdMood = 'worry'
    birdMessage = 'Hmm, try another way… undo a step or take a breather!'
  } else if (isFinished && completion) {
    birdMood = 'cheer'
    birdMessage =
      completion.stars === 3
        ? '3★ Trail Master! You found the sharpest shortcut!'
        : `You found a ${completion.stars}★ route — can you find the 3★ one?`
  } else if (lastMoveEvent === 'blocked') {
    birdMood = 'worry'
    birdMessage = game.feedback || 'That tile is sealed right now — check for a key or apples!'
  } else if (lastMoveEvent === 'rescue') {
    birdMood = 'cheer'
    birdMessage = 'Chirp! Another woodland friend is free!'
  } else if (lastMoveEvent === 'apple') {
    birdMood = 'happy'
    birdMessage =
      (game.combo ?? 0) > 1
        ? `Nice move! ${game.combo}x apple streak!`
        : 'Tasty! Keep an eye out for the shortest bend.'
  } else if (lastMoveEvent === 'teleport') {
    birdMood = 'happy'
    birdMessage = 'Whoosh! Right through the paired rune stone!'
  } else if (lastMoveEvent === 'key') {
    birdMood = 'happy'
    birdMessage = 'Key collected! The matching gate just swung open.'
  } else if (level.moveLimit - game.moves <= 3 && game.status === 'playing') {
    birdMood = 'worry'
    birdMessage = `Only ${level.moveLimit - game.moves} moves left — make every turn count!`
  }

  const threeStarLevels = Object.values(completedLevels).filter((s) => s === 3).length
  const perfectChapters = [0, 1, 2, 3, 4].filter((worldIdx) =>
    LEVELS.slice(worldIdx * 10, worldIdx * 10 + 10).every(
      (lvl) => (completedLevels[lvl.id] ?? 0) === 3,
    ),
  ).length

  const firstName = user?.name.trim().split(/\s+/)[0]
  const displayViewHeading: Record<View, string> = {
    adventure: firstName ? `Welcome back, ${firstName}.` : 'The forest is calling.',
    levels: 'Choose your next trail.',
    rewards: 'Good runs grow good things.',
    achievements: 'Every good trail leaves a mark.',
    leaderboard: 'The grove’s most thoughtful trails.',
    settings: 'A few thoughtful preferences.',
  }

  const levelMechanics: string[] = []
  if (level.obstacles.some((o) => o.type === 'ice')) levelMechanics.push('Frost slide')
  if (level.obstacles.some((o) => o.type === 'fragile')) levelMechanics.push('Fragile planks')
  if (level.obstacles.some((o) => o.type === 'teleport')) levelMechanics.push('Warp pads')
  if (level.obstacles.some((o) => o.type === 'key' || o.type === 'gate')) levelMechanics.push('Key & gates')
  if (level.obstacles.some((o) => o.type === 'spike')) levelMechanics.push('Bramble thorns')
  if (level.obstacles.some((o) => o.type === 'moving')) levelMechanics.push('Hawk patrol')
  if (totalGolden > 0) levelMechanics.push('Golden apple')

  const portalStatusLabel = portalOpen
    ? 'Portal open — enter!'
    : remainingApples > 0 && remainingBirds > 0
      ? `Need ${remainingApples} red · ${remainingBirds} bird`
      : remainingApples > 0
        ? `Eat ${remainingApples} red to unlock`
        : `Free ${remainingBirds} ${remainingBirds === 1 ? 'bird' : 'birds'} to unlock`

  const FailureIcon = failureStory?.Icon ?? TriangleAlert

  const trailGuideContent = (
    <>
      <BirdCompanion mood={birdMood} message={birdMessage} />

      <section className="sidebar-card trail-card">
        <div className="sidebar-card-heading">
          <span className="sidebar-icon sidebar-icon-green">
            <Map aria-hidden="true" />
          </span>
          <span className="card-kicker">How to play &amp; objectives</span>
        </div>
        <h3>Eat apples, unlock the portal.</h3>
        <p>
          <strong>Goal:</strong> {level.challengeText}
        </p>
        <p className="trail-controls-note">
          <strong>Move:</strong> Swipe, press arrows / WASD, or tap any next tile. Avoid hazards
          and your own tail.
        </p>
        {levelMechanics.length > 0 && (
          <div className="trail-mechanics-list" aria-label="Active mechanics on this trail">
            {levelMechanics.map((item) => (
              <span key={item} className="trail-mechanic-tag">
                {item}
              </span>
            ))}
          </div>
        )}
        {level.tutorialHint && (
          <p className="trail-tip-box" role="note">
            <Sparkles aria-hidden="true" />
            <span>{level.tutorialHint}</span>
          </p>
        )}
        <ol className="trail-steps">
          <li
            className={
              normalDone >= level.requiredApples ? 'trail-step-done' : 'trail-step-active'
            }
          >
            <span className="step-marker">
              {normalDone >= level.requiredApples ? <Check aria-hidden="true" /> : '1'}
            </span>
            <span>
              <strong>Eat red apples</strong>
              <small>
                {normalDone}/{level.requiredApples} collected — grows your tail &amp; unlocks portal
              </small>
            </span>
          </li>
          {level.requiredBirds > 0 && (
            <li
              className={
                birdsDone >= level.requiredBirds
                  ? 'trail-step-done'
                  : normalDone >= level.requiredApples
                    ? 'trail-step-active'
                    : ''
              }
            >
              <span className="step-marker">
                {birdsDone >= level.requiredBirds ? <Check aria-hidden="true" /> : '2'}
              </span>
              <span>
                <strong>Rescue caged birds</strong>
                <small>
                  {birdsDone}/{level.requiredBirds} freed — move onto each cage to open
                </small>
              </span>
            </li>
          )}
          <li className={portalOpen ? 'trail-step-active' : ''}>
            <span className="step-marker">{level.requiredBirds > 0 ? '3' : '2'}</span>
            <span>
              <strong>Enter the glowing portal</strong>
              <small>
                {totalGolden > 0
                  ? `Grab golden + finish in ≤${starThresholds.threeStars} moves for 3★`
                  : `Finish in ≤${starThresholds.threeStars} moves for 3★`}
              </small>
            </span>
          </li>
        </ol>
        <div className="trail-divider" />
        <p className="tile-legend-heading">Board &amp; trail guide</p>
        <div className="tile-legend" aria-label="Board markers and hazards explained">
          <div className="tile-legend-item">
            <i className="legend-walkable legend-route-a" aria-hidden="true">
              ★
            </i>
            <div className="tile-legend-copy">
              <strong>3★ trail</strong>
              <span>Shortest par path for 3 stars</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-alternate legend-route-b" aria-hidden="true">
              ~
            </i>
            <div className="tile-legend-copy">
              <strong>Safe trail</strong>
              <span>Easier detour route (1★–2★)</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-apple" aria-hidden="true">
              <Apple />
            </i>
            <div className="tile-legend-copy">
              <strong>Apple</strong>
              <span>Eat all red apples to open exit</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-golden" aria-hidden="true">
              <Sparkles />
            </i>
            <div className="tile-legend-copy">
              <strong>Golden</strong>
              <span>Bonus points &amp; 3★ target</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-portal" aria-hidden="true">
              <Sparkles />
            </i>
            <div className="tile-legend-copy">
              <strong>Portal</strong>
              <span>Step inside once lit to win</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-wall" aria-hidden="true">
              <span />
            </i>
            <div className="tile-legend-copy">
              <strong>Wall</strong>
              <span>Solid wood block, cannot pass</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-key" aria-hidden="true">
              <KeyRound />
            </i>
            <div className="tile-legend-copy">
              <strong>Key / Gate</strong>
              <span>Collect key to unlock matching gate</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-warp" aria-hidden="true">
              <CircleDashed />
            </i>
            <div className="tile-legend-copy">
              <strong>Warp A / B</strong>
              <span>Teleports you to its paired pad</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-ice" aria-hidden="true">
              <Snowflake />
            </i>
            <div className="tile-legend-copy">
              <strong>Frost</strong>
              <span>Slides straight until blocked</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-fragile" aria-hidden="true">
              <span />
            </i>
            <div className="tile-legend-copy">
              <strong>Plank</strong>
              <span>Cracks once, drops into pit after</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-bird-rescue" aria-hidden="true">
              <Bird />
            </i>
            <div className="tile-legend-copy">
              <strong>Caged bird</strong>
              <span>Move onto cage to set bird free</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-spike" aria-hidden="true">
              <span />
            </i>
            <div className="tile-legend-copy">
              <strong>Thorns</strong>
              <span>Sharp hazard — touching ends run</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-beetle" aria-hidden="true">
              <Bug />
            </i>
            <div className="tile-legend-copy">
              <strong>Beetle / Hawk</strong>
              <span>Forest wildlife — stay clear</span>
            </div>
          </div>
          <div className="tile-legend-item">
            <i className="legend-pit" aria-hidden="true">
              <span />
            </i>
            <div className="tile-legend-copy">
              <strong>Pit</strong>
              <span>Open burrow — falling ends run</span>
            </div>
          </div>
        </div>
        <section className="star-rating-guide" aria-label="Star ratings based on moves">
          <p className="star-rating-heading">
            <Star aria-hidden="true" /> Earn stars by route
          </p>
          <div className="star-rating-row">
            <span>
              <Star aria-hidden="true" /> 3 stars
            </span>
            <strong>
              ≤ {starThresholds.threeStars} moves
              {starThresholds.minGoldenApples > 0
                ? ` + ${starThresholds.minGoldenApples} golden`
                : ''}
            </strong>
          </div>
          <div className="star-rating-row">
            <span>
              <Star aria-hidden="true" /> 2 stars
            </span>
            <strong>
              ≤ {starThresholds.twoStars} moves
              {starThresholds.minGoldenApples > 0 ? ' or golden clear' : ''}
            </strong>
          </div>
          <div className="star-rating-row">
            <span>
              <Star aria-hidden="true" /> 1 star
            </span>
            <strong>{starThresholds.twoStars + 1}+ moves</strong>
          </div>
        </section>
      </section>

      <section className="sidebar-card economy-card">
        <div className="sidebar-card-heading">
          <span className="sidebar-icon sidebar-icon-gold">
            <Coins aria-hidden="true" />
          </span>
          <span className="card-kicker">Grove wallet</span>
        </div>
        {profile ? (
          <>
            <div className="wallet-total">
              <strong>{profile.coins.toLocaleString()}</strong>
              <span>acorns</span>
            </div>
            <p>Earn {economyConfig.levelCompletionCoins} acorns the first time you finish a level.</p>
            <Button
              variant="ghost"
              size="sm"
              className="sidebar-link-button"
              onClick={() => {
                setMobileGuideOpen(false)
                setActiveView('rewards')
              }}
            >
              See reward rules <ChevronRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          </>
        ) : (
          <>
            <div className="wallet-total wallet-guest">
              <strong>Keep your progress</strong>
            </div>
            <p>Sign in to save your scores, stars, and acorns across visits.</p>
            <Link href="/sign-up" className="sidebar-inline-link">
              Create a free account <ArrowUpRight aria-hidden="true" />
            </Link>
          </>
        )}
      </section>

      <p className="session-note">
        <ShieldCheck aria-hidden="true" />{' '}
        {user
          ? 'Your moves and rewards are saved securely.'
          : 'Guest progress is temporary and stays in memory only.'}
      </p>
    </>
  )

  return (
    <div
      ref={shellRef}
      className={`game-shell ${activeView === 'adventure' ? 'game-shell-play' : 'game-shell-browse'}`}
    >
      <header className="topbar">
        <Link href="/" className="brand-lockup" aria-label={`${gameName} home`}>
          <span className="brand-mark">
            <Apple aria-hidden="true" />
            <Leaf className="brand-leaf" aria-hidden="true" />
          </span>
          <span className="brand-copy">
            <strong>{gameName}</strong>
          </span>
        </Link>
        <nav className="top-navigation" aria-label="Main navigation">
          {navItems.map(({ key, label, Icon }) => (
            <Button
              key={key}
              type="button"
              variant="ghost"
              size="sm"
              className={`nav-button ${activeView === key ? 'nav-button-active' : ''}`}
              aria-label={label}
              aria-current={activeView === key ? 'page' : undefined}
              onClick={() => {
                setIsPaused(false)
                setMobileGuideOpen(false)
                setMobileAuthOpen(false)
                setActiveView(key)
              }}
            >
              <Icon data-icon="inline-start" aria-hidden="true" /> <span>{label}</span>
            </Button>
          ))}
        </nav>
        <div className="account-actions">
          {profile ? (
            <div className="coin-balance" aria-label={`${profile.coins} acorns`}>
              <Coins aria-hidden="true" />
              <strong>{profile.coins.toLocaleString()}</strong>
              <span>acorns</span>
            </div>
          ) : (
            <Link className="top-signin-link" href="/sign-in">
              Sign in
            </Link>
          )}
          {user ? (
            <>
              <span className="avatar-chip" aria-label={`Signed in as ${user.name}`}>
                {user.name.trim().slice(0, 1).toUpperCase()}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="signout-button"
                aria-label="Sign out"
                disabled={signOutPending}
                onClick={handleSignOut}
              >
                <LogOut aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/sign-up"
                className="create-account-link"
                aria-label="Create an account to save progress"
              >
                <UserRound aria-hidden="true" />
                <span>Save</span>
                <ArrowUpRight aria-hidden="true" />
              </Link>
              <button
                type="button"
                className="mobile-account-trigger"
                aria-label="Sign in or create an account"
                aria-expanded={mobileAuthOpen}
                onClick={() => {
                  setMobileGuideOpen(false)
                  setMobileAuthOpen(true)
                }}
              >
                <UserRound aria-hidden="true" />
                <span>Account</span>
              </button>
            </>
          )}
        </div>
      </header>

      {activeView === 'adventure' ? (
        <main className="play-arena" aria-labelledby="level-heading">
          <div className="arena-main">
            {/* Compact Full-Width Level & Objective HUD */}
            <header className="arena-hud">
              <div className="hud-level-group">
                <button
                  type="button"
                  className="hud-level-badge"
                  onClick={() => setActiveView('levels')}
                  title="Choose level"
                  aria-label={`Level ${level.id}, ${level.name}. Click to browse levels`}
                >
                  <span>{String(level.id).padStart(2, '0')}</span>
                </button>
                <div className="hud-title-block">
                  <div className="hud-title-row">
                    <h1 id="level-heading">{level.name}</h1>
                    <span className="hud-world-meta">
                      {level.world} · {level.difficulty.charAt(0) + level.difficulty.slice(1).toLowerCase()}
                    </span>
                  </div>
                  <div className="hud-objective-row">
                    <span className="hud-objective-item">
                      <Apple aria-hidden="true" />
                      <strong>{normalDone}</strong>/{level.requiredApples}
                    </span>
                    {totalGolden > 0 && (
                      <span className="hud-objective-item hud-objective-gold">
                        <Sparkles aria-hidden="true" />
                        <strong>{goldenDone}</strong>/{totalGolden}
                      </span>
                    )}
                    {level.requiredBirds > 0 && (
                      <span className="hud-objective-item hud-objective-bird">
                        <Bird aria-hidden="true" />
                        <strong>{birdsDone}</strong>/{level.requiredBirds}
                      </span>
                    )}
                    <span
                      className={`portal-status-text ${portalOpen ? 'portal-status-open' : 'portal-status-sealed'}`}
                    >
                      {portalOpen ? (
                        <LockOpen aria-hidden="true" />
                      ) : (
                        <LockKeyhole aria-hidden="true" />
                      )}
                      {portalStatusLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="hud-right-group">
                <div className="quick-stats">
                  <div className="quick-stat">
                    <Footprints aria-hidden="true" />
                    <span>Moves</span>
                    <strong>
                      {game.moves}
                      <small>/{effectiveMoveLimit}</small>
                    </strong>
                  </div>
                  {timeRemaining !== null ? (
                    <div className="quick-stat hud-objective-timer">
                      <Clock aria-hidden="true" />
                      <span>Time</span>
                      <strong>{timeRemaining}s</strong>
                    </div>
                  ) : (
                    <div className="quick-stat">
                      <Target aria-hidden="true" />
                      <span>3★ Par</span>
                      <strong>≤{starThresholds.threeStars}</strong>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="hud-guide-button"
                  onClick={() => setMobileGuideOpen(true)}
                  aria-label="Open Pip companion and trail guide"
                >
                  <Bird aria-hidden="true" />
                  <span>Guide</span>
                </button>
              </div>
            </header>

            <BoosterBar
              boosters={boosters}
              shieldCharges={game.shieldCharges ?? 0}
              coins={profile?.coins ?? 0}
              hintCoinCost={economyConfig.hintCoinCost}
              equippedSkin={equippedSkin}
              adsAvailable={adsAvailable}
              disabled={movementDisabled}
              onUseBooster={handleUseBooster}
              onBuyHintWithCoins={handleBuyHintWithCoins}
              onWatchAdHint={() => void triggerSessionAd('HINT', 'hint')}
              onWatchAdBooster={() => void triggerSessionAd('BOOSTER')}
            />

            {/* Maximum-Space Dynamic Board Stage */}
            <div className="arena-board-wrap">
              {notice && (
                <div className="arena-banner-slot">
                  <p className="game-notice" role="status">
                    {notice}
                  </p>
                </div>
              )}
              <GameBoard
                level={level}
                state={game}
                skin={equippedSkin}
                hintDirection={hintDirection}
                showPathReveal={showPathReveal && isFinished}
                justUndid={justUndid}
                justReset={justReset}
                isPaused={isPaused}
                lastMoveEvent={lastMoveEvent}
                blockedBumpCount={blockedBumpCount}
                eatBurst={eatBurst}
                onMove={handleMove}
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
                pauseOverlay={
                  isPaused &&
                  !isFinished &&
                  !isFailed && (
                    <section
                      className="board-result-overlay board-pause-overlay"
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="board-pause-title"
                    >
                      <span className="board-result-emblem board-pause-emblem">
                        <Pause aria-hidden="true" />
                      </span>
                      <h3 id="board-pause-title">Trail paused</h3>
                      <p>
                        {levelHeading(level)} · {level.name} — {normalDone}/{level.requiredApples}{' '}
                        apples · {game.moves}/{level.moveLimit} moves
                      </p>
                      <div className="pause-quick-toggles">
                        <button
                          type="button"
                          className="pause-toggle-chip"
                          onClick={() =>
                            changeAudioPreferences({
                              ...audioPreferences,
                              soundEnabled: !audioPreferences.soundEnabled,
                            })
                          }
                        >
                          {audioPreferences.soundEnabled ? (
                            <Volume2 aria-hidden="true" />
                          ) : (
                            <VolumeX aria-hidden="true" />
                          )}
                          <span>Sound {audioPreferences.soundEnabled ? 'On' : 'Off'}</span>
                        </button>
                        <button
                          type="button"
                          className="pause-toggle-chip"
                          onClick={() =>
                            changeAudioPreferences({
                              ...audioPreferences,
                              safeHint: !audioPreferences.safeHint,
                            })
                          }
                        >
                          <Compass aria-hidden="true" />
                          <span>{audioPreferences.safeHint ? '1★ Safe Hint' : '3★ Hint'}</span>
                        </button>
                      </div>
                      <div className="board-result-actions">
                        <Button type="button" size="sm" onClick={togglePause}>
                          <Play data-icon="inline-start" aria-hidden="true" /> Resume
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={restartLevel}>
                          <RotateCcw data-icon="inline-start" aria-hidden="true" /> Restart
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setIsPaused(false)
                            setActiveView('levels')
                          }}
                        >
                          <Map data-icon="inline-start" aria-hidden="true" /> Levels
                        </Button>
                      </div>
                    </section>
                  )
                }
                resultOverlay={
                  (isFailed || (isFinished && completion && !showPathReveal)) && (
                    <section
                      className={`board-result-overlay ${isFailed ? 'board-result-failed' : 'board-result-complete'}`}
                      role="region"
                      aria-live="polite"
                      aria-labelledby="board-result-title"
                    >
                      <span className="board-result-emblem">
                        {isFailed ? (
                          <FailureIcon aria-hidden="true" />
                        ) : completion?.stars === 3 ? (
                          <Trophy aria-hidden="true" />
                        ) : (
                          <Sparkles aria-hidden="true" />
                        )}
                      </span>
                      {isFinished && completion && (
                        <div
                          className="result-stars"
                          aria-label={`${completion.stars} out of 3 stars`}
                        >
                          {Array.from({ length: 3 }, (_, index) => (
                            <Star
                              key={index}
                              className={
                                index < revealedStars ? 'star-earned star-pop-reveal' : ''
                              }
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                      )}
                      <h3 id="board-result-title">
                        {isFailed
                          ? failureStory?.title ?? 'Trail interrupted!'
                          : completion?.stars === 3
                            ? '3★ Shortcut mastered!'
                            : 'Maze cleared!'}
                      </h3>
                      <p>
                        {isFailed
                          ? failureStory?.description ??
                            game.feedback ??
                            'Undo a step or give this maze another try.'
                          : completion && completion.stars < 3
                            ? `You found ${completion.stars}★ route — can you find the 3★ one?`
                            : level.id < unlockedThrough
                              ? 'Brilliant trail-finding. Ready for the next puzzle?'
                              : 'You reached the end of the trail!'}
                      </p>
                      {isFailed ? (
                        <div className="board-result-stats">
                          <div className="result-stat-cell">
                            <span>Progress</span>
                            <strong>
                              {normalDone}/{level.requiredApples} apples
                            </strong>
                          </div>
                          <div className="result-stat-cell">
                            <span>Steps taken</span>
                            <strong>
                              {game.moves}/{level.moveLimit}
                            </strong>
                          </div>
                        </div>
                      ) : (
                        completion && (
                          <div className="board-result-stats">
                            <div className="result-stat-cell">
                              <span>Moves · Par ≤{starThresholds.threeStars}</span>
                              <strong>
                                {game.moves} {game.moves === 1 ? 'move' : 'moves'}
                              </strong>
                            </div>
                            <div className="result-stat-cell result-stat-gold">
                              <span>
                                {completion.rewardCoins > 0
                                  ? `+${completion.rewardCoins} acorns`
                                  : 'Trail score'}
                              </span>
                              <strong>{game.score.toLocaleString()} pts</strong>
                            </div>
                          </div>
                        )
                      )}
                      {isFinished && completion && game.scoreBreakdown && (
                        <div className="score-breakdown-grid" aria-label="Score breakdown">
                          <div className="score-breakdown-cell">
                            <span>Apples</span>
                            <strong>+{game.scoreBreakdown.applePoints}</strong>
                          </div>
                          <div className="score-breakdown-cell">
                            <span>Base</span>
                            <strong>+{game.scoreBreakdown.completionBase}</strong>
                          </div>
                          {game.scoreBreakdown.perfectBonus > 0 && (
                            <div className="score-breakdown-cell">
                              <span>3★ Perfect</span>
                              <strong>+{game.scoreBreakdown.perfectBonus}</strong>
                            </div>
                          )}
                          <div className="score-breakdown-cell">
                            <span>Speed</span>
                            <strong>+{game.scoreBreakdown.lowMovesBonus}</strong>
                          </div>
                          {game.scoreBreakdown.noReviveBonus > 0 && (
                            <div className="score-breakdown-cell">
                              <span>No Revive</span>
                              <strong>+{game.scoreBreakdown.noReviveBonus}</strong>
                            </div>
                          )}
                        </div>
                      )}
                      {!user && isFinished && (
                        <Link href="/sign-up" className="board-result-save-link">
                          Save this run <ArrowUpRight aria-hidden="true" />
                        </Link>
                      )}
                      <div className="board-result-actions">
                        {isFailed ? (
                          <>
                            {economyConfig.reviveEnabled && adsAvailable && !revivedUsedThisRun && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void triggerSessionAd('REVIVE', 'revive')}
                              >
                                <Sparkles data-icon="inline-start" aria-hidden="true" /> Watch Ad &amp; Revive
                              </Button>
                            )}
                            {(game.failureCause === 'moves' || game.failureCause === 'time') &&
                              economyConfig.extraMovesEnabled &&
                              adsAvailable && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void triggerSessionAd('EXTRA_MOVES', 'extra-moves')}
                                >
                                  +{economyConfig.extraMoves} Moves Ad
                                </Button>
                              )}
                            <Button type="button" size="sm" variant="outline" onClick={handleUndo}>
                              <Undo2 data-icon="inline-start" aria-hidden="true" /> Undo step
                            </Button>
                            <Button type="button" size="sm" onClick={restartLevel}>
                              <RotateCcw data-icon="inline-start" aria-hidden="true" /> Try again
                            </Button>
                          </>
                        ) : (
                          <>
                            {level.id < unlockedThrough && level.id < 55 ? (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => selectLevel(level.id + 1)}
                              >
                                Next maze <ChevronRight data-icon="inline-end" aria-hidden="true" />
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => setActiveView('levels')}
                              >
                                Choose a maze{' '}
                                <ChevronRight data-icon="inline-end" aria-hidden="true" />
                              </Button>
                            )}
                            {economyConfig.doubleScoreEnabled && adsAvailable && !doubleScoreClaimed && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void triggerSessionAd('DOUBLE_SCORE', 'double-score')}
                              >
                                <Sparkles data-icon="inline-start" aria-hidden="true" /> 2x Score Ad
                              </Button>
                            )}
                            {economyConfig.doubleCoinsEnabled && adsAvailable && !doubleCoinsClaimed && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void triggerSessionAd('DOUBLE_COINS', 'double-coins')}
                              >
                                <Coins data-icon="inline-start" aria-hidden="true" /> 2x Acorns Ad
                              </Button>
                            )}
                            <Button type="button" size="sm" variant="outline" onClick={restartLevel}>
                              <RotateCcw data-icon="inline-start" aria-hidden="true" />{' '}
                              {completion && completion.stars < 3 ? 'Retry for 3★' : 'Replay'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setShowPathReveal(true)}
                            >
                              <Eye data-icon="inline-start" aria-hidden="true" /> Compare 3★ path
                            </Button>
                          </>
                        )}
                      </div>
                    </section>
                  )
                }
              />
            </div>

            {/* Bottom Control Deck (Thumb-Ergonomic on Mobile, Sleek Strip on Desktop) */}
            <div className="arena-controls-deck">
              {isFinished && completion && showPathReveal ? (
                <section className="path-reveal-bar" aria-label="Path comparison">
                  <div className="path-reveal-meta">
                    <span className="path-reveal-summary">
                      <Star aria-hidden="true" />
                      {completion.stars}★ · {game.moves} moves · {game.score.toLocaleString()} pts
                    </span>
                    <div className="path-reveal-legend">
                      <span className="path-legend-chip path-legend-you">
                        <i aria-hidden="true" /> You ({game.moves})
                      </span>
                      <span className="path-legend-chip path-legend-best">
                        <i aria-hidden="true" /> 3★ par (≤{starThresholds.threeStars})
                      </span>
                    </div>
                  </div>
                  <div className="path-reveal-actions">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowPathReveal(false)}
                    >
                      <EyeOff data-icon="inline-start" aria-hidden="true" /> Hide path
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={restartLevel}>
                      <RotateCcw data-icon="inline-start" aria-hidden="true" />{' '}
                      {completion.stars < 3 ? 'Retry 3★' : 'Replay'}
                    </Button>
                    {level.id < unlockedThrough ? (
                      <Button type="button" size="sm" onClick={() => selectLevel(level.id + 1)}>
                        Next <ChevronRight data-icon="inline-end" aria-hidden="true" />
                      </Button>
                    ) : (
                      <Button type="button" size="sm" onClick={() => setActiveView('levels')}>
                        Levels <ChevronRight data-icon="inline-end" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </section>
              ) : (
                <GameControls
                  disabled={movementDisabled}
                  busy={isBusy}
                  canUndo={history.length > 0 || isFailed}
                  canPause={!isFinished && !isFailed}
                  isPaused={isPaused}
                  isFullscreen={isFullscreen}
                  hintDirection={hintDirection}
                  onMove={handleMove}
                  onUndo={handleUndo}
                  onHint={showHint}
                  onPauseToggle={togglePause}
                  onRestart={restartLevel}
                  onFullscreenToggle={toggleFullscreen}
                />
              )}
            </div>
          </div>

          {/* Desktop Docked Sidebar */}
          <aside className="sidebar-column" aria-label="Adventure details">
            {trailGuideContent}
          </aside>

          {/* Mobile / Tablet Slide-Up Guide Drawer */}
          {mobileGuideOpen && (
            <div
              className="mobile-guide-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label="Pip companion and trail guide"
              onClick={() => setMobileGuideOpen(false)}
            >
              <div className="mobile-guide-sheet" onClick={(e) => e.stopPropagation()}>
                <div className="mobile-guide-handle" aria-hidden="true" />
                <div className="mobile-guide-header">
                  <div>
                    <span className="card-kicker">Trail briefing</span>
                    <h2>
                      {levelHeading(level)} · {level.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    className="mobile-guide-close"
                    aria-label="Close trail guide"
                    onClick={() => setMobileGuideOpen(false)}
                  >
                    <X aria-hidden="true" />
                  </button>
                </div>
                <div className="mobile-guide-body">{trailGuideContent}</div>
              </div>
            </div>
          )}
        </main>
      ) : (
        <main className="page-content">
          <section className="page-intro" aria-labelledby="page-title">
            <div>
              <p className="eyebrow">Jungle puzzle adventure</p>
              <h1 id="page-title">{displayViewHeading[activeView]}</h1>
              <p className="page-subtitle">
                Guide the worm through carved timber trails, unlock gates, glide across frost, rescue
                songbirds, and discover the 3★ shortcut to the moonlit portal.
              </p>
            </div>
            <div className="journey-progress">
              <span className="journey-icon">
                <Leaf aria-hidden="true" />
              </span>
              <div>
                <span>Your journey</span>
                <strong>
                  Level {String(Math.min(unlockedThrough, 50)).padStart(2, '0')}{' '}
                  <small>of 50</small>
                </strong>
              </div>
              <div
                className="journey-progress-track"
                aria-label={`${Math.min(unlockedThrough, 50)} of 50 levels unlocked`}
              >
                <span
                  style={{
                    width: `${Math.max(2, Math.min(100, (unlockedThrough / 50) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </section>

          {activeView === 'levels' && (
            <LevelSelect
              levels={LEVELS}
              bonusLevels={BONUS_LEVELS}
              unlockedThrough={unlockedThrough}
              completedLevels={completedLevels}
              levelStats={levelStats}
              onSelect={selectLevel}
              onSelectDaily={() => selectLevel(getDailyChallengeLevel(getDailyChallengeDateKey()).id)}
            />
          )}
          {activeView === 'rewards' && (
            <RewardsView
              config={economyConfig ?? DEFAULT_ECONOMY_CONFIG}
              coins={profile?.coins ?? null}
              signedIn={Boolean(user)}
              adsAvailable={adsAvailable}
              history={rewardHistory}
              onCoinsUpdated={(nextBal) =>
                setProfile((prev) => (prev ? { ...prev, coins: nextBal } : prev))
              }
            />
          )}
          {activeView === 'achievements' && (
            <AchievementsView
              applesCollected={profile?.applesCollected ?? guestApplesCollected}
              completedLevels={Object.keys(completedLevels).length}
              totalStars={
                profile?.totalStars ??
                Object.values(completedLevels).reduce((sum, stars) => sum + stars, 0)
              }
              coins={profile?.coins ?? 0}
              threeStarLevels={threeStarLevels}
              perfectChapters={perfectChapters}
              noUndoClears={Math.max(profile?.noUndoClears ?? 0, guestNoUndoClears)}
              birdsRescued={Math.max(profile?.birdsRescued ?? 0, guestBirdsRescued)}
              signedIn={Boolean(user)}
            />
          )}
          {activeView === 'leaderboard' && <LeaderboardView entries={leaderboard} />}
          {activeView === 'settings' && (
            <SettingsView
              gameName={gameName}
              settings={audioPreferences}
              signedIn={Boolean(user)}
              onChange={changeAudioPreferences}
            />
          )}

          <footer className="page-footer">
            <span>
              <Apple aria-hidden="true" /> {gameName}
            </span>
            <span>Made for curious little adventurers.</span>
            <Link href="/sign-in">
              Account help <ArrowUpRight aria-hidden="true" />
            </Link>
          </footer>
        </main>
      )}

      {mobileAuthOpen && !user && (
        <div
          className="mobile-auth-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-auth-title"
          onClick={() => setMobileAuthOpen(false)}
        >
          <div className="mobile-auth-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-guide-handle" aria-hidden="true" />
            <div className="mobile-guide-header">
              <div>
                <span className="card-kicker">Player account</span>
                <h2 id="mobile-auth-title">Save your trail progress</h2>
              </div>
              <button
                type="button"
                className="mobile-guide-close"
                aria-label="Close account options"
                onClick={() => setMobileAuthOpen(false)}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <p className="mobile-auth-copy">
              Sign in to continue your saved run or create a new account to keep your stars, scores,
              and acorns.
            </p>
            <div className="mobile-auth-actions">
              <Link
                href="/sign-up"
                className="mobile-auth-primary"
                onClick={() => setMobileAuthOpen(false)}
              >
                <UserRound aria-hidden="true" />
                <span>Create new account</span>
                <ArrowUpRight aria-hidden="true" />
              </Link>
              <Link
                href="/sign-in"
                className="mobile-auth-secondary"
                onClick={() => setMobileAuthOpen(false)}
              >
                <span>Sign in to existing account</span>
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
      <RewardedAdModal
        open={adModalState.open}
        placement={adModalState.placement}
        opportunity={adModalState.opportunity}
        verifyUrl={adModalState.verifyUrl}
        onClose={() => setAdModalState((prev) => ({ ...prev, open: false }))}
        onVerified={handleAdVerified}
      />

      <RewardClaimModal
        open={claimModalState.open}
        title={claimModalState.title}
        message={claimModalState.message}
        coinsAwarded={claimModalState.coinsAwarded}
        scoreAwarded={claimModalState.scoreAwarded}
        boosterName={claimModalState.boosterName}
        newBalance={claimModalState.newBalance}
        onClose={() => setClaimModalState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  )
}
