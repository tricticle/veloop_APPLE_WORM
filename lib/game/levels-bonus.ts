import { computeCoordinatePath, calculateStars, countGoldenCollected, simulateMoves } from './engine'
import type {
  Coordinate,
  Difficulty,
  Direction,
  GameApple,
  GameLevel,
  GameObstacle,
  ObjectiveType,
} from './types'

type BonusLevelSpec = {
  id: number
  name: string
  world: string
  difficulty: Difficulty
  rows: string[]
  extraObstacles?: GameObstacle[]
  optimalSolution: Direction[]
  fallbackSolution: Direction[]
  objective?: ObjectiveType
  timeLimitSeconds?: number
  tutorialHint?: string
  challengeText?: string
  moveLimit?: number
}

function buildBonusLevel(spec: BonusLevelSpec): GameLevel {
  const rowCount = spec.rows.length
  const colCount = spec.rows[0]?.length ?? 7

  let head: Coordinate | null = null
  const bodies: Coordinate[] = []
  let portal: Coordinate | null = null
  const apples: GameApple[] = []
  const obstacles: GameObstacle[] = [...(spec.extraObstacles ?? [])]
  const teleportPads: Record<string, Coordinate[]> = {}
  let birdCounter = 0

  for (let y = 0; y < rowCount; y += 1) {
    const row = spec.rows[y]
    for (let x = 0; x < colCount; x += 1) {
      const ch = row[x]
      const pos = { x, y }
      switch (ch) {
        case 'H':
          head = pos
          break
        case 'B':
          bodies.push(pos)
          break
        case 'P':
          portal = pos
          break
        case 'A':
          apples.push({ ...pos, type: 'normal' })
          break
        case 'G':
          apples.push({ ...pos, type: 'golden' })
          break
        case 'T':
          apples.push({ ...pos, type: 'time' })
          break
        case 'Y':
          apples.push({ ...pos, type: 'mystery' })
          break
        case 'M':
          apples.push({ ...pos, type: 'mega' })
          break
        case '#':
          obstacles.push({ ...pos, type: 'wall' })
          break
        case '^':
          obstacles.push({ ...pos, type: 'spike' })
          break
        case '%':
          obstacles.push({ ...pos, type: 'spike', period: 2, activeOffset: 1 })
          break
        case 'o':
          obstacles.push({ ...pos, type: 'pit' })
          break
        case '=':
          obstacles.push({ ...pos, type: 'gate' })
          break
        case 'k':
          obstacles.push({ ...pos, type: 'key', keyId: 'amber-key', color: 'amber' })
          break
        case 'K':
          obstacles.push({ ...pos, type: 'gate', keyId: 'amber-key', color: 'amber' })
          break
        case 's':
          obstacles.push({ ...pos, type: 'switch', keyId: 'amber-key', color: 'amber' })
          break
        case 'u':
          obstacles.push({ ...pos, type: 'pressurePlate', keyId: 'amber-key', color: 'amber' })
          break
        case 'U':
          obstacles.push({ ...pos, type: 'pushBlock' })
          break
        case '>':
          obstacles.push({ ...pos, type: 'oneWay', allowedDirection: 'right' })
          break
        case '<':
          obstacles.push({ ...pos, type: 'oneWay', allowedDirection: 'left' })
          break
        case 'v':
          obstacles.push({ ...pos, type: 'oneWay', allowedDirection: 'down' })
          break
        case 'n':
          obstacles.push({ ...pos, type: 'oneWay', allowedDirection: 'up' })
          break
        case 'I':
          obstacles.push({ ...pos, type: 'ice' })
          break
        case 'F':
          obstacles.push({ ...pos, type: 'fragile' })
          break
        case 'R':
          birdCounter += 1
          obstacles.push({ ...pos, type: 'trappedBird', birdId: `bird-${spec.id}-${birdCounter}` })
          break
        case '1':
        case '2':
          teleportPads['warp-1'] ??= []
          teleportPads['warp-1'].push(pos)
          break
        default:
          break
      }
    }
  }

  for (const [pairId, pads] of Object.entries(teleportPads)) {
    if (pads.length === 2) {
      obstacles.push({ ...pads[0], type: 'teleport', pairId, target: { ...pads[1] } })
      obstacles.push({ ...pads[1], type: 'teleport', pairId, target: { ...pads[0] } })
    }
  }

  if (!head || !bodies.length || !portal) {
    throw new Error(`Bonus level ${spec.id} missing head, body, or portal`)
  }

  const wormStart = [head, ...bodies]
  const goalAppleCount = apples.filter((a) => a.type !== 'golden').length
  const megaExtraGrowth = apples.filter((a) => a.type === 'mega').length
  const goldenAppleCount = apples.filter((a) => a.type === 'golden').length
  const requiredBirds = obstacles.filter((o) => o.type === 'trappedBird').length
  const optimalMoves = spec.optimalSolution.length
  const fallbackMoves = spec.fallbackSolution.length
  const moveLimit = spec.moveLimit ?? Math.max(fallbackMoves + 8, optimalMoves + 12)
  const objective: ObjectiveType =
    spec.objective ?? (requiredBirds > 0 ? 'BIRD_RESCUE' : 'CLASSIC')

  const base: GameLevel = {
    id: spec.id,
    name: spec.name,
    world: spec.world,
    difficulty: spec.difficulty,
    grid: { rows: rowCount, columns: colCount },
    wormStart,
    apples,
    portal,
    obstacles,
    objective,
    requiredApples: goalAppleCount,
    requiredBirds,
    targetLength: wormStart.length + goalAppleCount + megaExtraGrowth,
    moveLimit,
    timeLimitSeconds: spec.timeLimitSeconds,
    parMoves: optimalMoves,
    optimalSolution: spec.optimalSolution,
    fallbackSolution: spec.fallbackSolution,
    optimalMoves,
    fallbackMoves,
    starThresholds: {
      threeStars: {
        maxMoves: optimalMoves,
        minGoldenApples: goldenAppleCount > 0 ? 1 : 0,
      },
      twoStars: {
        maxMoves: Math.max(optimalMoves + 2, Math.min(optimalMoves + 4, fallbackMoves - 2)),
      },
    },
    solutionPath: [],
    alternatePath: [],
    tutorialHint: spec.tutorialHint,
    challengeText: spec.challengeText ?? 'Solve this Velocity Vault showcase puzzle!',
  }

  const level: GameLevel = {
    ...base,
    solutionPath: computeCoordinatePath(base, spec.optimalSolution),
    alternatePath: computeCoordinatePath(base, spec.fallbackSolution),
  }

  // Validate dual paths at build time
  const opt = simulateMoves(level, level.optimalSolution)
  const fb = simulateMoves(level, level.fallbackSolution)
  if (opt.state.status !== 'completed' || calculateStars(level, opt.state) !== 3) {
    throw new Error(`Bonus level ${level.id} optimalSolution invalid: ${opt.state.feedback}`)
  }
  if (fb.state.status !== 'completed' || calculateStars(level, fb.state) !== 1) {
    throw new Error(`Bonus level ${level.id} fallbackSolution invalid: ${fb.state.feedback} (stars=${calculateStars(level, fb.state)})`)
  }
  const optGold = countGoldenCollected(level, opt.state)
  const fbGold = countGoldenCollected(level, fb.state)
  if (!(opt.state.moves < fb.state.moves || optGold > fbGold)) {
    throw new Error(`Bonus level ${level.id} optimal is not strictly better than fallback`)
  }

  return level
}

const BONUS_WORLD = 'Velocity Vault (Bonus)'

export const BONUS_LEVELS: GameLevel[] = [
  buildBonusLevel({
    id: 51,
    name: 'Timber Plate Lock',
    world: BONUS_WORLD,
    difficulty: 'MEDIUM',
    rows: [
      '#######',
      '#A.G#P#',
      '#...#K#',
      '#....A#',
      '#.#...#',
      '#BHUu.#',
      '#######',
    ],
    tutorialHint: 'Push the timber crate onto the pressure pad so the amber gate stays open!',
    challengeText: 'Hold the pressure plate with the crate, then grab both apples.',
    optimalSolution: [
      'right',
      'up',
      'up',
      'left',
      'left',
      'up',
      'up',
      'right',
      'right',
      'down',
      'down',
      'right',
      'right',
      'up',
      'up',
    ],
    fallbackSolution: [
      'right',
      'up',
      'up',
      'left',
      'left',
      'up',
      'up',
      'right',
      'down',
      'right',
      'down',
      'right',
      'right',
      'down',
      'left',
      'left',
      'up',
      'right',
      'right',
      'up',
      'up',
    ],
  }),
  buildBonusLevel({
    id: 52,
    name: 'Windway Switch',
    world: BONUS_WORLD,
    difficulty: 'MEDIUM',
    rows: [
      '#######',
      '#s>G>P#',
      '#...#K#',
      '#A...A#',
      '#.#...#',
      '#BH...#',
      '#######',
    ],
    tutorialHint: 'One-way wind arches only allow travel in their arrow direction.',
    challengeText: 'Flip the amber switch lever and ride the rightward wind arches.',
    optimalSolution: [
      'right',
      'up',
      'up',
      'left',
      'left',
      'up',
      'up',
      'right',
      'right',
      'down',
      'down',
      'right',
      'right',
      'up',
      'up',
    ],
    fallbackSolution: [
      'right',
      'up',
      'up',
      'left',
      'left',
      'up',
      'up',
      'right',
      'down',
      'right',
      'down',
      'right',
      'right',
      'down',
      'left',
      'left',
      'up',
      'right',
      'right',
      'up',
      'up',
    ],
  }),
  buildBonusLevel({
    id: 53,
    name: 'Chrono Orchard',
    world: BONUS_WORLD,
    difficulty: 'HARD',
    objective: 'TIMED',
    timeLimitSeconds: 45,
    rows: [
      '#######',
      '#T.G.P#',
      '#...#.#',
      '#A...A#',
      '#.#...#',
      '#BH...#',
      '#######',
    ],
    tutorialHint: 'Chrono apples add +12 seconds and +2 moves before time expires!',
    challengeText: 'Beat the 45s orchard clock using the Chrono Apple shortcut.',
    optimalSolution: [
      'right',
      'up',
      'up',
      'left',
      'left',
      'up',
      'up',
      'right',
      'right',
      'down',
      'down',
      'right',
      'right',
      'up',
      'up',
    ],
    fallbackSolution: [
      'right',
      'up',
      'up',
      'left',
      'left',
      'up',
      'up',
      'right',
      'down',
      'right',
      'down',
      'right',
      'right',
      'down',
      'left',
      'left',
      'up',
      'right',
      'right',
      'up',
      'up',
    ],
  }),
  buildBonusLevel({
    id: 54,
    name: 'Mystery & Mega Grove',
    world: BONUS_WORLD,
    difficulty: 'HARD',
    rows: [
      '#######',
      '#Y.G.P#',
      '#..%#.#',
      '#M...A#',
      '#.#...#',
      '#BH...#',
      '#######',
    ],
    tutorialHint: 'Mega apples add +2 tail segments! Mystery crates award random perks.',
    challengeText: 'Feast on the Mystery and Mega apples without trapping your long tail.',
    optimalSolution: [
      'right',
      'up',
      'up',
      'left',
      'left',
      'up',
      'up',
      'right',
      'right',
      'down',
      'down',
      'right',
      'right',
      'up',
      'up',
    ],
    fallbackSolution: [
      'right',
      'up',
      'up',
      'left',
      'left',
      'up',
      'up',
      'right',
      'down',
      'down',
      'right',
      'right',
      'right',
      'down',
      'left',
      'left',
      'up',
      'right',
      'right',
      'up',
      'up',
    ],
  }),
  buildBonusLevel({
    id: 55,
    name: 'Grand Canopy Trial',
    world: BONUS_WORLD,
    difficulty: 'EXPERT',
    objective: 'BIRD_RESCUE',
    rows: [
      '########',
      '#s>R>.P#',
      '#..##K.#',
      '#T.G..M#',
      '#.#....#',
      '#A....Y#',
      '#BH....#',
      '########',
    ],
    tutorialHint: 'Combine levers, wind arches, Chrono, Mystery, and Mega apples!',
    challengeText: 'Rescue the canopy bird and reach the portal in true Velocity Vault style.',
    optimalSolution: [
      'up',
      'left',
      'up',
      'up',
      'up',
      'up',
      'right',
      'right',
      'right',
      'right',
      'down',
      'down',
      'left',
      'left',
      'down',
      'right',
      'right',
      'down',
      'right',
      'up',
      'up',
      'up',
      'up',
    ],
    fallbackSolution: [
      'right',
      'right',
      'right',
      'right',
      'up',
      'left',
      'left',
      'left',
      'left',
      'left',
      'up',
      'up',
      'up',
      'up',
      'right',
      'right',
      'right',
      'right',
      'down',
      'down',
      'left',
      'down',
      'right',
      'right',
      'up',
      'up',
      'up',
      'up',
    ],
  }),
]

export function getDailyChallengeDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10)
}

export function getDailyChallengeLevel(dateKey = getDailyChallengeDateKey()): GameLevel {
  let hash = 0
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0
  }
  const template = BONUS_LEVELS[hash % BONUS_LEVELS.length]
  return {
    ...template,
    id: 1001 + (hash % 500),
    name: `Daily Challenge • ${template.name}`,
    world: `Daily Puzzle (${dateKey})`,
    challengeText: `Daily Challenge for ${dateKey}: ${template.challengeText}`,
  }
}
