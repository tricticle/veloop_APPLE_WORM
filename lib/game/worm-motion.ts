import type { Coordinate, Direction } from './types'

export type Vec2 = { x: number; y: number }

export type WormRailData = {
  rail: Coordinate[]
  travelDist: number
  tailTravel: number
  prevTailIndex: number
}

const isOrthogonallyAdjacent = (a: Coordinate, b: Coordinate) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1

/**
 * Builds a contiguous, corner-preserving Manhattan rail connecting `prevWorm`
 * to `nextWorm` using the intermediate head steps stored in `nextRouteTaken`.
 * Returns `null` when a move cannot be represented smoothly (e.g. teleport jump,
 * initial load, undo, or split post-teleport body).
 */
export function computeWormRail(
  prevWorm: Coordinate[],
  prevRouteLen: number,
  nextWorm: Coordinate[],
  nextRouteTaken: Coordinate[] | undefined,
): WormRailData | null {
  if (!prevWorm.length || !nextWorm.length || !nextRouteTaken?.length) return null
  if (prevRouteLen <= 0 || nextRouteTaken.length <= prevRouteLen) return null

  // If the previous worm had a teleport gap inside its own body, snap cleanly
  for (let i = 1; i < prevWorm.length; i += 1) {
    if (!isOrthogonallyAdjacent(prevWorm[i - 1], prevWorm[i])) {
      return null
    }
  }

  const stepsTaken = nextRouteTaken.slice(prevRouteLen)
  if (!stepsTaken.length) return null

  const rail = [...stepsTaken.slice().reverse(), ...prevWorm]
  for (let i = 1; i < rail.length; i += 1) {
    if (!isOrthogonallyAdjacent(rail[i - 1], rail[i])) {
      return null
    }
  }

  const travelDist = stepsTaken.length
  const gainedLen = Math.max(0, nextWorm.length - prevWorm.length)
  const tailTravel = Math.max(0, travelDist - gainedLen)

  return {
    rail,
    travelDist,
    tailTravel,
    prevTailIndex: prevWorm.length - 1,
  }
}

function sampleRailAt(rail: Coordinate[], arcDist: number): Vec2 {
  const clamped = Math.max(0, Math.min(rail.length - 1, arcDist))
  const idx = Math.floor(clamped)
  const frac = clamped - idx
  const a = rail[idx]
  const b = rail[Math.min(rail.length - 1, idx + 1)]
  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
  }
}

/**
 * Samples continuous head-to-tail points along `railData` at normalized time `progress` in [0, 1].
 * Uses peristaltic inchworm easing (head leads smoothly while the tail anchors briefly and tucks in),
 * and preserves every intermediate corner vertex so turns bend organically without cutting corners.
 */
export function computeCrawlingWormPoints(
  railData: WormRailData,
  progress: number,
  peristaltic = true,
): Vec2[] {
  const t = Math.max(0, Math.min(1, progress))
  const headT = peristaltic ? 1 - Math.pow(1 - t, 2.5) : t
  const tailT = peristaltic ? Math.pow(t, 1.65) : t

  const headArc = railData.travelDist * (1 - headT)
  const tailArc = Math.max(
    headArc + 0.35,
    railData.travelDist + railData.prevTailIndex - railData.tailTravel * tailT,
  )

  const sampled: Vec2[] = [sampleRailAt(railData.rail, headArc)]

  const firstVertex = Math.floor(headArc) + 1
  const lastVertex = Math.ceil(tailArc) - 1
  for (let k = firstVertex; k <= lastVertex; k += 1) {
    if (k >= 0 && k < railData.rail.length) {
      sampled.push({ x: railData.rail[k].x, y: railData.rail[k].y })
    }
  }

  sampled.push(sampleRailAt(railData.rail, tailArc))

  // Deduplicate near-identical consecutive points so downstream tangent calculations never divide by ~0
  const deduped: Vec2[] = [sampled[0]]
  for (let i = 1; i < sampled.length; i += 1) {
    const prev = deduped[deduped.length - 1]
    const curr = sampled[i]
    if (Math.hypot(curr.x - prev.x, curr.y - prev.y) > 0.008) {
      deduped.push(curr)
    }
  }
  if (deduped.length === 1 && sampled.length > 1) {
    deduped.push(sampled[sampled.length - 1])
  }

  return deduped
}

export function getCrawlWaveParams(progress: number, travelDist: number) {
  const t = Math.max(0, Math.min(1, progress))
  const envelope = Math.sin(t * Math.PI)
  return {
    waveAmp: envelope * 0.064,
    wavePhase: t * Math.PI * 2.5 * Math.max(1, Math.min(2.2, travelDist * 0.72)),
    headBobY: -envelope * 0.044,
  }
}

export function getContinuousHeadDirection(
  points: Vec2[],
  fallback: Direction = 'right',
): Direction {
  if (points.length < 2) return fallback
  const head = points[0]
  for (let i = 1; i < points.length; i += 1) {
    const dx = head.x - points[i].x
    const dy = head.y - points[i].y
    if (Math.hypot(dx, dy) > 0.02) {
      if (Math.abs(dx) >= Math.abs(dy)) {
        return dx >= 0 ? 'right' : 'left'
      }
      return dy >= 0 ? 'down' : 'up'
    }
  }
  return fallback
}
