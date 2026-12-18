export type Direction = 'up' | 'right' | 'down' | 'left'

export type Coordinate = { x: number; y: number }

export type Difficulty = 'BEGINNER' | 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT'

export type AppleType = 'normal' | 'golden' | 'time' | 'mystery' | 'mega'

export type ObjectiveType =
  | 'CLASSIC'
  | 'COLLECTION'
  | 'LENGTH'
  | 'LIMITED_MOVES'
  | 'BIRD_RESCUE'
  | 'TIMED'

export type ObstacleType =
  | 'wall'
  | 'spike'
  | 'pit'
  | 'gate'
  | 'moving'
  | 'key'
  | 'teleport'
  | 'ice'
  | 'fragile'
  | 'trappedBird'
  | 'switch'
  | 'pressurePlate'
  | 'oneWay'
  | 'pushBlock'
  | 'platform'

export type KeyColor = 'amber' | 'emerald' | 'cobalt'

export type WormSkinId = 'emerald' | 'golden' | 'cobalt' | 'berry' | 'frost'

export type BoosterType = 'SAFE_MOVE' | 'EXTRA_MOVE' | 'REMOVE_OBSTACLE'

export type BoosterInventory = {
  safeMove: number
  extraMove: number
  removeObstacle: number
}

export type GameApple = Coordinate & {
  type: AppleType
}

export type GameObstacle = Coordinate & {
  type: ObstacleType
  /** Patrol coordinates for 'moving' bird hazards or 'platform' tiles (deterministic by move turn). */
  path?: Coordinate[]
  /** Matching key/switch identifier for 'key', 'switch', 'pressurePlate', and keyed 'gate' tiles. */
  keyId?: string
  /** Key color badge for visual matching. */
  color?: KeyColor
  /** Paired portal identifier and destination coordinate for 'teleport' tiles. */
  pairId?: string
  target?: Coordinate
  /** Optional oscillation period & active offset for timed 'spike' hazards. */
  period?: number
  activeOffset?: number
  /** Unique identifier for 'trappedBird' tiles. */
  birdId?: string
  /** Allowed entry/exit travel direction for 'oneWay' gates. */
  allowedDirection?: Direction
}

export type StarThresholds = {
  threeStars: {
    maxMoves: number
    minGoldenApples: number
  }
  twoStars: {
    maxMoves: number
  }
}

export type GameLevel = {
  id: number
  name: string
  world: string
  difficulty: Difficulty
  grid: { rows: number; columns: number }
  wormStart: Coordinate[]
  apples: GameApple[]
  portal: Coordinate
  obstacles: GameObstacle[]
  objective: ObjectiveType
  /** Number of normal apples required to open the exit portal. */
  requiredApples: number
  /** Number of trapped birds that must be rescued before the portal opens. */
  requiredBirds: number
  targetLength: number
  moveLimit: number
  /** Optional time limit in seconds for timed challenges/levels. */
  timeLimitSeconds?: number
  /** Kept aligned with optimalMoves for UI/API compatibility. */
  parMoves: number
  /** 3-star optimal solution moves. */
  optimalSolution: Direction[]
  /** 1-star safe-but-worse solution moves. */
  fallbackSolution: Direction[]
  optimalMoves: number
  fallbackMoves: number
  starThresholds: StarThresholds
  /** Precomputed head coordinate trace of optimalSolution. */
  solutionPath: Coordinate[]
  /** Precomputed head coordinate trace of fallbackSolution. */
  alternatePath: Coordinate[]
  /** Optional concise tutorial tip shown when introducing a mechanic. */
  tutorialHint?: string
  /** Short challenge prompt displayed in the HUD. */
  challengeText: string
}

export type GameStatus = 'ready' | 'playing' | 'failed' | 'completed'

export type FailureCause =
  | 'edge'
  | 'moves'
  | 'time'
  | 'thorn'
  | 'pit'
  | 'tail'
  | 'bird'
  | 'beetle'

export type MoveEvent =
  | 'moved'
  | 'apple'
  | 'key'
  | 'teleport'
  | 'ice'
  | 'rescue'
  | 'blocked'
  | 'failed'
  | 'incomplete-portal'
  | 'completed'

export type ScoreBreakdown = {
  applePoints: number
  completionBase: number
  perfectBonus: number
  lowMovesBonus: number
  noReviveBonus: number
}

export type GameState = {
  worm: Coordinate[]
  remainingApples: GameApple[]
  collectedApples: number
  collectedGoldenApples?: number
  moves: number
  score: number
  status: GameStatus
  failureCause: FailureCause | null
  feedback: string
  collectedKeys?: string[]
  crackedTiles?: string[]
  collapsedTiles?: string[]
  rescuedBirds?: string[]
  pushBlocks?: Coordinate[]
  removedObstacles?: string[]
  combo?: number
  lastComboPoints?: number
  usedUndo?: boolean
  invalidAttempts?: number
  restartsCount?: number
  revivesUsed?: number
  hintsUsed?: number
  boostersUsed?: number
  extraMovesGranted?: number
  shieldCharges?: number
  bonusTimeSeconds?: number
  routeTaken?: Coordinate[]
  lastEventDetail?: string
  scoreBreakdown?: ScoreBreakdown
}

export type PlayerSettings = {
  soundEnabled: boolean
  musicEnabled: boolean
  leaderboardOptIn: boolean
  safeHint?: boolean
  hapticsEnabled?: boolean
}

