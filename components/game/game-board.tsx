'use client'

import {
  Apple,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bird,
  Box,
  Bug,
  CircleDashed,
  Clock,
  Disc,
  Flame,
  Gift,
  KeyRound,
  LockKeyhole,
  LockOpen,
  Shield,
  Snowflake,
  Sparkles,
  ToggleRight,
  Triangle,
  Wind,
} from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type TouchEventHandler,
} from 'react'
import {
  coordKey,
  DIRECTION_DELTAS,
  getDirectionBetween,
  getForestBugPosition,
  getObstaclePositionAtTurn,
  isGateUnlocked,
  isPortalReady,
  isPressurePlateHeld,
  isTimedSpikeActive,
  type Direction,
  type GameState,
  type MoveEvent,
} from '@/lib/game/engine'
import type { AppleType, Coordinate, GameLevel, WormSkinId } from '@/lib/game/types'
import {
  computeCrawlingWormPoints,
  computeWormRail,
  getContinuousHeadDirection,
  getCrawlWaveParams,
  type Vec2,
} from '@/lib/game/worm-motion'

export type EatBurstInfo = {
  x: number
  y: number
  type: AppleType | 'revive' | 'doubleReward' | 'coin' | 'achievement'
  key: number
}

const WORM_SKIN_PALETTES: Record<
  WormSkinId,
  { outline: string; rim: string; mid: string; sheen: string; feeler: string; pupil: string }
> = {
  emerald: {
    outline: '#0e3b1b',
    rim: '#258e38',
    mid: '#4cd14f',
    sheen: '#86ed5f',
    feeler: '#a6fa68',
    pupil: '#10321a',
  },
  golden: {
    outline: '#5c3906',
    rim: '#c48112',
    mid: '#f3b733',
    sheen: '#fde274',
    feeler: '#fff1a6',
    pupil: '#432804',
  },
  cobalt: {
    outline: '#0d2654',
    rim: '#2359ad',
    mid: '#4993f2',
    sheen: '#8fd0ff',
    feeler: '#bfe6ff',
    pupil: '#0c1f40',
  },
  berry: {
    outline: '#4b0f35',
    rim: '#a6266b',
    mid: '#e64d94',
    sheen: '#ff96c5',
    feeler: '#ffc2df',
    pupil: '#380a26',
  },
  frost: {
    outline: '#0f3642',
    rim: '#278299',
    mid: '#57c9df',
    sheen: '#aef2ff',
    feeler: '#d7f9ff',
    pupil: '#0a2933',
  },
}

type GameBoardProps = {
  level: GameLevel
  state: GameState
  skin?: WormSkinId
  hintDirection?: Direction | null
  showPathReveal?: boolean
  justUndid?: boolean
  justReset?: boolean
  isPaused?: boolean
  lastMoveEvent?: MoveEvent | null
  blockedBumpCount?: number
  eatBurst?: EatBurstInfo | null
  onMove?: (direction: Direction) => void
  onTouchStart?: TouchEventHandler<HTMLDivElement>
  onTouchEnd?: TouchEventHandler<HTMLDivElement>
  resultOverlay?: ReactNode
  pauseOverlay?: ReactNode
}

const hintArrows: Record<Direction, typeof ArrowUp> = {
  up: ArrowUp,
  right: ArrowRight,
  down: ArrowDown,
  left: ArrowLeft,
}

function splitContiguousPaths(points: Coordinate[]): string[] {
  if (!points.length) return []
  const chunks: Coordinate[][] = [[points[0]]]
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]
    const curr = points[i]
    const manhattan = Math.abs(prev.x - curr.x) + Math.abs(prev.y - curr.y)
    if (manhattan > 1) {
      chunks.push([curr])
    } else {
      chunks[chunks.length - 1].push(curr)
    }
  }
  return chunks
    .filter((chunk) => chunk.length > 1)
    .map((chunk) => chunk.map(({ x, y }) => `${x + 0.5},${y + 0.5}`).join(' '))
}

const PORTAL_BURST_PARTICLES = [
  { angle: 12, dist: 1.08, color: '#6ef082', size: 0.088, kind: 'star' as const, delay: 0 },
  { angle: 42, dist: 1.32, color: '#f7df99', size: 0.095, kind: 'orb' as const, delay: 20 },
  { angle: 74, dist: 0.96, color: '#b8a5f7', size: 0.085, kind: 'star' as const, delay: 10 },
  { angle: 104, dist: 1.24, color: '#80e1f5', size: 0.078, kind: 'orb' as const, delay: 35 },
  { angle: 135, dist: 1.04, color: '#fffce3', size: 0.092, kind: 'star' as const, delay: 15 },
  { angle: 168, dist: 1.36, color: '#6ef082', size: 0.082, kind: 'orb' as const, delay: 25 },
  { angle: 198, dist: 0.98, color: '#f7df99', size: 0.088, kind: 'star' as const, delay: 5 },
  { angle: 228, dist: 1.28, color: '#b8a5f7', size: 0.092, kind: 'orb' as const, delay: 30 },
  { angle: 256, dist: 1.12, color: '#80e1f5', size: 0.086, kind: 'star' as const, delay: 12 },
  { angle: 286, dist: 1.34, color: '#fffce3', size: 0.08, kind: 'orb' as const, delay: 22 },
  { angle: 316, dist: 1.02, color: '#6ef082', size: 0.09, kind: 'star' as const, delay: 8 },
  { angle: 344, dist: 1.22, color: '#b8a5f7', size: 0.082, kind: 'orb' as const, delay: 28 },
]

type WormChunkGeometry = {
  bodyPath: string
  midPath: string
  highlightPath: string
  shadowPath: string
  segments: Array<{
    key: string
    x: number
    y: number
    angle: number
    radius: number
  }>
}

function buildSmoothRibbonPath(
  spine: Vec2[],
  radii: number[],
  offsetX = 0,
  offsetY = 0,
): string {
  if (spine.length < 2) return ''

  const left: Vec2[] = []
  const right: Vec2[] = []

  const tangentAt = (idx: number): Vec2 => {
    const prev = spine[Math.max(0, idx - 1)]
    const next = spine[Math.min(spine.length - 1, idx + 1)]
    const dx = next.x - prev.x
    const dy = next.y - prev.y
    const len = Math.hypot(dx, dy) || 1
    return { x: dx / len, y: dy / len }
  }

  for (let i = 0; i < spine.length; i += 1) {
    const t = tangentAt(i)
    const nx = -t.y
    const ny = t.x
    const r = radii[i]
    const cx = spine[i].x + offsetX
    const cy = spine[i].y + offsetY
    left.push({ x: cx + nx * r, y: cy + ny * r })
    right.push({ x: cx - nx * r, y: cy - ny * r })
  }

  const startT = tangentAt(0)
  const startR = radii[0]
  const startCenter = { x: spine[0].x + offsetX, y: spine[0].y + offsetY }
  const startCap: Vec2[] = []
  const startBaseAngle = Math.atan2(-startT.x, startT.y)
  for (let s = 1; s <= 4; s += 1) {
    const a = startBaseAngle - (s / 5) * Math.PI
    startCap.push({
      x: startCenter.x + Math.cos(a) * startR,
      y: startCenter.y + Math.sin(a) * startR,
    })
  }

  const endIdx = spine.length - 1
  const endT = tangentAt(endIdx)
  const endR = radii[endIdx]
  const endCenter = { x: spine[endIdx].x + offsetX, y: spine[endIdx].y + offsetY }
  const endCap: Vec2[] = []
  const endLeftAngle = Math.atan2(endT.x, -endT.y)
  for (let s = 1; s <= 5; s += 1) {
    const a = endLeftAngle - (s / 6) * Math.PI
    endCap.push({
      x: endCenter.x + Math.cos(a) * endR,
      y: endCenter.y + Math.sin(a) * endR,
    })
  }

  const ring = [...left, ...endCap, ...right.reverse(), ...startCap]
  return `${ring
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(3)} ${p.y.toFixed(3)}`)
    .join(' ')} Z`
}

function buildUnifiedWormGeometry(
  points: Vec2[],
  ateRecently: boolean,
  waveAmp = 0,
  wavePhase = 0,
  headLiftY = 0,
): WormChunkGeometry[] {
  if (!points.length) return []

  const chunks: Vec2[][] = [[points[0]]]
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]
    const curr = points[i]
    const manhattan = Math.abs(prev.x - curr.x) + Math.abs(prev.y - curr.y)
    if (manhattan > 1.25) {
      chunks.push([curr])
    } else {
      chunks[chunks.length - 1].push(curr)
    }
  }

  return chunks.map((chunk, chunkIdx) => {
    const isFirstChunk = chunkIdx === 0
    const isLastChunk = chunkIdx === chunks.length - 1

    if (chunk.length === 1) {
      const cx = chunk[0].x + 0.5
      const cy = chunk[0].y + 0.5
      const circle = (r: number, ox = 0, oy = 0) =>
        `M ${(cx + ox - r).toFixed(3)} ${(cy + oy).toFixed(3)} A ${r.toFixed(3)} ${r.toFixed(3)} 0 1 0 ${(cx + ox + r).toFixed(3)} ${(cy + oy).toFixed(3)} A ${r.toFixed(3)} ${r.toFixed(3)} 0 1 0 ${(cx + ox - r).toFixed(3)} ${(cy + oy).toFixed(3)} Z`
      return {
        bodyPath: circle(0.24),
        midPath: circle(0.185, -0.012, -0.018),
        highlightPath: circle(0.085, -0.022, -0.048),
        shadowPath: circle(0.26, 0, 0.045),
        segments: [],
      }
    }

    const centers: Vec2[] = chunk.map((p, idx) => ({
      x: p.x + 0.5,
      y: p.y + 0.5 + (isFirstChunk && idx === 0 ? headLiftY * 0.55 : 0),
    }))

    // Gently extend the final tail tip slightly inside its own tile for a natural taper
    if (isLastChunk && centers.length >= 2) {
      const prev = centers[centers.length - 2]
      const tailPt = centers[centers.length - 1]
      const dx = tailPt.x - prev.x
      const dy = tailPt.y - prev.y
      const len = Math.hypot(dx, dy) || 1
      centers[centers.length - 1] = {
        x: tailPt.x + (dx / len) * 0.08,
        y: tailPt.y + (dy / len) * 0.08,
      }
    }

    // Build smooth rounded-fillet centerline (straight segments remain dead-center; turns curve cleanly)
    const spine: Vec2[] = [centers[0]]
    const fillet = 0.36
    const pushSubdividedSegment = (from: Vec2, to: Vec2) => {
      const dist = Math.hypot(to.x - from.x, to.y - from.y)
      if (dist < 0.004) return
      const steps = Math.max(1, Math.ceil(dist / 0.14))
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps
        spine.push({
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
        })
      }
    }

    let cursor = centers[0]
    for (let i = 1; i < centers.length - 1; i += 1) {
      const prev = centers[i - 1]
      const curr = centers[i]
      const next = centers[i + 1]
      const dxIn = curr.x - prev.x
      const dyIn = curr.y - prev.y
      const dxOut = next.x - curr.x
      const dyOut = next.y - curr.y
      const lenIn = Math.hypot(dxIn, dyIn)
      const lenOut = Math.hypot(dxOut, dyOut)
      if (lenIn < 0.01 || lenOut < 0.01) continue
      const cross = Math.abs((dxIn / lenIn) * (dyOut / lenOut) - (dyIn / lenIn) * (dxOut / lenOut))
      const isStraight = cross < 0.02

      if (isStraight) {
        pushSubdividedSegment(cursor, curr)
        cursor = curr
      } else {
        const f = Math.min(fillet, lenIn * 0.45, lenOut * 0.45)
        const entry = {
          x: curr.x - (dxIn / lenIn) * f,
          y: curr.y - (dyIn / lenIn) * f,
        }
        const exit = {
          x: curr.x + (dxOut / lenOut) * f,
          y: curr.y + (dyOut / lenOut) * f,
        }
        pushSubdividedSegment(cursor, entry)
        const arcSteps = 7
        for (let s = 1; s <= arcSteps; s += 1) {
          const t = s / arcSteps
          const omt = 1 - t
          spine.push({
            x: omt * omt * entry.x + 2 * omt * t * curr.x + t * t * exit.x,
            y: omt * omt * entry.y + 2 * omt * t * curr.y + t * t * exit.y,
          })
        }
        cursor = exit
      }
    }
    pushSubdividedSegment(cursor, centers[centers.length - 1])

    // Compute normalized arc-length parameter u in [0, 1]
    const cumLen: number[] = [0]
    for (let i = 1; i < spine.length; i += 1) {
      cumLen.push(
        cumLen[i - 1] + Math.hypot(spine[i].x - spine[i - 1].x, spine[i].y - spine[i - 1].y),
      )
    }
    const totalLen = cumLen[cumLen.length - 1] || 1

    // Apply subtle organic traveling S-wave undulation during active crawls (zero distortion at rest)
    const animatedSpine =
      waveAmp > 0.0005 && spine.length > 3
        ? spine.map((pt, i) => {
            if (i === 0 || i === spine.length - 1) return pt
            const u = cumLen[i] / totalLen
            const prev = spine[i - 1]
            const next = spine[i + 1]
            const dx = next.x - prev.x
            const dy = next.y - prev.y
            const segLen = Math.hypot(dx, dy) || 1
            const nx = -dy / segLen
            const ny = dx / segLen
            const taper = Math.sin(u * Math.PI)
            const wave = Math.sin(u * Math.PI * 2.5 - wavePhase) * waveAmp * taper
            return { x: pt.x + nx * wave, y: pt.y + ny * wave }
          })
        : spine

    const bodyRadii: number[] = []
    const midRadii: number[] = []
    const highlightRadii: number[] = []
    const shadowRadii: number[] = []

    for (let i = 0; i < animatedSpine.length; i += 1) {
      const u = cumLen[i] / totalLen
      const baseHeadR = isFirstChunk ? 0.275 : 0.24
      let r: number

      if (isLastChunk) {
        if (u < 0.58) {
          r = baseHeadR - (u / 0.58) * 0.028
        } else {
          const tailU = (u - 0.58) / 0.42
          const eased = tailU * tailU * (3 - 2 * tailU)
          r = (baseHeadR - 0.028) * (1 - eased * 0.64)
        }
      } else {
        r = baseHeadR - u * 0.03
      }

      if (ateRecently && isFirstChunk && u > 0.08 && u < 0.46) {
        const bellyWave = Math.sin(((u - 0.08) / 0.38) * Math.PI)
        r += bellyWave * 0.022
      }

      bodyRadii.push(r)
      midRadii.push(Math.max(0.035, r * 0.8))
      highlightRadii.push(Math.max(0.018, r * 0.34))
      shadowRadii.push(r + 0.04)
    }

    // Evenly spaced organic segment bands strictly centered on the smooth spine
    const segments: WormChunkGeometry['segments'] = []
    const spacing = 0.52
    for (let dist = spacing; dist <= totalLen - 0.36; dist += spacing) {
      const idx = cumLen.findIndex((len) => len >= dist)
      if (idx <= 0 || idx >= animatedSpine.length - 1) continue
      const prev = animatedSpine[idx - 1]
      const next = animatedSpine[idx + 1]
      const angle = (Math.atan2(next.y - prev.y, next.x - prev.x) * 180) / Math.PI
      segments.push({
        key: `seg-${chunkIdx}-${dist.toFixed(2)}`,
        x: animatedSpine[idx].x,
        y: animatedSpine[idx].y,
        angle,
        radius: bodyRadii[idx],
      })
    }

    return {
      bodyPath: buildSmoothRibbonPath(animatedSpine, bodyRadii, 0, 0),
      midPath: buildSmoothRibbonPath(animatedSpine, midRadii, -0.014, -0.02),
      highlightPath: buildSmoothRibbonPath(animatedSpine, highlightRadii, -0.022, -0.048),
      shadowPath: buildSmoothRibbonPath(animatedSpine, shadowRadii, 0, 0.042),
      segments,
    }
  })
}

export function GameBoard({
  level,
  state,
  skin = 'emerald',
  hintDirection = null,
  showPathReveal = false,
  justUndid = false,
  justReset = false,
  isPaused = false,
  lastMoveEvent = null,
  blockedBumpCount = 0,
  eatBurst = null,
  onMove,
  onTouchStart,
  onTouchEnd,
  resultOverlay,
  pauseOverlay,
}: GameBoardProps) {
  const skinPalette = WORM_SKIN_PALETTES[skin] ?? WORM_SKIN_PALETTES.emerald
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [frameWidthPx, setFrameWidthPx] = useState<number | null>(null)

  const prevSnapRef = useRef<{
    levelId: number
    moves: number
    worm: Coordinate[]
    routeLen: number
  } | null>(null)
  const crawlActiveRef = useRef(false)
  const [crawlFrame, setCrawlFrame] = useState<{
    points: Vec2[]
    waveAmp: number
    wavePhase: number
    headBobY: number
  } | null>(null)

  useLayoutEffect(() => {
    const prev = prevSnapRef.current
    const currRouteLen = state.routeTaken?.length ?? 0
    prevSnapRef.current = {
      levelId: level.id,
      moves: state.moves,
      worm: state.worm,
      routeLen: currRouteLen,
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (
      !prev ||
      prev.levelId !== level.id ||
      state.moves <= prev.moves ||
      justUndid ||
      justReset ||
      isPaused ||
      lastMoveEvent === 'teleport' ||
      prefersReducedMotion
    ) {
      if (crawlActiveRef.current) {
        crawlActiveRef.current = false
        setCrawlFrame(null)
      }
      return
    }

    const railData = computeWormRail(prev.worm, prev.routeLen, state.worm, state.routeTaken)
    if (!railData) {
      if (crawlActiveRef.current) {
        crawlActiveRef.current = false
        setCrawlFrame(null)
      }
      return
    }

    const durationMs = lastMoveEvent === 'ice' ? 255 : 185
    const startTime = performance.now()
    let rafId = 0
    crawlActiveRef.current = true

    // Synchronous initial frame (t = 0) before paint prevents any 1-frame snap/flicker
    const initialWave = getCrawlWaveParams(0, railData.travelDist)
    setCrawlFrame({
      points: computeCrawlingWormPoints(railData, 0),
      ...initialWave,
    })

    const tick = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(1, elapsed / durationMs)
      if (progress >= 1) {
        crawlActiveRef.current = false
        setCrawlFrame(null)
        return
      }
      const wave = getCrawlWaveParams(progress, railData.travelDist)
      setCrawlFrame({
        points: computeCrawlingWormPoints(railData, progress),
        ...wave,
      })
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [level.id, state.moves, state.worm, state.routeTaken, justUndid, justReset, isPaused, lastMoveEvent])

  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const updateSize = () => {
      const availW = el.clientWidth
      const availH = el.clientHeight
      if (availW <= 0 || availH <= 0) return

      // Account for board-frame padding + border (~20px total horizontal/vertical chrome)
      const chrome = 18
      const maxInnerW = Math.max(120, availW - chrome)
      const maxInnerH = Math.max(100, availH - chrome)
      const aspect = level.grid.columns / level.grid.rows

      const innerW = Math.min(maxInnerW, maxInnerH * aspect)
      const targetFrameW = Math.floor(innerW + chrome)
      setFrameWidthPx((prev) => (prev === targetFrameW ? prev : targetFrameW))
    }

    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    window.addEventListener('resize', updateSize)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateSize)
    }
  }, [level.grid.columns, level.grid.rows])

  const wormPositions = new Map(state.worm.map((segment, index) => [coordKey(segment), index]))
  const applePositions = new Map(state.remainingApples.map((apple) => [coordKey(apple), apple]))
  const wallPositions = new Set(
    level.obstacles.filter((obstacle) => obstacle.type === 'wall').map(coordKey),
  )
  const crackedSet = new Set(state.crackedTiles ?? [])
  const collapsedSet = new Set(state.collapsedTiles ?? [])
  const collectedKeySet = new Set(state.collectedKeys ?? [])
  const rescuedBirdSet = new Set(state.rescuedBirds ?? [])
  const pushBlockSet = new Set((state.pushBlocks ?? []).map(coordKey))
  const removedObstacleSet = new Set(state.removedObstacles ?? [])

  const obstaclePositions = new Map<string, GameLevel['obstacles'][number]>()
  const nextBirdPositions = new Set<string>()

  for (const obstacle of level.obstacles) {
    if (obstacle.type === 'pushBlock' || removedObstacleSet.has(coordKey(obstacle))) continue
    const currentPos = getObstaclePositionAtTurn(obstacle, state.moves)
    obstaclePositions.set(coordKey(currentPos), obstacle)
    if (obstacle.type === 'moving' && obstacle.path && obstacle.path.length > 1) {
      const nextPos = getObstaclePositionAtTurn(obstacle, state.moves + 1)
      if (nextPos.x !== currentPos.x || nextPos.y !== currentPos.y) {
        nextBirdPositions.add(coordKey(nextPos))
      }
    }
  }

  const remainingApplePositions = new Set(state.remainingApples.map(coordKey))
  const bestRoutePositions = new Set(level.solutionPath.map(coordKey))
  const alternateRoutePositions = new Set(level.alternatePath.map(coordKey))
  const beetlePosition = getForestBugPosition(level)

  const portalReady = isPortalReady(level, state)
  const remainingGoalApples = state.remainingApples.filter((a) => a.type !== 'golden').length
  const remainingBirds = Math.max(0, level.requiredBirds - rescuedBirdSet.size)
  const remainingToUnlock = remainingGoalApples + remainingBirds

  const head = state.worm[0]
  const neck = state.worm[1]
  const rawHeadDir = neck ? getDirectionBetween(neck, head) : 'right'
  const headDirection: Direction = rawHeadDir ?? 'right'

  const isFailed = state.status === 'failed'
  const isCompleted = state.status === 'completed'
  const nearestApple = state.remainingApples.find(
    (apple) => Math.abs(apple.x - head.x) + Math.abs(apple.y - head.y) === 1,
  )
  const isNearApple = Boolean(!isFailed && !isCompleted && nearestApple)

  const isNearDanger =
    !isFailed &&
    !isCompleted &&
    !isNearApple &&
    ([
      { x: head.x + 1, y: head.y },
      { x: head.x - 1, y: head.y },
      { x: head.x, y: head.y + 1 },
      { x: head.x, y: head.y - 1 },
    ].some((adj) => {
      const key = coordKey(adj)
      if (collapsedSet.has(key)) return true
      if (beetlePosition && beetlePosition.x === adj.x && beetlePosition.y === adj.y) return true
      const obs = obstaclePositions.get(key)
      if (!obs) return false
      if (obs.type === 'pit' || obs.type === 'moving') return true
      if (obs.type === 'spike' && isTimedSpikeActive(obs, state.moves + 1)) return true
      return false
    }) ||
      nextBirdPositions.has(coordKey(head)))

  const ateRecently = Boolean(state.lastComboPoints && state.lastComboPoints > 0)
  const activeWormPoints: Vec2[] = crawlFrame ? crawlFrame.points : state.worm
  const displayHead = activeWormPoints[0] ?? head
  const activeHeadDirection = crawlFrame
    ? getContinuousHeadDirection(activeWormPoints, headDirection)
    : headDirection

  const wormChunks = useMemo(
    () =>
      buildUnifiedWormGeometry(
        activeWormPoints,
        ateRecently,
        crawlFrame?.waveAmp ?? 0,
        crawlFrame?.wavePhase ?? 0,
        crawlFrame?.headBobY ?? 0,
      ),
    [activeWormPoints, ateRecently, crawlFrame],
  )

  const hx = displayHead.x + 0.5
  const hy = displayHead.y + 0.5 + (crawlFrame?.headBobY ?? 0)
  const headMoveClass = ateRecently
    ? 'worm-head-ate-pop'
    : !crawlFrame && !isFailed
      ? 'worm-head-idle'
      : ''

  // Pupil look offset toward nearest apple or travel direction
  const lookDx = nearestApple
    ? Math.sign(nearestApple.x - head.x) * 0.022
    : activeHeadDirection === 'right'
      ? 0.018
      : activeHeadDirection === 'left'
        ? -0.018
        : 0
  const lookDy = nearestApple
    ? Math.sign(nearestApple.y - head.y) * 0.022
    : activeHeadDirection === 'down'
      ? 0.018
      : activeHeadDirection === 'up'
        ? -0.018
        : 0

  const isWallAt = (cx: number, cy: number) =>
    cx < 0 ||
    cx >= level.grid.columns ||
    cy < 0 ||
    cy >= level.grid.rows ||
    wallPositions.has(`${cx},${cy}`)

  const optimalRevealPolylines = showPathReveal ? splitContiguousPaths(level.solutionPath) : []
  const playerRevealPolylines =
    showPathReveal && state.routeTaken?.length ? splitContiguousPaths(state.routeTaken) : []

  const headDelta = DIRECTION_DELTAS[activeHeadDirection]
  const shouldBump = lastMoveEvent === 'blocked' && blockedBumpCount > 0
  const rigKey = shouldBump ? `bump-${blockedBumpCount}` : 'worm-rig'
  const rigClassName = ['worm-rig', shouldBump ? 'worm-rig-blocked' : ''].filter(Boolean).join(' ')
  const rigStyle: CSSProperties = {
    ['--bump-x' as string]: `${(headDelta.x * 0.1).toFixed(3)}px`,
    ['--bump-y' as string]: `${(headDelta.y * 0.1).toFixed(3)}px`,
  }

  const frameStyle: CSSProperties = {
    ['--board-cols' as string]: level.grid.columns,
    ['--board-rows' as string]: level.grid.rows,
    ...(frameWidthPx ? { width: `${frameWidthPx}px` } : {}),
  }

  return (
    <div ref={stageRef} className="board-stage">
      <div
        className={`board-frame ${justUndid ? 'board-rewind' : ''} ${justReset ? 'board-reset-pulse' : ''} ${isPaused ? 'board-frame-paused' : ''}`}
        style={frameStyle}
      >
        <span className="board-corner-pin pin-tl" aria-hidden="true" />
        <span className="board-corner-pin pin-tr" aria-hidden="true" />
        <span className="board-corner-pin pin-bl" aria-hidden="true" />
        <span className="board-corner-pin pin-br" aria-hidden="true" />

        <div className="grove-ambient-particles" aria-hidden="true">
          <span className="grove-leaf-mote mote-1" />
          <span className="grove-leaf-mote mote-2" />
          <span className="grove-leaf-mote mote-3" />
          <span className="grove-firefly mote-4" />
          <span className="grove-firefly mote-5" />
        </div>

        {isCompleted && (
          <div className="board-confetti-burst" aria-hidden="true">
            {Array.from({ length: 14 }, (_, idx) => (
              <span key={idx} className={`confetti-piece confetti-${idx % 4}`} />
            ))}
          </div>
        )}

        <div
          className={`game-board ${isFailed ? `game-board-failed game-board-failed-${state.failureCause ?? 'unknown'}` : ''} ${isCompleted ? 'game-board-completed' : ''}`}
          role="grid"
          aria-label={`Level ${String(level.id).padStart(2, '0')} game board, ${level.grid.columns} columns by ${level.grid.rows} rows`}
          style={{
            gridTemplateColumns: `repeat(${level.grid.columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${level.grid.rows}, minmax(0, 1fr))`,
          }}
          onTouchStart={isPaused ? undefined : onTouchStart}
          onTouchEnd={isPaused ? undefined : onTouchEnd}
        >
          {Array.from({ length: level.grid.rows * level.grid.columns }, (_, index) => {
            const x = index % level.grid.columns
            const y = Math.floor(index / level.grid.columns)
            const key = `${x},${y}`
            const wormIndex = wormPositions.get(key)
            const apple = applePositions.get(key)
            const obstacle = obstaclePositions.get(key)
            const isHead = wormIndex === 0
            const isWorm = wormIndex !== undefined
            const isPortal = level.portal.x === x && level.portal.y === y
            const isBestRoute = bestRoutePositions.has(key)
            const isAlternateRoute = alternateRoutePositions.has(key) && !isBestRoute
            const hasApple = remainingApplePositions.has(key)
            const hasBeetle = Boolean(beetlePosition && beetlePosition.x === x && beetlePosition.y === y)
            const isBirdNextTarget = nextBirdPositions.has(key)
            const adjacentDir = getDirectionBetween(head, { x, y })
            const canClickMove = Boolean(
              adjacentDir &&
                onMove &&
                !isPaused &&
                !isFailed &&
                !isCompleted &&
                obstacle?.type !== 'wall',
            )
            const isHintTile = Boolean(hintDirection && adjacentDir === hintDirection)
            const HintIcon = isHintTile && hintDirection ? hintArrows[hintDirection] : null
            const PreviewIcon = adjacentDir ? hintArrows[adjacentDir] : null

            const gateUnlocked =
              obstacle?.type === 'gate' ? isGateUnlocked(level, state, obstacle) : false
            const keyCollected =
              obstacle?.type === 'key' && obstacle.keyId
                ? collectedKeySet.has(obstacle.keyId)
                : false
            const birdRescued =
              obstacle?.type === 'trappedBird' && obstacle.birdId
                ? rescuedBirdSet.has(obstacle.birdId)
                : false
            const isFragileCracked = obstacle?.type === 'fragile' && crackedSet.has(key)
            const isFragileCollapsed = obstacle?.type === 'fragile' && collapsedSet.has(key)
            const timedSpikeNextActive =
              obstacle?.type === 'spike' ? isTimedSpikeActive(obstacle, state.moves + 1) : false
            const isTimedSpike = obstacle?.type === 'spike' && Boolean(obstacle.period && obstacle.period > 1)

            let wallCornerStyle: CSSProperties | undefined
            if (obstacle?.type === 'wall') {
              const top = isWallAt(x, y - 1)
              const right = isWallAt(x + 1, y)
              const bottom = isWallAt(x, y + 1)
              const left = isWallAt(x - 1, y)
              const r = '10px'
              wallCornerStyle = {
                borderTopLeftRadius: !top && !left ? r : '2px',
                borderTopRightRadius: !top && !right ? r : '2px',
                borderBottomRightRadius: !bottom && !right ? r : '2px',
                borderBottomLeftRadius: !bottom && !left ? r : '2px',
              }
            }

            const hasPushBlock = pushBlockSet.has(key)
            const plateHeld =
              obstacle?.type === 'pressurePlate'
                ? isPressurePlateHeld(level, state, obstacle.keyId ?? 'amber-key')
                : false

            return (
              <div
                key={key}
                role="gridcell"
                aria-rowindex={y + 1}
                aria-colindex={x + 1}
                style={wallCornerStyle}
                onClick={() => {
                  if (canClickMove && adjacentDir) onMove?.(adjacentDir)
                }}
                aria-label={[
                  `Row ${y + 1}, column ${x + 1}`,
                  !obstacle ? 'walkable trail' : '',
                  isBestRoute ? 'optimal trail' : isAlternateRoute ? 'detour trail' : '',
                  isHead ? 'worm head' : isWorm ? 'worm body' : '',
                  hasApple ? `${apple?.type ?? 'normal'} apple` : '',
                  hasPushBlock ? 'movable timber crate' : '',
                  isPortal ? (portalReady ? 'open exit portal' : 'sealed exit portal') : '',
                  obstacle?.type === 'moving'
                    ? 'swooping hawk hazard'
                    : obstacle?.type === 'wall'
                      ? 'wooden maze wall'
                      : obstacle?.type === 'gate'
                        ? gateUnlocked
                          ? 'open gate'
                          : 'locked gate'
                        : obstacle?.type === 'key' && !keyCollected
                          ? `${obstacle.color ?? 'amber'} key`
                          : obstacle?.type === 'switch'
                            ? 'gate switch lever'
                            : obstacle?.type === 'pressurePlate'
                              ? 'pressure plate'
                              : obstacle?.type === 'oneWay'
                                ? `one way wind arch ${obstacle.allowedDirection ?? 'right'}`
                                : obstacle?.type === 'teleport'
                                  ? 'paired warp stone'
                                  : obstacle?.type === 'ice'
                                    ? 'frost slide tile'
                                    : obstacle?.type === 'fragile'
                                      ? isFragileCollapsed
                                        ? 'collapsed plank hollow'
                                        : isFragileCracked
                                          ? 'cracked fragile plank'
                                          : 'fragile plank bridge'
                                      : obstacle?.type === 'trappedBird'
                                        ? birdRescued
                                          ? 'freed bird nest'
                                          : 'caged bird friend, step here to rescue'
                                        : obstacle?.type === 'spike'
                                          ? isTimedSpike
                                            ? timedSpikeNextActive
                                              ? 'active pulsing bramble'
                                              : 'retracted pulsing bramble'
                                            : 'bramble spike'
                                          : obstacle?.type
                                            ? `${obstacle.type} obstacle`
                                            : '',
                  hasBeetle ? 'beetle hazard, avoid touching' : '',
                ]
                  .filter(Boolean)
                  .join(', ')}
                className={[
                  'game-tile',
                  (x + y) % 2 === 0 ? 'tile-even' : 'tile-odd',
                  obstacle ? `tile-obstacle tile-${obstacle.type}` : 'tile-walkable',
                  obstacle?.type === 'gate' && gateUnlocked ? 'tile-gate-open' : '',
                  obstacle?.type === 'gate' && obstacle.color ? `tile-gate-${obstacle.color}` : '',
                  obstacle?.type === 'key' && keyCollected ? 'tile-key-collected' : '',
                  obstacle?.type === 'spike' && isTimedSpike && !timedSpikeNextActive
                    ? 'tile-spike-dormant'
                    : '',
                  isFragileCracked ? 'tile-fragile-cracked' : '',
                  isFragileCollapsed ? 'tile-fragile-collapsed' : '',
                  obstacle?.type === 'trappedBird' && birdRescued ? 'tile-bird-freed' : '',
                  isBestRoute ? 'tile-best-route' : '',
                  isAlternateRoute ? 'tile-alternate-route' : '',
                  isWorm ? (isHead ? 'tile-worm-head' : 'tile-worm-body') : '',
                  isPortal
                    ? portalReady
                      ? 'tile-portal tile-portal-ready'
                      : 'tile-portal tile-portal-sealed'
                    : '',
                  hasApple ? 'tile-apple' : '',
                  hasBeetle ? 'tile-beetle' : '',
                  isBirdNextTarget ? 'tile-bird-target' : '',
                  canClickMove ? 'tile-clickable-step' : '',
                  isHintTile ? 'tile-hint-target' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {hasApple && apple && (
                  <span
                    className={`apple-token ${
                      apple.type === 'golden'
                        ? 'apple-golden'
                        : apple.type === 'time'
                          ? 'apple-time'
                          : apple.type === 'mystery'
                            ? 'apple-mystery'
                            : apple.type === 'mega'
                              ? 'apple-mega'
                              : ''
                    }`}
                    aria-hidden="true"
                  >
                    <span className="apple-gloss" />
                    {apple.type === 'time' ? (
                      <Clock />
                    ) : apple.type === 'mystery' ? (
                      <Gift />
                    ) : apple.type === 'mega' ? (
                      <Flame />
                    ) : (
                      <Apple />
                    )}
                    {apple.type === 'golden' && <Sparkles className="apple-sparkle" />}
                  </span>
                )}

                {isPortal && (
                  <span
                    className={`portal-token ${portalReady ? 'portal-ready' : 'portal-sealed'}`}
                    aria-hidden="true"
                  >
                    <span className="portal-outer-halo" />
                    <CircleDashed />
                    <span className="portal-core" />
                    {!portalReady && remainingToUnlock > 0 && (
                      <span className="portal-lock-count">{remainingToUnlock}</span>
                    )}
                  </span>
                )}

                {obstacle?.type === 'wall' && <span className="maze-wall-grain" aria-hidden="true" />}

                {obstacle?.type === 'ice' && (
                  <span className="ice-tile-surface" aria-hidden="true">
                    <span className="ice-glint" />
                    <Snowflake className="ice-flake-icon" />
                  </span>
                )}

                {obstacle?.type === 'fragile' && (
                  <span
                    className={`fragile-plank ${isFragileCollapsed ? 'fragile-collapsed' : isFragileCracked ? 'fragile-cracked' : ''}`}
                    aria-hidden="true"
                  >
                    {!isFragileCollapsed && <span className="fragile-fissure" />}
                  </span>
                )}

                {obstacle?.type === 'teleport' && (
                  <span
                    className={`teleport-pad ${obstacle.pairId === 'warp-2' ? 'teleport-pad-b' : 'teleport-pad-a'}`}
                    aria-hidden="true"
                  >
                    <CircleDashed className="teleport-ring" />
                    <span className="teleport-inner-ring" />
                    <span className="teleport-label">
                      {obstacle.pairId === 'warp-2' ? 'B' : 'A'}
                    </span>
                  </span>
                )}

                {obstacle?.type === 'key' && !keyCollected && (
                  <span className={`key-token key-${obstacle.color ?? 'amber'}`} aria-hidden="true">
                    <KeyRound />
                  </span>
                )}

                {obstacle?.type === 'trappedBird' && (
                  <span
                    className={`caged-bird-token ${birdRescued ? 'caged-bird-freed' : ''}`}
                    aria-hidden="true"
                  >
                    <Bird className="caged-bird-icon" />
                    {!birdRescued && <span className="bird-cage-bars" />}
                  </span>
                )}

                {obstacle?.type === 'spike' && (
                  <span
                    className={`spike-cluster ${isTimedSpike && !timedSpikeNextActive ? 'spike-retracted' : ''}`}
                    aria-hidden="true"
                  >
                    <Triangle className="obstacle-spike-side spike-side-left" />
                    <Triangle className="obstacle-spike-side spike-side-right" />
                    <Triangle className="obstacle-icon obstacle-spike-icon" />
                    {isTimedSpike && <span className="spike-pulse-dot" />}
                  </span>
                )}

                {obstacle?.type === 'pit' && <span className="pit-token" aria-hidden="true" />}

                {obstacle?.type === 'gate' &&
                  (gateUnlocked ? (
                    <span className="gate-open-token" aria-hidden="true">
                      <LockOpen className="obstacle-icon obstacle-gate-open-icon" />
                    </span>
                  ) : (
                    <span
                      className={`gate-locked-token ${obstacle.color ? `gate-locked-${obstacle.color}` : ''}`}
                      aria-hidden="true"
                    >
                      <span className="gate-bars" />
                      <LockKeyhole className="obstacle-icon obstacle-gate-icon" />
                    </span>
                  ))}

                {obstacle?.type === 'moving' && (
                  <span className="bird-token" aria-hidden="true">
                    <Bird className="obstacle-icon obstacle-moving-icon" />
                  </span>
                )}

                {obstacle?.type === 'switch' && (
                  <span
                    className={`key-token ${collectedKeySet.has(obstacle.keyId ?? '') ? 'opacity-35' : ''}`}
                    aria-hidden="true"
                    title="Gate switch lever"
                  >
                    <ToggleRight />
                  </span>
                )}

                {obstacle?.type === 'pressurePlate' && (
                  <span
                    className={`flex items-center justify-center rounded-md border px-1 py-0.5 ${
                      plateHeld
                        ? 'border-amber-300 bg-amber-400/30 text-amber-200'
                        : 'border-amber-700/60 bg-amber-950/50 text-amber-400/75'
                    }`}
                    aria-hidden="true"
                    title="Pressure pad"
                  >
                    <Disc className="h-4 w-4" />
                  </span>
                )}

                {obstacle?.type === 'oneWay' && (
                  <span
                    className="flex items-center justify-center rounded-md border border-sky-400/45 bg-sky-500/20 text-sky-200"
                    aria-hidden="true"
                    title={`One-way wind (${obstacle.allowedDirection ?? 'right'})`}
                  >
                    {obstacle.allowedDirection === 'left' ? (
                      <ArrowLeft className="h-4 w-4" />
                    ) : obstacle.allowedDirection === 'up' ? (
                      <ArrowUp className="h-4 w-4" />
                    ) : obstacle.allowedDirection === 'down' ? (
                      <ArrowDown className="h-4 w-4" />
                    ) : (
                      <Wind className="h-4 w-4" />
                    )}
                  </span>
                )}

                {hasPushBlock && (
                  <span
                    className="flex h-[74%] w-[74%] items-center justify-center rounded-lg border border-amber-300/60 bg-gradient-to-br from-amber-700 to-amber-950 text-amber-100 shadow-md"
                    aria-hidden="true"
                    title="Pushable timber crate"
                  >
                    <Box className="h-4 w-4" />
                  </span>
                )}

                {isHead && Boolean(state.shieldCharges && state.shieldCharges > 0) && (
                  <span
                    className="pointer-events-none absolute right-0.5 top-0.5 z-20 rounded-full bg-sky-500/80 p-0.5 text-white shadow"
                    aria-hidden="true"
                    title="Safe Move Shield active"
                  >
                    <Shield className="h-3 w-3" />
                  </span>
                )}

                {isBirdNextTarget && !obstacle && (
                  <span
                    className="bird-next-marker"
                    aria-hidden="true"
                    title="Bird swoops here next move"
                  />
                )}

                {hasBeetle && (
                  <span className="beetle-token" aria-hidden="true">
                    <Bug className="wildlife-beetle" />
                  </span>
                )}

                {canClickMove && !isHintTile && PreviewIcon && (
                  <span className="board-step-preview" aria-hidden="true">
                    <PreviewIcon />
                  </span>
                )}

                {HintIcon && (
                  <span className="board-hint-marker" aria-hidden="true">
                    <HintIcon />
                  </span>
                )}
              </div>
            )
          })}

          {/* Unified Seamless SVG Worm + Ghost Optimal Trail */}
          <svg
            className={`worm-path-overlay ${isFailed && state.failureCause === 'tail' ? 'worm-path-tail-bitten' : ''}`}
            aria-hidden="true"
            viewBox={`0 0 ${level.grid.columns} ${level.grid.rows}`}
            preserveAspectRatio="none"
          >
            <defs>
              <radialGradient id="worm-head-fill" cx="38%" cy="30%" r="72%">
                <stop offset="0%" stopColor={skinPalette.sheen} />
                <stop offset="56%" stopColor={skinPalette.mid} />
                <stop offset="100%" stopColor={skinPalette.rim} />
              </radialGradient>
            </defs>

            {showPathReveal && (
              <g className="ghost-path-reveal">
                {playerRevealPolylines.map((pts, idx) => (
                  <polyline key={`player-${idx}`} className="ghost-player-trail" points={pts} />
                ))}
                {optimalRevealPolylines.map((pts, idx) => (
                  <polyline key={`opt-${idx}`} className="ghost-optimal-trail" points={pts} />
                ))}
              </g>
            )}

            {/* Unified Worm Character Rig (Shadow + Seamless Body + Head Glide Together) */}
            <g key={rigKey} className={rigClassName} style={rigStyle}>
              {/* Grounded ambient contact shadow under entire unified worm */}
              <g opacity="0.28">
                {wormChunks.map((chunk, idx) => (
                  <path key={`worm-drop-${idx}`} d={chunk.shadowPath} fill="#071d0e" />
                ))}
                <circle cx={hx} cy={hy + 0.045} r="0.34" fill="#071d0e" />
              </g>

              {/* Unified Continuous Worm Body + Tapered Tail (One Seamless Skin) */}
              {wormChunks.map((chunk, idx) => (
                <g key={`worm-chunk-${idx}`} className="worm-unified-body">
                  {/* Crisp outer contour matching head outline */}
                  <path
                    d={chunk.bodyPath}
                    fill={skinPalette.outline}
                    stroke={skinPalette.outline}
                    strokeWidth={0.118}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {/* Shaded lower/belly rim */}
                  <path d={chunk.bodyPath} fill={skinPalette.rim} />
                  {/* Unified midtone skin */}
                  <path d={chunk.midPath} fill={skinPalette.mid} />
                  {/* Continuous sunlit dorsal crown sheen */}
                  <path d={chunk.highlightPath} fill={skinPalette.sheen} opacity="0.88" />
                  {/* Clean centered organic segment creases & soft dorsal sheen spots */}
                  {chunk.segments.map((seg, sIdx) => (
                    <g
                      key={seg.key}
                      className="worm-body-segment"
                      style={{ animationDelay: `${-sIdx * 0.14}s` }}
                      transform={`translate(${seg.x.toFixed(3)}, ${seg.y.toFixed(3)}) rotate(${seg.angle.toFixed(1)})`}
                    >
                      <path
                        d={`M -0.02 ${(-seg.radius * 0.72).toFixed(3)} Q 0.04 0 -0.02 ${(seg.radius * 0.72).toFixed(3)}`}
                        fill="none"
                        stroke="rgba(14, 68, 28, 0.22)"
                        strokeWidth="0.024"
                        strokeLinecap="round"
                      />
                      <ellipse
                        cx="0"
                        cy={(-seg.radius * 0.34).toFixed(3)}
                        rx={(seg.radius * 0.42).toFixed(3)}
                        ry={(seg.radius * 0.16).toFixed(3)}
                        fill="rgba(255, 255, 255, 0.36)"
                      />
                    </g>
                  ))}
                </g>
              ))}

              {/* Sculpted Expressive Worm Head (Matching Skin, Proportions & Outline) */}
              <g transform={`translate(${hx.toFixed(3)}, ${hy.toFixed(3)})`}>
                <g
                  key={`head-${ateRecently ? `ate-${state.moves}` : 'live'}`}
                  className={`worm-svg-head ${headMoveClass}`}
                >
                {activeHeadDirection === 'up' || activeHeadDirection === 'down' ? (
                  <g transform={activeHeadDirection === 'down' ? 'scale(1, -1)' : undefined}>
                    {/* Cute bouncy crown feelers */}
                    <g className="worm-feeler-group">
                      <path
                        d="M -0.14 -0.30 Q -0.19 -0.40 -0.10 -0.41 M 0.14 -0.30 Q 0.19 -0.40 0.10 -0.41"
                        fill="none"
                        stroke={skinPalette.outline}
                        strokeWidth="0.042"
                        strokeLinecap="round"
                      />
                      <circle cx="-0.10" cy="-0.41" r="0.044" fill={skinPalette.feeler} stroke={skinPalette.outline} strokeWidth="0.025" />
                      <circle cx="0.10" cy="-0.41" r="0.044" fill={skinPalette.feeler} stroke={skinPalette.outline} strokeWidth="0.025" />
                    </g>

                    <ellipse
                      cx="0"
                      cy="0"
                      rx="0.355"
                      ry="0.34"
                      fill="url(#worm-head-fill)"
                      stroke={skinPalette.outline}
                      strokeWidth="0.059"
                    />
                    <ellipse
                      cx="-0.08"
                      cy="-0.17"
                      rx="0.135"
                      ry="0.048"
                      fill="rgba(226, 255, 170, 0.56)"
                    />

                    {isFailed ? (
                      <>
                        <path
                          d="M -0.19 -0.13 L -0.08 -0.02 M -0.08 -0.13 L -0.19 -0.02"
                          stroke="#0e3b1b"
                          strokeWidth="0.042"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 0.08 -0.13 L 0.19 -0.02 M 0.19 -0.13 L 0.08 -0.02"
                          stroke="#0e3b1b"
                          strokeWidth="0.042"
                          strokeLinecap="round"
                        />
                      </>
                    ) : isCompleted || ateRecently ? (
                      <>
                        <path
                          d="M -0.20 -0.07 Q -0.13 -0.17 -0.06 -0.07"
                          fill="none"
                          stroke="#0e3b1b"
                          strokeWidth="0.044"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 0.06 -0.07 Q 0.13 -0.17 0.20 -0.07"
                          fill="none"
                          stroke="#0e3b1b"
                          strokeWidth="0.044"
                          strokeLinecap="round"
                        />
                      </>
                    ) : (
                      <g className="worm-eye-blink">
                        <circle
                          cx="-0.135"
                          cy="-0.085"
                          r={isNearApple || isNearDanger ? 0.108 : 0.095}
                          fill="#fffef8"
                          stroke="#0e3b1b"
                          strokeWidth="0.032"
                        />
                        <circle
                          cx="0.135"
                          cy="-0.085"
                          r={isNearApple || isNearDanger ? 0.108 : 0.095}
                          fill="#fffef8"
                          stroke="#0e3b1b"
                          strokeWidth="0.032"
                        />
                        <circle
                          cx={-0.135 + lookDx}
                          cy={-0.098 + (activeHeadDirection === 'down' ? -lookDy : lookDy)}
                          r={isNearDanger ? 0.038 : 0.052}
                          fill="#10321a"
                        />
                        <circle
                          cx={0.135 + lookDx}
                          cy={-0.098 + (activeHeadDirection === 'down' ? -lookDy : lookDy)}
                          r={isNearDanger ? 0.038 : 0.052}
                          fill="#10321a"
                        />
                        <circle
                          cx={-0.152 + lookDx}
                          cy={-0.122 + (activeHeadDirection === 'down' ? -lookDy : lookDy)}
                          r="0.022"
                          fill="#ffffff"
                        />
                        <circle
                          cx={0.118 + lookDx}
                          cy={-0.122 + (activeHeadDirection === 'down' ? -lookDy : lookDy)}
                          r="0.022"
                          fill="#ffffff"
                        />
                        <circle
                          cx={-0.118 + lookDx}
                          cy={-0.082 + (activeHeadDirection === 'down' ? -lookDy : lookDy)}
                          r="0.01"
                          fill="#ffffff"
                        />
                        <circle
                          cx={0.152 + lookDx}
                          cy={-0.082 + (activeHeadDirection === 'down' ? -lookDy : lookDy)}
                          r="0.01"
                          fill="#ffffff"
                        />
                        {isNearDanger && (
                          <>
                            <path d="M -0.21 -0.205 L -0.07 -0.175" stroke="#0e3b1b" strokeWidth="0.03" strokeLinecap="round" />
                            <path d="M 0.21 -0.205 L 0.07 -0.175" stroke="#0e3b1b" strokeWidth="0.03" strokeLinecap="round" />
                          </>
                        )}
                      </g>
                    )}

                    <circle cx="-0.22" cy="0.068" r="0.054" fill="rgba(255, 126, 104, 0.56)" />
                    <circle cx="0.22" cy="0.068" r="0.054" fill="rgba(255, 126, 104, 0.56)" />

                    {isFailed || isNearDanger ? (
                      <path
                        d="M -0.085 0.15 Q 0 0.085 0.085 0.15"
                        fill="none"
                        stroke="#0e3b1b"
                        strokeWidth="0.038"
                        strokeLinecap="round"
                      />
                    ) : isNearApple ? (
                      <>
                        <ellipse
                          cx="0"
                          cy="0.11"
                          rx="0.076"
                          ry="0.062"
                          fill="#8f201b"
                          stroke="#0e3b1b"
                          strokeWidth="0.026"
                        />
                        <ellipse cx="0" cy="0.135" rx="0.044" ry="0.022" fill="#ff8f82" />
                      </>
                    ) : (
                      <path
                        d="M -0.095 0.088 Q 0 0.17 0.095 0.088"
                        fill="none"
                        stroke="#0e3b1b"
                        strokeWidth="0.038"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                ) : (
                  <g transform={activeHeadDirection === 'left' ? 'scale(-1, 1)' : undefined}>
                    {/* Cute crown feelers */}
                    <g className="worm-feeler-group">
                      <path
                        d="M -0.04 -0.32 Q 0 -0.42 0.08 -0.40 M -0.14 -0.28 Q -0.18 -0.38 -0.09 -0.38"
                        fill="none"
                        stroke={skinPalette.outline}
                        strokeWidth="0.04"
                        strokeLinecap="round"
                      />
                      <circle cx="0.08" cy="-0.40" r="0.042" fill={skinPalette.feeler} stroke={skinPalette.outline} strokeWidth="0.025" />
                      <circle cx="-0.09" cy="-0.38" r="0.038" fill={skinPalette.feeler} stroke={skinPalette.outline} strokeWidth="0.025" />
                    </g>

                    {/* Head silhouette matching equipped skin outline */}
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="0.355"
                      ry="0.34"
                      fill="url(#worm-head-fill)"
                      stroke={skinPalette.outline}
                      strokeWidth="0.059"
                    />
                    <ellipse
                      cx="-0.07"
                      cy="-0.17"
                      rx="0.135"
                      ry="0.048"
                      fill="rgba(226, 255, 170, 0.56)"
                    />

                    {isFailed ? (
                      <>
                        <path
                          d="M -0.11 -0.13 L 0 -0.02 M 0 -0.13 L -0.11 -0.02"
                          stroke="#0e3b1b"
                          strokeWidth="0.042"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 0.11 -0.13 L 0.22 -0.02 M 0.22 -0.13 L 0.11 -0.02"
                          stroke="#0e3b1b"
                          strokeWidth="0.042"
                          strokeLinecap="round"
                        />
                      </>
                    ) : isCompleted || ateRecently ? (
                      <>
                        <path
                          d="M -0.09 -0.07 Q -0.02 -0.16 0.05 -0.07"
                          fill="none"
                          stroke="#0e3b1b"
                          strokeWidth="0.044"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 0.11 -0.07 Q 0.175 -0.16 0.24 -0.07"
                          fill="none"
                          stroke="#0e3b1b"
                          strokeWidth="0.044"
                          strokeLinecap="round"
                        />
                      </>
                    ) : (
                      <g className="worm-eye-blink">
                        <circle
                          cx="-0.035"
                          cy="-0.085"
                          r={isNearApple || isNearDanger ? 0.108 : 0.095}
                          fill="#fffef8"
                          stroke="#0e3b1b"
                          strokeWidth="0.032"
                        />
                        <circle
                          cx="0.155"
                          cy="-0.075"
                          r={isNearApple || isNearDanger ? 0.104 : 0.091}
                          fill="#fffef8"
                          stroke="#0e3b1b"
                          strokeWidth="0.032"
                        />
                        <circle
                          cx={-0.02 + Math.abs(lookDx)}
                          cy={-0.085 + lookDy}
                          r={isNearDanger ? 0.038 : 0.052}
                          fill="#10321a"
                        />
                        <circle
                          cx={0.17 + Math.abs(lookDx)}
                          cy={-0.075 + lookDy}
                          r={isNearDanger ? 0.038 : 0.049}
                          fill="#10321a"
                        />
                        <circle cx={-0.036 + Math.abs(lookDx)} cy={-0.112 + lookDy} r="0.022" fill="#ffffff" />
                        <circle cx={0.154 + Math.abs(lookDx)} cy={-0.102 + lookDy} r="0.021" fill="#ffffff" />
                        <circle cx={-0.004 + Math.abs(lookDx)} cy={-0.072 + lookDy} r="0.01" fill="#ffffff" />
                        <circle cx={0.184 + Math.abs(lookDx)} cy={-0.064 + lookDy} r="0.01" fill="#ffffff" />
                        {isNearDanger && (
                          <path d="M -0.09 -0.205 L 0.22 -0.175" stroke="#0e3b1b" strokeWidth="0.03" strokeLinecap="round" />
                        )}
                      </g>
                    )}

                    <circle cx="-0.125" cy="0.095" r="0.054" fill="rgba(255, 126, 104, 0.56)" />

                    {isFailed || isNearDanger ? (
                      <path
                        d="M 0.045 0.145 Q 0.14 0.08 0.23 0.145"
                        fill="none"
                        stroke="#0e3b1b"
                        strokeWidth="0.038"
                        strokeLinecap="round"
                      />
                    ) : isNearApple ? (
                      <>
                        <ellipse
                          cx="0.155"
                          cy="0.105"
                          rx="0.076"
                          ry="0.062"
                          fill="#8f201b"
                          stroke="#0e3b1b"
                          strokeWidth="0.026"
                        />
                        <ellipse cx="0.155" cy="0.13" rx="0.044" ry="0.022" fill="#ff8f82" />
                      </>
                    ) : (
                      <path
                        d="M 0.045 0.088 Q 0.145 0.168 0.24 0.082"
                        fill="none"
                        stroke="#0e3b1b"
                        strokeWidth="0.038"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                )}
              </g>
            </g>
            </g>

            {/* Portal-colored apple collection shockwave & sparkle burst (rendered above worm head) */}
            {eatBurst && (
              <g
                className={eatBurst.type === 'golden' ? 'portal-eat-golden' : ''}
                transform={`translate(${eatBurst.x + 0.5}, ${eatBurst.y + 0.5})`}
              >
                <g key={`eat-svg-burst-${eatBurst.key}`}>
                  <circle cx="0" cy="0" r="0.34" fill="#fffce3" className="portal-eat-flash" />
                  <circle
                    cx="0"
                    cy="0"
                    r="0.44"
                    fill="none"
                    stroke="#6ef082"
                    strokeWidth="0.068"
                    className="portal-eat-ring-inner"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="0.58"
                    fill="none"
                    stroke="#b8a5f7"
                    strokeWidth="0.055"
                    strokeDasharray="0.16 0.14"
                    className="portal-eat-ring-outer"
                  />
                  {PORTAL_BURST_PARTICLES.map((p, idx) => (
                    <g key={idx} transform={`rotate(${p.angle})`}>
                      <g
                        className="portal-eat-particle"
                        style={
                          {
                            ['--shoot-dist' as string]: `${p.dist}px`,
                            animationDelay: `${p.delay}ms`,
                          } as CSSProperties
                        }
                      >
                        {p.kind === 'star' ? (
                          <path
                            d={`M 0 ${-p.size * 1.48} L ${p.size * 0.45} ${-p.size * 0.45} L ${p.size * 1.48} 0 L ${p.size * 0.45} ${p.size * 0.45} L 0 ${p.size * 1.48} L ${-p.size * 0.45} ${p.size * 0.45} L ${-p.size * 1.48} 0 L ${-p.size * 0.45} ${-p.size * 0.45} Z`}
                            fill={p.color}
                          />
                        ) : (
                          <circle cx="0" cy="0" r={p.size} fill={p.color} />
                        )}
                      </g>
                    </g>
                  ))}
                </g>
              </g>
            )}
          </svg>

          {eatBurst && (
            <div
              key={`apple-burst-${eatBurst.key}`}
              className={`apple-burst-layer ${eatBurst.type === 'golden' ? 'apple-burst-golden' : ''}`}
              style={{
                left: `${((eatBurst.x + 0.5) / level.grid.columns) * 100}%`,
                top: `${((eatBurst.y + 0.5) / level.grid.rows) * 100}%`,
              }}
              aria-hidden="true"
            >
              <span className="apple-burst-ring" />
              <span className="apple-burst-ring apple-burst-ring-outer" />
              {Array.from({ length: 12 }, (_, idx) => (
                <span key={idx} className={`apple-burst-particle burst-p-${idx}`} />
              ))}
            </div>
          )}

          {Boolean(state.lastComboPoints && state.lastComboPoints > 0) && (
            <div
              key={`popup-${state.moves}`}
              className="board-score-popup"
              style={{
                left: `${((head.x + 0.5) / level.grid.columns) * 100}%`,
                top: `${((head.y + 0.15) / level.grid.rows) * 100}%`,
              }}
              aria-hidden="true"
            >
              +{state.lastComboPoints}
              {state.combo && state.combo > 1 ? ` · ${state.combo}x` : ''}
            </div>
          )}
        </div>
      </div>

      {resultOverlay}
      {pauseOverlay}
    </div>
  )
}
