'use client'

import {
  Apple,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bird,
  Bug,
  CircleDashed,
  KeyRound,
  LockKeyhole,
  LockOpen,
  Snowflake,
  Sparkles,
  Triangle,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type TouchEventHandler,
} from 'react'
import {
  coordKey,
  getDirectionBetween,
  getForestBugPosition,
  getObstaclePositionAtTurn,
  isGateUnlocked,
  isPortalReady,
  isTimedSpikeActive,
  type Direction,
  type GameState,
} from '@/lib/game/engine'
import type { Coordinate, GameLevel } from '@/lib/game/types'

type GameBoardProps = {
  level: GameLevel
  state: GameState
  hintDirection?: Direction | null
  showPathReveal?: boolean
  justUndid?: boolean
  justReset?: boolean
  isPaused?: boolean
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

function buildCurvedWormPaths(
  points: Coordinate[],
  moveCount: number,
): { paths: string[]; displacedPoints: Map<number, { x: number; y: number }> } {
  const displacedPoints = new Map<number, { x: number; y: number }>()
  if (!points.length) return { paths: [], displacedPoints }

  const chunks: Array<Array<{ coord: Coordinate; index: number }>> = [
    [{ coord: points[0], index: 0 }],
  ]
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]
    const curr = points[i]
    const manhattan = Math.abs(prev.x - curr.x) + Math.abs(prev.y - curr.y)
    if (manhattan > 1) {
      chunks.push([{ coord: curr, index: i }])
    } else {
      chunks[chunks.length - 1].push({ coord: curr, index: i })
    }
  }

  const paths: string[] = []
  const amp = 0.068

  for (const chunk of chunks) {
    if (chunk.length < 2) continue

    if (chunk.length === 2) {
      const a = { x: chunk[0].coord.x + 0.5, y: chunk[0].coord.y + 0.5 }
      const b = { x: chunk[1].coord.x + 0.5, y: chunk[1].coord.y + 0.5 }
      displacedPoints.set(chunk[0].index, a)
      displacedPoints.set(chunk[1].index, b)
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len = Math.hypot(dx, dy) || 1
      const nx = -dy / len
      const ny = dx / len
      const sign = (moveCount + chunk[0].index) % 2 === 0 ? 1 : -1
      const cp1x = a.x + dx * 0.35 + nx * amp * sign
      const cp1y = a.y + dy * 0.35 + ny * amp * sign
      const cp2x = a.x + dx * 0.65 - nx * amp * sign
      const cp2y = a.y + dy * 0.65 - ny * amp * sign
      paths.push(
        `M ${a.x} ${a.y} C ${cp1x.toFixed(3)} ${cp1y.toFixed(3)}, ${cp2x.toFixed(3)} ${cp2y.toFixed(3)}, ${b.x} ${b.y}`,
      )
      continue
    }

    const pts = chunk.map((item, j) => {
      const base = { x: item.coord.x + 0.5, y: item.coord.y + 0.5 }
      if (j === 0 || j === chunk.length - 1) {
        displacedPoints.set(item.index, base)
        return base
      }
      const prev = chunk[j - 1].coord
      const curr = item.coord
      const next = chunk[j + 1].coord
      const dxIn = curr.x - prev.x
      const dyIn = curr.y - prev.y
      const dxOut = next.x - curr.x
      const dyOut = next.y - curr.y
      const isStraight = dxIn * dyOut - dyIn * dxOut === 0
      if (!isStraight) {
        displacedPoints.set(item.index, base)
        return base
      }
      const len = Math.hypot(dxOut, dyOut) || 1
      const nx = -dyOut / len
      const ny = dxOut / len
      const sign = (moveCount + item.index) % 2 === 0 ? 1 : -1
      const pt = { x: base.x + nx * amp * sign, y: base.y + ny * amp * sign }
      displacedPoints.set(item.index, pt)
      return pt
    })

    const tension = 0.16
    let d = `M ${pts[0].x} ${pts[0].y}`
    for (let j = 0; j < pts.length - 1; j += 1) {
      const p0 = j === 0 ? pts[0] : pts[j - 1]
      const p1 = pts[j]
      const p2 = pts[j + 1]
      const p3 = j + 1 === pts.length - 1 ? pts[pts.length - 1] : pts[j + 2]
      const cp1x = p1.x + (p2.x - p0.x) * tension
      const cp1y = p1.y + (p2.y - p0.y) * tension
      const cp2x = p2.x - (p3.x - p1.x) * tension
      const cp2y = p2.y - (p3.y - p1.y) * tension
      d += ` C ${cp1x.toFixed(3)} ${cp1y.toFixed(3)}, ${cp2x.toFixed(3)} ${cp2y.toFixed(3)}, ${p2.x.toFixed(3)} ${p2.y.toFixed(3)}`
    }
    paths.push(d)
  }

  return { paths, displacedPoints }
}

export function GameBoard({
  level,
  state,
  hintDirection = null,
  showPathReveal = false,
  justUndid = false,
  justReset = false,
  isPaused = false,
  onMove,
  onTouchStart,
  onTouchEnd,
  resultOverlay,
  pauseOverlay,
}: GameBoardProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const [frameWidthPx, setFrameWidthPx] = useState<number | null>(null)

  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const updateSize = () => {
      const availW = el.clientWidth
      const availH = el.clientHeight
      if (availW <= 0 || availH <= 0) return

      // Account for board-frame padding + border (~20px total horizontal/vertical chrome)
      const chrome = 20
      const maxInnerW = Math.max(180, availW - chrome)
      const maxInnerH = Math.max(150, availH - chrome)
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
  const applePositions = new Map(level.apples.map((apple) => [coordKey(apple), apple]))
  const wallPositions = new Set(
    level.obstacles.filter((obstacle) => obstacle.type === 'wall').map(coordKey),
  )
  const crackedSet = new Set(state.crackedTiles ?? [])
  const collapsedSet = new Set(state.collapsedTiles ?? [])
  const collectedKeySet = new Set(state.collectedKeys ?? [])
  const rescuedBirdSet = new Set(state.rescuedBirds ?? [])

  const obstaclePositions = new Map<string, GameLevel['obstacles'][number]>()
  const nextBirdPositions = new Set<string>()

  for (const obstacle of level.obstacles) {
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
  const remainingNormalApples = state.remainingApples.filter((a) => a.type === 'normal').length
  const remainingBirds = Math.max(0, level.requiredBirds - rescuedBirdSet.size)
  const remainingToUnlock = remainingNormalApples + remainingBirds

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

  const tail = state.worm.length > 1 ? state.worm[state.worm.length - 1] : null
  const beforeTail = state.worm.length > 1 ? state.worm[state.worm.length - 2] : null
  const tailJump =
    tail && beforeTail
      ? Math.abs(tail.x - beforeTail.x) + Math.abs(tail.y - beforeTail.y) > 1
      : false
  const tailAngle =
    tail && beforeTail && !tailJump
      ? (Math.atan2(tail.y - beforeTail.y, tail.x - beforeTail.x) * 180) / Math.PI
      : 0

  const bodyPoints = !tailJump && state.worm.length > 1 ? state.worm.slice(0, -1) : state.worm
  const { paths: wormBodyPaths, displacedPoints } = useMemo(
    () => buildCurvedWormPaths(bodyPoints, state.moves),
    [bodyPoints, state.moves],
  )

  const bodySegments = state.worm.slice(1, -1).map((segment, index) => {
    const wormIndex = index + 1
    const prev = state.worm[wormIndex - 1]
    const next = state.worm[wormIndex + 1]
    const isBreak =
      Math.abs(prev.x - segment.x) + Math.abs(prev.y - segment.y) > 1 ||
      Math.abs(next.x - segment.x) + Math.abs(next.y - segment.y) > 1
    const dx = isBreak ? 1 : prev.x - next.x
    const dy = isBreak ? 0 : prev.y - next.y
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI
    const progress = state.worm.length > 2 ? wormIndex / (state.worm.length - 1) : 0.5
    const radius = 0.145 - progress * 0.032
    const displaced = displacedPoints.get(wormIndex)
    return {
      key: `${segment.x},${segment.y},${wormIndex}`,
      cx: displaced ? displaced.x : segment.x + 0.5,
      cy: displaced ? displaced.y : segment.y + 0.5,
      angle,
      radius,
      pulseDelay: `${-wormIndex * 0.08}s`,
    }
  })

  const hx = head.x + 0.5
  const hy = head.y + 0.5
  const ateRecently = Boolean(state.lastComboPoints && state.lastComboPoints > 0)
  const headMoveClass = ateRecently
    ? 'worm-head-ate-pop'
    : headDirection === 'left' || headDirection === 'right'
      ? 'worm-head-move-squash-x'
      : 'worm-head-move-squash-y'

  // Pupil look offset toward nearest apple or travel direction
  const lookDx = nearestApple
    ? Math.sign(nearestApple.x - head.x) * 0.022
    : headDirection === 'right'
      ? 0.018
      : headDirection === 'left'
        ? -0.018
        : 0
  const lookDy = nearestApple
    ? Math.sign(nearestApple.y - head.y) * 0.022
    : headDirection === 'down'
      ? 0.018
      : headDirection === 'up'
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
                    className={`apple-token ${apple.type === 'golden' ? 'apple-golden' : ''}`}
                    aria-hidden="true"
                  >
                    <span className="apple-gloss" />
                    <Apple />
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
                    <Snowflake className="ice-flake-icon" />
                  </span>
                )}

                {obstacle?.type === 'fragile' && (
                  <span
                    className={`fragile-plank ${isFragileCollapsed ? 'fragile-collapsed' : isFragileCracked ? 'fragile-cracked' : ''}`}
                    aria-hidden="true"
                  />
                )}

                {obstacle?.type === 'teleport' && (
                  <span
                    className={`teleport-pad ${obstacle.pairId === 'warp-2' ? 'teleport-pad-b' : 'teleport-pad-a'}`}
                    aria-hidden="true"
                  >
                    <CircleDashed className="teleport-ring" />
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
                      <LockKeyhole className="obstacle-icon obstacle-gate-icon" />
                    </span>
                  ))}

                {obstacle?.type === 'moving' && (
                  <span className="bird-token" aria-hidden="true">
                    <Bird className="obstacle-icon obstacle-moving-icon" />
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

          {/* Premium Multi-Layered SVG Worm + Ghost Optimal Trail */}
          <svg
            className={`worm-path-overlay ${isFailed && state.failureCause === 'tail' ? 'worm-path-tail-bitten' : ''}`}
            aria-hidden="true"
            viewBox={`0 0 ${level.grid.columns} ${level.grid.rows}`}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="worm-skin-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#92f354" />
                <stop offset="48%" stopColor="#45c84b" />
                <stop offset="100%" stopColor="#208b36" />
              </linearGradient>
              <radialGradient id="worm-head-grad" cx="35%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#a7fa67" />
                <stop offset="55%" stopColor="#48cb4c" />
                <stop offset="100%" stopColor="#1e8232" />
              </radialGradient>
              <linearGradient id="worm-tail-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#45c84b" />
                <stop offset="65%" stopColor="#65dc56" />
                <stop offset="100%" stopColor="#a0f76a" />
              </linearGradient>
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

            {/* Grounded ambient contact shadow under worm */}
            <g transform="translate(0, 0.045)" opacity="0.34">
              {wormBodyPaths.map((d, idx) => (
                <path
                  key={`worm-drop-${idx}`}
                  d={d}
                  fill="none"
                  stroke="#081f10"
                  strokeWidth={0.62}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              <circle cx={hx} cy={hy} r="0.34" fill="#081f10" />
            </g>

            {/* Outer crisp dark forest-ink contour */}
            {wormBodyPaths.map((d, idx) => (
              <path
                key={`worm-outline-${idx}`}
                className="worm-path-shadow"
                d={d}
                strokeWidth={0.64}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {tail && beforeTail && !tailJump && (
              <g transform={`translate(${beforeTail.x + 0.5}, ${beforeTail.y + 0.5}) rotate(${tailAngle})`}>
                <g className="worm-tail-wiggle">
                  <path
                    d="M 0 -0.32 C 0.34 -0.32 0.72 -0.22 1.04 -0.11 C 1.19 -0.065 1.26 -0.03 1.26 0 C 1.26 0.03 1.19 0.065 1.04 0.11 C 0.72 0.22 0.34 0.32 0 0.32 A 0.32 0.32 0 0 1 0 -0.32 Z"
                    fill="#0d3d1c"
                  />
                </g>
              </g>
            )}
            {tail && tailJump && (
              <circle cx={tail.x + 0.5} cy={tail.y + 0.5} r="0.26" fill="#0d3d1c" />
            )}

            {/* Shaded emerald skin fill (body + tapered tail) */}
            {wormBodyPaths.map((d, idx) => (
              <path
                key={`worm-body-${idx}`}
                className="worm-path-body"
                d={d}
                stroke="url(#worm-skin-grad)"
                strokeWidth={0.51}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {tail && beforeTail && !tailJump && (
              <g transform={`translate(${beforeTail.x + 0.5}, ${beforeTail.y + 0.5}) rotate(${tailAngle})`}>
                <g className="worm-tail-wiggle">
                  <path
                    d="M 0 -0.255 C 0.34 -0.255 0.71 -0.165 1.02 -0.068 C 1.13 -0.03 1.2 -0.015 1.2 0 C 1.2 0.015 1.13 0.03 1.02 0.068 C 0.71 0.165 0.34 0.255 0 0.255 A 0.255 0.255 0 0 1 0 -0.255 Z"
                    fill="url(#worm-tail-grad)"
                  />
                  {/* Tail rings + sunlit dorsal sheen */}
                  <path
                    d="M 0.34 -0.19 Q 0.38 0 0.34 0.19 M 0.66 -0.13 Q 0.7 0 0.66 0.13"
                    fill="none"
                    stroke="rgba(16, 78, 32, 0.26)"
                    strokeWidth="0.032"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 0.04 -0.04 Q 0.58 -0.03 1.08 -0.01"
                    fill="none"
                    stroke="rgba(220, 255, 148, 0.55)"
                    strokeWidth="0.08"
                    strokeLinecap="round"
                  />
                </g>
              </g>
            )}
            {tail && tailJump && (
              <circle cx={tail.x + 0.5} cy={tail.y + 0.5} r="0.2" fill="url(#worm-head-grad)" />
            )}

            {/* Glossy dorsal highlight + organic segment ribs & dappled spots */}
            {wormBodyPaths.map((d, idx) => (
              <path
                key={`worm-shine-${idx}`}
                className="worm-path-shine"
                d={d}
                strokeWidth={0.11}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {bodySegments.map(({ key, cx, cy, angle, radius, pulseDelay }) => (
              <g
                key={key}
                className="worm-body-segment"
                style={{ animationDelay: pulseDelay }}
                transform={`translate(${cx}, ${cy}) rotate(${angle})`}
              >
                <path
                  d={`M -0.02 -${(radius * 1.45).toFixed(3)} Q 0.06 0 -0.02 ${(radius * 1.45).toFixed(3)}`}
                  fill="none"
                  stroke="rgba(14, 72, 29, 0.22)"
                  strokeWidth="0.032"
                  strokeLinecap="round"
                />
                <ellipse
                  cx="0.04"
                  cy="-0.05"
                  rx={radius * 0.72}
                  ry={radius * 0.88}
                  fill="rgba(216, 255, 144, 0.42)"
                />
              </g>
            ))}

            {/* Apple crunch sparkle burst when eating */}
            {ateRecently && (
              <g key={`eat-burst-${state.moves}`} className="worm-eat-burst" transform={`translate(${hx}, ${hy})`}>
                <circle cx="0" cy="0" r="0.44" fill="none" stroke="#ffe47a" strokeWidth="0.04" strokeDasharray="0.12 0.1" />
                <circle cx="-0.36" cy="-0.28" r="0.045" fill="#fff3a8" />
                <circle cx="0.38" cy="-0.24" r="0.04" fill="#ff9e82" />
                <circle cx="0.28" cy="0.35" r="0.038" fill="#ffe47a" />
              </g>
            )}

            {/* Sculpted Expressive Worm Head */}
            <g transform={`translate(${hx}, ${hy})`}>
              {!isFailed && (
                <g
                  transform={
                    headDirection === 'down'
                      ? 'scale(1, -1)'
                      : headDirection === 'left'
                        ? 'scale(-1, 1)'
                        : undefined
                  }
                >
                  <path
                    className="worm-tongue"
                    d={
                      headDirection === 'up' || headDirection === 'down'
                        ? 'M 0 -0.35 L 0 -0.47 M 0 -0.47 L -0.05 -0.52 M 0 -0.47 L 0.05 -0.52'
                        : 'M 0.35 0 L 0.47 0 M 0.47 0 L 0.52 -0.05 M 0.47 0 L 0.52 0.05'
                    }
                    fill="none"
                    stroke="#f26052"
                    strokeWidth="0.038"
                    strokeLinecap="round"
                  />
                </g>
              )}

              <g
                key={`head-${state.moves}-${state.worm.length}`}
                className={`worm-svg-head ${headMoveClass}`}
              >
                {headDirection === 'up' || headDirection === 'down' ? (
                  <g transform={headDirection === 'down' ? 'scale(1, -1)' : undefined}>
                    {/* Cute bouncy crown feelers */}
                    <path
                      d="M -0.14 -0.30 Q -0.20 -0.42 -0.11 -0.43 M 0.14 -0.30 Q 0.20 -0.42 0.11 -0.43"
                      fill="none"
                      stroke="#0d3d1c"
                      strokeWidth="0.045"
                      strokeLinecap="round"
                    />
                    <circle cx="-0.11" cy="-0.43" r="0.045" fill="#9ff960" stroke="#0d3d1c" strokeWidth="0.025" />
                    <circle cx="0.11" cy="-0.43" r="0.045" fill="#9ff960" stroke="#0d3d1c" strokeWidth="0.025" />

                    {/* Head silhouette */}
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="0.35"
                      ry="0.34"
                      fill="url(#worm-head-grad)"
                      stroke="#0d3d1c"
                      strokeWidth="0.062"
                    />
                    <ellipse
                      cx="-0.09"
                      cy="-0.17"
                      rx="0.13"
                      ry="0.05"
                      fill="rgba(222, 255, 160, 0.58)"
                    />

                    {isFailed ? (
                      <>
                        <path
                          d="M -0.19 -0.14 L -0.08 -0.03 M -0.08 -0.14 L -0.19 -0.03"
                          stroke="#10361b"
                          strokeWidth="0.044"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 0.08 -0.14 L 0.19 -0.03 M 0.19 -0.14 L 0.08 -0.03"
                          stroke="#10361b"
                          strokeWidth="0.044"
                          strokeLinecap="round"
                        />
                      </>
                    ) : isCompleted || ateRecently ? (
                      <>
                        <path
                          d="M -0.20 -0.07 Q -0.13 -0.17 -0.06 -0.07"
                          fill="none"
                          stroke="#10361b"
                          strokeWidth="0.045"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 0.06 -0.07 Q 0.13 -0.17 0.20 -0.07"
                          fill="none"
                          stroke="#10361b"
                          strokeWidth="0.045"
                          strokeLinecap="round"
                        />
                      </>
                    ) : (
                      <g className="worm-eye-blink">
                        <circle
                          cx="-0.135"
                          cy="-0.09"
                          r={isNearApple || isNearDanger ? 0.108 : 0.094}
                          fill="#fffef7"
                          stroke="#114020"
                          strokeWidth="0.032"
                        />
                        <circle
                          cx="0.135"
                          cy="-0.09"
                          r={isNearApple || isNearDanger ? 0.108 : 0.094}
                          fill="#fffef7"
                          stroke="#114020"
                          strokeWidth="0.032"
                        />
                        <circle
                          cx={-0.135 + lookDx}
                          cy={-0.105 + (headDirection === 'down' ? -lookDy : lookDy)}
                          r={isNearDanger ? 0.038 : 0.05}
                          fill="#12341c"
                        />
                        <circle
                          cx={0.135 + lookDx}
                          cy={-0.105 + (headDirection === 'down' ? -lookDy : lookDy)}
                          r={isNearDanger ? 0.038 : 0.05}
                          fill="#12341c"
                        />
                        <circle
                          cx={-0.15 + lookDx}
                          cy={-0.128 + (headDirection === 'down' ? -lookDy : lookDy)}
                          r="0.02"
                          fill="#ffffff"
                        />
                        <circle
                          cx={0.12 + lookDx}
                          cy={-0.128 + (headDirection === 'down' ? -lookDy : lookDy)}
                          r="0.02"
                          fill="#ffffff"
                        />
                        {isNearDanger && (
                          <>
                            <path d="M -0.21 -0.21 L -0.07 -0.18" stroke="#10361b" strokeWidth="0.03" strokeLinecap="round" />
                            <path d="M 0.21 -0.21 L 0.07 -0.18" stroke="#10361b" strokeWidth="0.03" strokeLinecap="round" />
                          </>
                        )}
                      </g>
                    )}

                    <circle cx="-0.215" cy="0.065" r="0.055" fill="rgba(255, 122, 98, 0.62)" />
                    <circle cx="0.215" cy="0.065" r="0.055" fill="rgba(255, 122, 98, 0.62)" />

                    {isFailed || isNearDanger ? (
                      <path
                        d="M -0.09 0.15 Q 0 0.08 0.09 0.15"
                        fill="none"
                        stroke="#10361b"
                        strokeWidth="0.04"
                        strokeLinecap="round"
                      />
                    ) : isNearApple ? (
                      <ellipse
                        cx="0"
                        cy="0.11"
                        rx="0.075"
                        ry="0.062"
                        fill="#a52922"
                        stroke="#10361b"
                        strokeWidth="0.028"
                      />
                    ) : (
                      <path
                        d="M -0.095 0.09 Q 0 0.175 0.095 0.09"
                        fill="none"
                        stroke="#10361b"
                        strokeWidth="0.04"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                ) : (
                  <g transform={headDirection === 'left' ? 'scale(-1, 1)' : undefined}>
                    {/* Cute crown feelers */}
                    <path
                      d="M -0.05 -0.32 Q -0.02 -0.44 0.07 -0.42 M -0.15 -0.28 Q -0.19 -0.39 -0.10 -0.39"
                      fill="none"
                      stroke="#0d3d1c"
                      strokeWidth="0.042"
                      strokeLinecap="round"
                    />
                    <circle cx="0.07" cy="-0.42" r="0.042" fill="#9ff960" stroke="#0d3d1c" strokeWidth="0.025" />
                    <circle cx="-0.10" cy="-0.39" r="0.038" fill="#9ff960" stroke="#0d3d1c" strokeWidth="0.025" />

                    {/* Head silhouette */}
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="0.35"
                      ry="0.34"
                      fill="url(#worm-head-grad)"
                      stroke="#0d3d1c"
                      strokeWidth="0.062"
                    />
                    <ellipse
                      cx="-0.07"
                      cy="-0.17"
                      rx="0.13"
                      ry="0.048"
                      fill="rgba(222, 255, 160, 0.58)"
                    />

                    {isFailed ? (
                      <>
                        <path
                          d="M -0.11 -0.14 L 0 -0.03 M 0 -0.14 L -0.11 -0.03"
                          stroke="#10361b"
                          strokeWidth="0.044"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 0.11 -0.14 L 0.22 -0.03 M 0.22 -0.14 L 0.11 -0.03"
                          stroke="#10361b"
                          strokeWidth="0.044"
                          strokeLinecap="round"
                        />
                      </>
                    ) : isCompleted || ateRecently ? (
                      <>
                        <path
                          d="M -0.09 -0.07 Q -0.02 -0.16 0.05 -0.07"
                          fill="none"
                          stroke="#10361b"
                          strokeWidth="0.045"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 0.11 -0.07 Q 0.17 -0.16 0.24 -0.07"
                          fill="none"
                          stroke="#10361b"
                          strokeWidth="0.045"
                          strokeLinecap="round"
                        />
                      </>
                    ) : (
                      <g className="worm-eye-blink">
                        <circle
                          cx="-0.035"
                          cy="-0.09"
                          r={isNearApple || isNearDanger ? 0.108 : 0.094}
                          fill="#fffef7"
                          stroke="#114020"
                          strokeWidth="0.032"
                        />
                        <circle
                          cx="0.155"
                          cy="-0.08"
                          r={isNearApple || isNearDanger ? 0.104 : 0.09}
                          fill="#fffef7"
                          stroke="#114020"
                          strokeWidth="0.032"
                        />
                        <circle
                          cx={-0.02 + Math.abs(lookDx)}
                          cy={-0.09 + lookDy}
                          r={isNearDanger ? 0.038 : 0.05}
                          fill="#12341c"
                        />
                        <circle
                          cx={0.17 + Math.abs(lookDx)}
                          cy={-0.08 + lookDy}
                          r={isNearDanger ? 0.038 : 0.048}
                          fill="#12341c"
                        />
                        <circle cx={-0.035 + Math.abs(lookDx)} cy={-0.115 + lookDy} r="0.02" fill="#ffffff" />
                        <circle cx={0.155 + Math.abs(lookDx)} cy={-0.105 + lookDy} r="0.02" fill="#ffffff" />
                        {isNearDanger && (
                          <path d="M -0.09 -0.21 L 0.22 -0.18" stroke="#10361b" strokeWidth="0.03" strokeLinecap="round" />
                        )}
                      </g>
                    )}

                    <circle cx="-0.125" cy="0.095" r="0.056" fill="rgba(255, 122, 98, 0.62)" />

                    {isFailed || isNearDanger ? (
                      <path
                        d="M 0.04 0.145 Q 0.135 0.075 0.23 0.145"
                        fill="none"
                        stroke="#10361b"
                        strokeWidth="0.04"
                        strokeLinecap="round"
                      />
                    ) : isNearApple ? (
                      <ellipse
                        cx="0.155"
                        cy="0.105"
                        rx="0.075"
                        ry="0.062"
                        fill="#a52922"
                        stroke="#10361b"
                        strokeWidth="0.028"
                      />
                    ) : (
                      <path
                        d="M 0.04 0.09 Q 0.145 0.17 0.24 0.08"
                        fill="none"
                        stroke="#10361b"
                        strokeWidth="0.04"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                )}
              </g>
            </g>
          </svg>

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

        {resultOverlay}
        {pauseOverlay}
      </div>
    </div>
  )
}
