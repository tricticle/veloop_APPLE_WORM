import type {
  AppleType,
  BoosterType,
  Coordinate,
  Direction,
  FailureCause,
  GameLevel,
  GameObstacle,
  GameState,
  MoveEvent,
  ScoreBreakdown,
} from './types'

export type {
  AppleType,
  BoosterInventory,
  BoosterType,
  Coordinate,
  Difficulty,
  Direction,
  FailureCause,
  GameApple,
  GameLevel,
  GameObstacle,
  GameState,
  GameStatus,
  KeyColor,
  MoveEvent,
  ObjectiveType,
  ObstacleType,
  PlayerSettings,
  ScoreBreakdown,
  StarThresholds,
  WormSkinId,
} from './types'

export type MoveResult = { state: GameState; event: MoveEvent }

export const DIRECTION_DELTAS: Record<Direction, Coordinate> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
}

export const DIRECTIONS = Object.keys(DIRECTION_DELTAS) as Direction[]

export const samePosition = (first: Coordinate, second: Coordinate) =>
  first.x === second.x && first.y === second.y

export const coordKey = ({ x, y }: Coordinate) => `${x},${y}`

export function countNormalCollected(
  level: Pick<GameLevel, 'apples'>,
  state: Pick<GameState, 'remainingApples'>,
): number {
  const isGoalApple = (type: AppleType) => type !== 'golden'
  const totalGoal = level.apples.filter((apple) => isGoalApple(apple.type)).length
  const remainingGoal = state.remainingApples.filter((apple) => isGoalApple(apple.type)).length
  return Math.max(0, totalGoal - remainingGoal)
}

export function countGoldenCollected(
  level: Pick<GameLevel, 'apples'>,
  state: Pick<GameState, 'remainingApples'>,
): number {
  const totalGolden = level.apples.filter((apple) => apple.type === 'golden').length
  const remainingGolden = state.remainingApples.filter((apple) => apple.type === 'golden').length
  return Math.max(0, totalGolden - remainingGolden)
}

export function isTimedSpikeActive(obstacle: GameObstacle, turn: number): boolean {
  if (obstacle.type !== 'spike') return false
  if (obstacle.period && obstacle.period > 1) {
    return turn % obstacle.period === (obstacle.activeOffset ?? 0)
  }
  return true
}

export function isPressurePlateHeld(
  level: GameLevel,
  state: Pick<GameState, 'worm' | 'pushBlocks'>,
  plateId: string,
): boolean {
  const plates = level.obstacles.filter(
    (item) => item.type === 'pressurePlate' && (item.keyId ?? 'plate') === plateId,
  )
  const blocks = state.pushBlocks ?? []
  return plates.some(
    (plate) =>
      state.worm.some((seg) => samePosition(seg, plate)) ||
      blocks.some((blk) => samePosition(blk, plate)),
  )
}

export function isGateUnlocked(
  level: GameLevel,
  stateOrCollectedApples: GameState | number,
  gate?: GameObstacle,
): boolean {
  if (typeof stateOrCollectedApples === 'number') {
    if (gate?.keyId) return false
    return stateOrCollectedApples >= level.requiredApples
  }
  if (gate?.keyId) {
    if ((stateOrCollectedApples.collectedKeys ?? []).includes(gate.keyId)) {
      return true
    }
    return isPressurePlateHeld(level, stateOrCollectedApples, gate.keyId)
  }
  return countNormalCollected(level, stateOrCollectedApples) >= level.requiredApples
}

export function isPortalReady(level: GameLevel, state: GameState): boolean {
  const normalCollected = countNormalCollected(level, state)
  const birdsRescued = (state.rescuedBirds ?? []).length
  return (
    normalCollected >= level.requiredApples &&
    birdsRescued >= level.requiredBirds &&
    state.worm.length >= level.targetLength
  )
}

export function getObstaclePositionAtTurn(obstacle: GameObstacle, turn: number): Coordinate {
  if ((obstacle.type === 'moving' || obstacle.type === 'platform') && obstacle.path?.length) {
    return obstacle.path[turn % obstacle.path.length]
  }
  return obstacle
}

export function getDirectionBetween(from: Coordinate, to: Coordinate): Direction | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (dx === 1 && dy === 0) return 'right'
  if (dx === -1 && dy === 0) return 'left'
  if (dx === 0 && dy === 1) return 'down'
  if (dx === 0 && dy === -1) return 'up'
  return null
}

export function getForestBugPosition(level: GameLevel): Coordinate | null {
  if (!level.solutionPath.length && !level.alternatePath.length) {
    return null
  }
  const obstaclePositions = new Set(
    level.obstacles.flatMap((obstacle) => {
      const points = obstacle.path ? [...obstacle.path] : [obstacle]
      if (obstacle.target) points.push(obstacle.target)
      return points.map(coordKey)
    }),
  )
  const protectedPositions = new Set(
    [
      ...level.solutionPath,
      ...level.alternatePath,
      ...level.wormStart,
      ...level.apples,
      level.portal,
    ].map(coordKey),
  )

  const walkableCells = Array.from(
    { length: level.grid.rows * level.grid.columns },
    (_, index) => ({
      x: index % level.grid.columns,
      y: Math.floor(index / level.grid.columns),
    }),
  ).filter((point) => {
    const key = coordKey(point)
    return !obstaclePositions.has(key) && !protectedPositions.has(key)
  })

  const walkablePositions = new Set(walkableCells.map(coordKey))
  const deadEnds = walkableCells.filter(
    ({ x, y }) =>
      [
        { x: x + 1, y },
        { x: x - 1, y },
        { x, y: y + 1 },
        { x, y: y - 1 },
      ].filter(({ x: nx, y: ny }) => walkablePositions.has(`${nx},${ny}`)).length === 1,
  )
  const candidates = deadEnds.length ? deadEnds : walkableCells
  return candidates.length ? candidates[(level.id - 1) % candidates.length] : null
}

function failGame(state: GameState, failureCause: FailureCause, feedback: string): MoveResult {
  return {
    state: {
      ...state,
      status: 'failed',
      failureCause,
      feedback,
    },
    event: 'failed',
  }
}

export function createInitialState(level: GameLevel): GameState {
  const pushBlocks = level.obstacles
    .filter((item) => item.type === 'pushBlock')
    .map((item) => ({ x: item.x, y: item.y }))

  return {
    worm: level.wormStart.map((point) => ({ ...point })),
    remainingApples: level.apples.map((apple) => ({ ...apple })),
    collectedApples: 0,
    collectedGoldenApples: 0,
    moves: 0,
    score: 0,
    status: 'ready',
    failureCause: null,
    feedback: '',
    collectedKeys: [],
    crackedTiles: [],
    collapsedTiles: [],
    rescuedBirds: [],
    pushBlocks,
    removedObstacles: [],
    combo: 0,
    lastComboPoints: 0,
    usedUndo: false,
    invalidAttempts: 0,
    restartsCount: 0,
    revivesUsed: 0,
    hintsUsed: 0,
    boostersUsed: 0,
    extraMovesGranted: 0,
    shieldCharges: 0,
    bonusTimeSeconds: 0,
    routeTaken: level.wormStart.length ? [{ ...level.wormStart[0] }] : [],
    lastEventDetail: '',
  }
}

function findObstacleAt(
  level: GameLevel,
  pos: Coordinate,
  turn: number,
  removedObstacles: string[] = [],
): GameObstacle | undefined {
  const removed = new Set(removedObstacles)
  return level.obstacles.find(
    (item) =>
      item.type !== 'pushBlock' &&
      !removed.has(coordKey(item)) &&
      samePosition(getObstaclePositionAtTurn(item, turn), pos),
  )
}

export function moveGame(level: GameLevel, rawState: GameState, direction: Direction): MoveResult {
  const state: GameState = {
    ...rawState,
    collectedGoldenApples: rawState.collectedGoldenApples ?? countGoldenCollected(level, rawState),
    collectedKeys: rawState.collectedKeys ?? [],
    crackedTiles: rawState.crackedTiles ?? [],
    collapsedTiles: rawState.collapsedTiles ?? [],
    rescuedBirds: rawState.rescuedBirds ?? [],
    pushBlocks:
      rawState.pushBlocks ??
      level.obstacles
        .filter((item) => item.type === 'pushBlock')
        .map((item) => ({ x: item.x, y: item.y })),
    removedObstacles: rawState.removedObstacles ?? [],
    combo: rawState.combo ?? 0,
    usedUndo: rawState.usedUndo ?? false,
    invalidAttempts: rawState.invalidAttempts ?? 0,
    revivesUsed: rawState.revivesUsed ?? 0,
    hintsUsed: rawState.hintsUsed ?? 0,
    boostersUsed: rawState.boostersUsed ?? 0,
    extraMovesGranted: rawState.extraMovesGranted ?? 0,
    shieldCharges: rawState.shieldCharges ?? 0,
    bonusTimeSeconds: rawState.bonusTimeSeconds ?? 0,
    routeTaken: rawState.routeTaken ?? (rawState.worm[0] ? [{ ...rawState.worm[0] }] : []),
  }

  if (state.status === 'failed' || state.status === 'completed') {
    return { state, event: 'blocked' }
  }
  const effectiveMoveLimit = level.moveLimit + (state.extraMovesGranted ?? 0)
  if (state.moves >= effectiveMoveLimit) {
    return failGame(state, 'moves', 'No moves left. Undo a step, watch an ad for +5 moves, or restart.')
  }

  const delta = DIRECTION_DELTAS[direction]
  const nextTurn = state.moves + 1
  const beetle = getForestBugPosition(level)

  let worm = state.worm.map((p) => ({ ...p }))
  let remainingApples = state.remainingApples.map((a) => ({ ...a }))
  const collectedKeys = [...(state.collectedKeys ?? [])]
  const crackedTiles = [...(state.crackedTiles ?? [])]
  const collapsedTiles = [...(state.collapsedTiles ?? [])]
  const rescuedBirds = [...(state.rescuedBirds ?? [])]
  const pushBlocks = (state.pushBlocks ?? []).map((p) => ({ ...p }))
  const removedObstacles = [...(state.removedObstacles ?? [])]
  const routeTaken = [...(state.routeTaken ?? [])]

  let collectedApples = state.collectedApples
  let collectedGoldenApples = state.collectedGoldenApples ?? 0
  let score = state.score
  let combo = state.combo ?? 0
  let lastComboPoints = 0
  let shieldCharges = state.shieldCharges ?? 0
  let bonusTimeSeconds = state.bonusTimeSeconds ?? 0
  let extraMovesGranted = state.extraMovesGranted ?? 0

  let ateAppleThisTurn = false
  let pickedKeyThisTurn = false
  let rescuedBirdThisTurn = false
  let teleportedThisTurn = false
  let slidOnIceThisTurn = false
  let shieldSavedThisTurn = false
  let pushedBlockThisTurn = false
  let lastAppleType: AppleType | null = null
  let gateUnlockedFeedback = ''
  let mysteryDetail = ''

  const resolveSingleStep = (
    targetHead: Coordinate,
    isInitialStep: boolean,
  ):
    | { outcome: 'ok'; landedObstacle: GameObstacle | undefined; stopSliding: boolean }
    | { outcome: 'stop-slide' }
    | { outcome: 'blocked'; feedback: string }
    | { outcome: 'fail'; cause: FailureCause; feedback: string } => {
    const outsideBoard =
      targetHead.x < 0 ||
      targetHead.x >= level.grid.columns ||
      targetHead.y < 0 ||
      targetHead.y >= level.grid.rows

    if (outsideBoard) {
      if (isInitialStep) {
        return {
          outcome: 'fail',
          cause: 'edge',
          feedback: 'The worm slipped off the edge of the board.',
        }
      }
      return { outcome: 'stop-slide' }
    }

    // Handle pushable timber crate before obstacle collisions
    const blockIdx = pushBlocks.findIndex((blk) => samePosition(blk, targetHead))
    if (blockIdx >= 0) {
      const pushDest = { x: targetHead.x + delta.x, y: targetHead.y + delta.y }
      const pushOut =
        pushDest.x < 0 ||
        pushDest.x >= level.grid.columns ||
        pushDest.y < 0 ||
        pushDest.y >= level.grid.rows
      const destObs = pushOut ? undefined : findObstacleAt(level, pushDest, nextTurn, removedObstacles)
      const destHasBlock = pushBlocks.some((b, idx) => idx !== blockIdx && samePosition(b, pushDest))
      const destHasWorm = worm.some((seg) => samePosition(seg, pushDest))
      const destHasApple = remainingApples.some((a) => samePosition(a, pushDest))
      const destBlocked =
        pushOut ||
        destHasBlock ||
        destHasWorm ||
        destHasApple ||
        destObs?.type === 'wall' ||
        destObs?.type === 'gate' ||
        destObs?.type === 'moving' ||
        samePosition(level.portal, pushDest)

      if (destBlocked) {
        if (!isInitialStep) return { outcome: 'stop-slide' }
        return {
          outcome: 'blocked',
          feedback: 'The timber crate cannot slide any further in that direction.',
        }
      }
      if (destObs?.type === 'pit') {
        // Pushing crate into a hollow fills it and consumes crate
        pushBlocks.splice(blockIdx, 1)
        removedObstacles.push(coordKey(destObs))
      } else {
        pushBlocks[blockIdx] = pushDest
      }
      pushedBlockThisTurn = true
    }

    const obstacle = findObstacleAt(level, targetHead, nextTurn, removedObstacles)

    if (
      obstacle?.type === 'oneWay' &&
      obstacle.allowedDirection &&
      obstacle.allowedDirection !== direction
    ) {
      if (!isInitialStep) return { outcome: 'stop-slide' }
      return {
        outcome: 'blocked',
        feedback: `One-way wind arch only allows moving ${obstacle.allowedDirection}.`,
      }
    }

    const gateLocked =
      obstacle?.type === 'gate' &&
      !isGateUnlocked(
        level,
        {
          ...state,
          worm,
          pushBlocks,
          remainingApples,
          collectedKeys,
          collectedApples,
        },
        obstacle,
      )

    if (obstacle?.type === 'wall' || obstacle?.type === 'moving' || gateLocked) {
      if (!isInitialStep) {
        return { outcome: 'stop-slide' }
      }
      let feedback = 'A carved wooden wall blocks that tile.'
      if (obstacle?.type === 'gate') {
        if (obstacle.keyId) {
          const colorName = obstacle.color ?? 'brass'
          feedback = `This ${colorName} gate needs its matching key or pressure plate.`
        } else {
          const normalDone = countNormalCollected(level, { remainingApples })
          const remaining = Math.max(1, level.requiredApples - normalDone)
          feedback = `The mossy gate needs ${remaining} more ${remaining === 1 ? 'apple' : 'apples'} to unlock.`
        }
      } else if (obstacle?.type === 'moving') {
        feedback = 'A forest bird swooped across that tile.'
      }
      return { outcome: 'blocked', feedback }
    }

    const targetKey = coordKey(targetHead)
    if (collapsedTiles.includes(targetKey)) {
      if (shieldCharges > 0) {
        shieldCharges -= 1
        shieldSavedThisTurn = true
      } else {
        return {
          outcome: 'fail',
          cause: 'pit',
          feedback: 'The cracked plank already collapsed into a hollow!',
        }
      }
    }

    if (obstacle?.type === 'pit') {
      if (shieldCharges > 0) {
        shieldCharges -= 1
        shieldSavedThisTurn = true
      } else {
        return {
          outcome: 'fail',
          cause: 'pit',
          feedback: 'The worm fell into a burrow hollow.',
        }
      }
    }

    if (obstacle?.type === 'spike' && isTimedSpikeActive(obstacle, nextTurn)) {
      if (shieldCharges > 0) {
        shieldCharges -= 1
        shieldSavedThisTurn = true
      } else {
        return {
          outcome: 'fail',
          cause: 'thorn',
          feedback: 'A bramble patch ended this run.',
        }
      }
    }

    if (beetle && samePosition(beetle, targetHead)) {
      if (shieldCharges > 0) {
        shieldCharges -= 1
        shieldSavedThisTurn = true
      } else {
        return {
          outcome: 'fail',
          cause: 'beetle',
          feedback: 'A hungry jungle beetle nipped the worm.',
        }
      }
    }

    const apple = remainingApples.find((item) => samePosition(item, targetHead))
    const growAmount = apple ? (apple.type === 'mega' ? 2 : 1) : 0
    const growing = growAmount > 0
    const occupiedBody = growing ? worm : worm.slice(0, -1)

    if (occupiedBody.some((segment) => samePosition(segment, targetHead))) {
      return {
        outcome: 'fail',
        cause: 'tail',
        feedback: 'You crossed your own tail.',
      }
    }

    // Advance worm head (Mega apple expands +2 segments cleanly)
    const nextWorm = [targetHead, ...worm.slice(0, growing ? worm.length : -1)]
    if (growAmount > 1 && worm.length > 0) {
      nextWorm.push({ ...worm[worm.length - 1] })
    }
    worm = nextWorm
    routeTaken.push({ ...targetHead })

    if (apple) {
      remainingApples = remainingApples.filter((item) => !samePosition(item, apple))
      ateAppleThisTurn = true
      lastAppleType = apple.type
      const prevNormal = countNormalCollected(level, {
        remainingApples: [...remainingApples, apple],
      })
      collectedApples += 1
      if (apple.type === 'golden') {
        collectedGoldenApples += 1
      }
      combo += 1
      let basePoints = 10
      if (apple.type === 'golden') basePoints = 50
      else if (apple.type === 'mega') basePoints = 40
      else if (apple.type === 'time') {
        basePoints = 25
        bonusTimeSeconds += 12
        extraMovesGranted += 2
      } else if (apple.type === 'mystery') {
        basePoints = 35
        const roll = (nextTurn + apple.x + apple.y) % 3
        if (roll === 0) {
          extraMovesGranted += 3
          mysteryDetail = 'Mystery Crate: +3 Moves!'
        } else if (roll === 1) {
          shieldCharges += 1
          mysteryDetail = 'Mystery Shield Activated!'
        } else {
          basePoints += 65
          mysteryDetail = 'Mystery Jackpot: +65 Pts!'
        }
      }
      const streakBonus = combo > 1 ? (combo - 1) * 5 : 0
      const gained = basePoints + streakBonus
      score += gained
      lastComboPoints += gained

      const nextNormal = countNormalCollected(level, { remainingApples })
      if (prevNormal < level.requiredApples && nextNormal >= level.requiredApples) {
        const hasAppleGate = level.obstacles.some((item) => item.type === 'gate' && !item.keyId)
        if (hasAppleGate) {
          gateUnlockedFeedback = 'Mossy gates & trail unlocked!'
        }
      }
    }

    if ((obstacle?.type === 'key' || obstacle?.type === 'switch') && obstacle.keyId && !collectedKeys.includes(obstacle.keyId)) {
      collectedKeys.push(obstacle.keyId)
      pickedKeyThisTurn = true
      score += 15
      gateUnlockedFeedback =
        obstacle.type === 'switch'
          ? `Lever pulled — ${obstacle.color ?? 'amber'} gate opened!`
          : `Picked up the ${obstacle.color ?? 'brass'} key — gate unlocked!`
    }

    if (obstacle?.type === 'trappedBird' && obstacle.birdId && !rescuedBirds.includes(obstacle.birdId)) {
      rescuedBirds.push(obstacle.birdId)
      rescuedBirdThisTurn = true
      score += 30
    }

    if (obstacle?.type === 'fragile' && !crackedTiles.includes(targetKey)) {
      crackedTiles.push(targetKey)
    }

    // Handle paired teleport pad
    if (obstacle?.type === 'teleport' && obstacle.target) {
      const dest = { ...obstacle.target }
      const destKey = coordKey(dest)
      if (collapsedTiles.includes(destKey)) {
        return {
          outcome: 'fail',
          cause: 'pit',
          feedback: 'The exit portal pad landed on a collapsed plank!',
        }
      }
      if (worm.slice(1).some((segment) => samePosition(segment, dest))) {
        return {
          outcome: 'fail',
          cause: 'tail',
          feedback: 'Your tail was blocking the paired warp pad.',
        }
      }
      worm = [dest, ...worm.slice(1)]
      routeTaken.push({ ...dest })
      teleportedThisTurn = true
      return {
        outcome: 'ok',
        landedObstacle: findObstacleAt(level, dest, nextTurn, removedObstacles),
        stopSliding: true,
      }
    }

    const normalDoneNow = countNormalCollected(level, { remainingApples })
    const portalReadyNow =
      normalDoneNow >= level.requiredApples &&
      rescuedBirds.length >= level.requiredBirds &&
      worm.length >= level.targetLength

    if (samePosition(worm[0], level.portal) && portalReadyNow) {
      return { outcome: 'ok', landedObstacle: obstacle, stopSliding: true }
    }

    return {
      outcome: 'ok',
      landedObstacle: obstacle,
      stopSliding: obstacle?.type !== 'ice',
    }
  }

  const initialTarget = { x: worm[0].x + delta.x, y: worm[0].y + delta.y }
  const firstStep = resolveSingleStep(initialTarget, true)

  if (firstStep.outcome === 'blocked') {
    return {
      state: {
        ...state,
        invalidAttempts: (state.invalidAttempts ?? 0) + 1,
        feedback: firstStep.feedback,
      },
      event: 'blocked',
    }
  }
  if (firstStep.outcome === 'fail') {
    return failGame(state, firstStep.cause, firstStep.feedback)
  }

  let shouldContinueSliding =
    firstStep.outcome === 'ok' &&
    !firstStep.stopSliding &&
    firstStep.landedObstacle?.type === 'ice'

  const maxSlideSteps = level.grid.columns + level.grid.rows + 2
  let slideCount = 0
  while (shouldContinueSliding && slideCount < maxSlideSteps) {
    slideCount += 1
    const slideTarget = { x: worm[0].x + delta.x, y: worm[0].y + delta.y }
    const slideStep = resolveSingleStep(slideTarget, false)
    if (slideStep.outcome === 'stop-slide') {
      break
    }
    if (slideStep.outcome === 'fail') {
      return failGame(state, slideStep.cause, slideStep.feedback)
    }
    if (slideStep.outcome === 'ok') {
      slidOnIceThisTurn = true
      shouldContinueSliding = !slideStep.stopSliding && slideStep.landedObstacle?.type === 'ice'
    } else {
      break
    }
  }

  for (const tileKey of crackedTiles) {
    if (!collapsedTiles.includes(tileKey) && !worm.some((seg) => coordKey(seg) === tileKey)) {
      collapsedTiles.push(tileKey)
    }
  }

  const movingBlockHit = level.obstacles.some((item) => {
    if (item.type !== 'moving' || !item.path?.length) return false
    const position = getObstaclePositionAtTurn(item, nextTurn)
    return worm.some((segment) => samePosition(segment, position))
  })
  if (movingBlockHit) {
    if (shieldCharges > 0) {
      shieldCharges -= 1
      shieldSavedThisTurn = true
    } else {
      return failGame(state, 'bird', 'A forest bird swooped across your trail.')
    }
  }

  const headNow = worm[0]
  const reachedPortal = samePosition(headNow, level.portal)
  const normalCollected = countNormalCollected(level, { remainingApples })
  const objectiveComplete =
    normalCollected >= level.requiredApples &&
    rescuedBirds.length >= level.requiredBirds &&
    worm.length >= level.targetLength

  if (reachedPortal && objectiveComplete) {
    const provisionalState: GameState = {
      ...state,
      worm,
      remainingApples,
      collectedApples,
      collectedGoldenApples,
      moves: nextTurn,
      score,
      status: 'completed',
      failureCause: null,
      collectedKeys,
      crackedTiles,
      collapsedTiles,
      rescuedBirds,
      pushBlocks,
      removedObstacles,
      combo,
      lastComboPoints,
      usedUndo: state.usedUndo ?? false,
      shieldCharges,
      bonusTimeSeconds,
      extraMovesGranted,
      routeTaken,
    }
    const stars = calculateStars(level, provisionalState)
    const completionBase = 100
    const perfectBonus = stars === 3 && !(state.usedUndo ?? false) ? 250 : 0
    const lowMovesBonus = Math.max(0, (level.starThresholds.twoStars.maxMoves - nextTurn) * 15)
    const noReviveBonus = (state.revivesUsed ?? 0) === 0 ? 50 : 0
    const scoreBreakdown: ScoreBreakdown = {
      applePoints: score,
      completionBase,
      perfectBonus,
      lowMovesBonus,
      noReviveBonus,
    }
    const totalScore = score + completionBase + perfectBonus + lowMovesBonus + noReviveBonus

    return {
      state: {
        ...provisionalState,
        score: totalScore,
        scoreBreakdown,
        feedback: 'Portal reached. Level complete!',
        lastEventDetail: lastComboPoints > 0 ? `+${lastComboPoints}` : `+${completionBase}`,
      },
      event: 'completed',
    }
  }

  let feedback = ''
  if (shieldSavedThisTurn) {
    feedback = 'Safe Move shield absorbed a hazard!'
  } else if (reachedPortal) {
    const missingParts: string[] = []
    const remApples = Math.max(0, level.requiredApples - normalCollected)
    const remBirds = Math.max(0, level.requiredBirds - rescuedBirds.length)
    const remLen = Math.max(0, level.targetLength - worm.length)
    if (remApples > 0) missingParts.push(`${remApples} more ${remApples === 1 ? 'apple' : 'apples'}`)
    if (remBirds > 0) missingParts.push(`${remBirds} trapped ${remBirds === 1 ? 'bird' : 'birds'}`)
    if (remLen > 0 && remApples === 0) missingParts.push(`${remLen} more growth`)
    feedback = `Collect ${missingParts.join(' and ')} to open the portal.`
  } else if (ateAppleThisTurn) {
    const streakText = combo > 1 ? ` (${combo}x streak!)` : ''
    if (gateUnlockedFeedback) {
      feedback = `${lastAppleType === 'golden' ? 'Golden apple!' : 'Apple eaten!'}${streakText} ${gateUnlockedFeedback}`
    } else if (lastAppleType === 'golden') {
      feedback = `Golden apple collected! +${lastComboPoints} pts${streakText}`
    } else if (lastAppleType === 'time') {
      feedback = `Chrono apple! +12s & +2 moves (+${lastComboPoints} pts)`
    } else if (lastAppleType === 'mega') {
      feedback = `Mega apple! +2 worm length (+${lastComboPoints} pts)`
    } else if (lastAppleType === 'mystery') {
      feedback = `${mysteryDetail} (+${lastComboPoints} pts)`
    } else {
      feedback = `Apple collected! +${lastComboPoints} pts${streakText}`
    }
  } else if (rescuedBirdThisTurn) {
    const remBirds = Math.max(0, level.requiredBirds - rescuedBirds.length)
    feedback =
      remBirds === 0
        ? 'Bird friend freed! Head for the portal!'
        : `Bird friend freed! ${remBirds} more to rescue.`
  } else if (pickedKeyThisTurn) {
    feedback = gateUnlockedFeedback || 'Key collected!'
  } else if (pushedBlockThisTurn) {
    feedback = 'Pushed timber crate forward.'
  } else if (teleportedThisTurn) {
    feedback = 'Warped across the paired stone pads!'
  } else if (slidOnIceThisTurn) {
    feedback = 'Slid smoothly across the frost tiles.'
  }

  const event: MoveEvent = ateAppleThisTurn
    ? 'apple'
    : rescuedBirdThisTurn
      ? 'rescue'
      : pickedKeyThisTurn
        ? 'key'
        : teleportedThisTurn
          ? 'teleport'
          : slidOnIceThisTurn
            ? 'ice'
            : reachedPortal
              ? 'incomplete-portal'
              : 'moved'

  return {
    state: {
      ...state,
      worm,
      remainingApples,
      collectedApples,
      collectedGoldenApples,
      moves: nextTurn,
      score,
      status: 'playing',
      failureCause: null,
      feedback,
      collectedKeys,
      crackedTiles,
      collapsedTiles,
      rescuedBirds,
      pushBlocks,
      removedObstacles,
      combo,
      lastComboPoints,
      usedUndo: state.usedUndo ?? false,
      shieldCharges,
      bonusTimeSeconds,
      extraMovesGranted,
      routeTaken,
      lastEventDetail: lastComboPoints > 0 ? `+${lastComboPoints}` : '',
    },
    event,
  }
}

export function applyBoosterEffect(
  level: GameLevel,
  state: GameState,
  booster: BoosterType,
): { nextState: GameState; applied: boolean; detail: string } {
  if (state.status === 'completed' || state.status === 'failed') {
    return { nextState: state, applied: false, detail: 'Round is not active.' }
  }
  const boostersUsed = (state.boostersUsed ?? 0) + 1
  if (booster === 'SAFE_MOVE') {
    return {
      applied: true,
      detail: 'Safe Move shield activated (protects against next hazard)!',
      nextState: {
        ...state,
        shieldCharges: (state.shieldCharges ?? 0) + 1,
        boostersUsed,
        feedback: 'Safe Move shield armed for 1 hazard.',
      },
    }
  }
  if (booster === 'EXTRA_MOVE') {
    return {
      applied: true,
      detail: '+5 Extra Moves added to this level!',
      nextState: {
        ...state,
        extraMovesGranted: (state.extraMovesGranted ?? 0) + 5,
        boostersUsed,
        feedback: '+5 bonus moves granted!',
      },
    }
  }
  // REMOVE_OBSTACLE: clears nearest adjacent destructible hazard (spike/pit/wall-non-border)
  const head = state.worm[0]
  const removed = new Set(state.removedObstacles ?? [])
  const candidates = DIRECTIONS.map((dir) => ({
    x: head.x + DIRECTION_DELTAS[dir].x,
    y: head.y + DIRECTION_DELTAS[dir].y,
  }))
  const targetObs = level.obstacles.find((obs) => {
    if (removed.has(coordKey(obs))) return false
    if (obs.x === 0 || obs.y === 0 || obs.x === level.grid.columns - 1 || obs.y === level.grid.rows - 1) {
      return false
    }
    if (!['spike', 'pit', 'wall', 'gate'].includes(obs.type)) return false
    return candidates.some((c) => samePosition(c, obs))
  })
  if (!targetObs) {
    return {
      nextState: state,
      applied: false,
      detail: 'Step beside a spike, hollow, gate, or inner wall first.',
    }
  }
  removed.add(coordKey(targetObs))
  return {
    applied: true,
    detail: `Cleared nearby ${targetObs.type}!`,
    nextState: {
      ...state,
      removedObstacles: [...removed],
      boostersUsed,
      feedback: `Booster cleared nearby ${targetObs.type}!`,
    },
  }
}

export function reviveStateFromCheckpoint(
  _level: GameLevel,
  checkpoint: GameState,
  currentState: GameState,
  extraMoves = 5,
): GameState {
  const base = checkpoint.worm?.length ? checkpoint : currentState
  const wasMoveOrTimeFail = currentState.failureCause === 'moves' || currentState.failureCause === 'time'
  return {
    ...base,
    status: 'playing',
    failureCause: null,
    revivesUsed: (currentState.revivesUsed ?? 0) + 1,
    extraMovesGranted: (base.extraMovesGranted ?? 0) + (wasMoveOrTimeFail ? extraMoves : 0),
    bonusTimeSeconds: (base.bonusTimeSeconds ?? 0) + (currentState.failureCause === 'time' ? 20 : 0),
    feedback: wasMoveOrTimeFail
      ? `Revived with +${extraMoves} extra moves!`
      : 'Revived safely at last checkpoint!',
  }
}

export function getStarThresholds(level: GameLevel) {
  return {
    threeStars: level.starThresholds.threeStars.maxMoves,
    minGoldenApples: level.starThresholds.threeStars.minGoldenApples,
    twoStars: level.starThresholds.twoStars.maxMoves,
  }
}

/**
 * Computes stars fairly from the actual completed run state (moves, normal apples,
 * golden apples, and birds rescued) rather than matching a hardcoded path identity.
 */
export function calculateStars(level: GameLevel, runOrMoves: GameState | number): number {
  if (typeof runOrMoves === 'number') {
    if (runOrMoves <= level.starThresholds.threeStars.maxMoves && level.starThresholds.threeStars.minGoldenApples === 0) {
      return 3
    }
    if (runOrMoves <= level.starThresholds.twoStars.maxMoves) return 2
    return 1
  }

  const normalDone = countNormalCollected(level, runOrMoves)
  const goldenDone = countGoldenCollected(level, runOrMoves)
  const birdsDone = (runOrMoves.rescuedBirds ?? []).length

  if (normalDone < level.requiredApples || birdsDone < level.requiredBirds) {
    return 0
  }

  const { threeStars, twoStars } = level.starThresholds

  if (
    runOrMoves.moves <= threeStars.maxMoves &&
    goldenDone >= threeStars.minGoldenApples
  ) {
    return 3
  }

  const earnedBonusGolden = threeStars.minGoldenApples > 0 && goldenDone >= threeStars.minGoldenApples
  if (runOrMoves.moves <= twoStars.maxMoves || earnedBonusGolden) {
    return 2
  }

  return 1
}

export function simulateMoves(level: GameLevel, moves: Direction[]): MoveResult {
  let current = createInitialState(level)
  for (const dir of moves) {
    const res = moveGame(level, current, dir)
    current = res.state
    if (res.event === 'blocked' || res.event === 'failed') {
      return res
    }
    if (res.event === 'completed') {
      return res
    }
  }
  return { state: current, event: 'moved' }
}

export function computeCoordinatePath(level: GameLevel, moves: Direction[]): Coordinate[] {
  const res = simulateMoves(level, moves)
  if (res.state.routeTaken?.length) {
    return res.state.routeTaken
  }
  return [{ ...level.wormStart[0] }]
}

/**
 * Finds the next hint direction.
 * - 'optimal': prioritizes matching optimalSolution (3-star route), then falls back to state-space BFS seeking 3★.
 * - 'safe': prioritizes matching fallbackSolution (1-star safe route), then falls back to state-space BFS seeking any clear.
 */
export function findHintDirection(
  level: GameLevel,
  state: GameState,
  mode: 'optimal' | 'safe' = 'optimal',
): Direction | null {
  if (state.status === 'failed' || state.status === 'completed') return null

  const preferredMoves = mode === 'safe' ? level.fallbackSolution : level.optimalSolution
  if (state.moves < preferredMoves.length) {
    const prefixSim = simulateMoves(level, preferredMoves.slice(0, state.moves))
    if (
      prefixSim.state.status !== 'failed' &&
      samePosition(prefixSim.state.worm[0], state.worm[0]) &&
      prefixSim.state.worm.length === state.worm.length &&
      prefixSim.state.collectedApples === state.collectedApples &&
      (prefixSim.state.collectedKeys?.length ?? 0) === (state.collectedKeys?.length ?? 0) &&
      (prefixSim.state.rescuedBirds?.length ?? 0) === (state.rescuedBirds?.length ?? 0)
    ) {
      return preferredMoves[state.moves]
    }
  }

  type QueueNode = { simState: GameState; firstDir: Direction | null }
  const queue: QueueNode[] = [{ simState: state, firstDir: null }]
  const stateHash = (s: GameState) =>
    [
      coordKey(s.worm[0]),
      s.worm.length,
      s.remainingApples.map(coordKey).sort().join(';'),
      (s.collectedKeys ?? []).slice().sort().join(';'),
      (s.rescuedBirds ?? []).slice().sort().join(';'),
      (s.pushBlocks ?? []).map(coordKey).sort().join(';'),
      (s.removedObstacles ?? []).slice().sort().join(';'),
      (s.crackedTiles ?? []).slice().sort().join(';'),
      (s.collapsedTiles ?? []).slice().sort().join(';'),
      s.moves % 6,
    ].join('|')

  const visited = new Set<string>([stateHash(state)])
  let bestSafeDirection: Direction | null = null
  let expansions = 0
  const maxExpansions = 3000

  while (queue.length > 0 && expansions < maxExpansions) {
    const node = queue.shift()!
    expansions += 1

    for (const direction of DIRECTIONS) {
      const res = moveGame(level, node.simState, direction)
      if (res.event === 'blocked' || res.event === 'failed') continue
      const firstDir = node.firstDir ?? direction

      if (res.event === 'completed') {
        const stars = calculateStars(level, res.state)
        if (mode === 'safe' || stars === 3) {
          return firstDir
        }
        bestSafeDirection ??= firstDir
        continue
      }

      const key = stateHash(res.state)
      if (!visited.has(key)) {
        visited.add(key)
        queue.push({ simState: res.state, firstDir })
      }
    }
  }

  return bestSafeDirection
}
