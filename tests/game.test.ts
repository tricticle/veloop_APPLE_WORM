import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyBoosterEffect,
  calculateStars,
  coordKey,
  countGoldenCollected,
  createInitialState,
  findHintDirection,
  moveGame,
  reviveStateFromCheckpoint,
  simulateMoves,
} from '../lib/game/engine'
import {
  BONUS_LEVELS,
  getDailyChallengeLevel,
  INVALID_LEVEL_ERRORS,
  LEVELS,
  validateLevelDualPaths,
} from '../lib/game/levels'
import {
  computeCrawlingWormPoints,
  computeWormRail,
  getContinuousHeadDirection,
  getCrawlWaveParams,
} from '../lib/game/worm-motion'
import { adProviderAdapter, createChallengeToken } from '../services/ads/adProviderAdapter'
import type { GameLevel } from '../lib/game/types'

function makeTestLevel(overrides: Partial<GameLevel>): GameLevel {
  return {
    id: 999,
    name: 'Mechanic Unit Test',
    world: 'Test Grove',
    difficulty: 'BEGINNER',
    grid: { rows: 5, columns: 5 },
    wormStart: [
      { x: 1, y: 2 },
      { x: 0, y: 2 },
    ],
    apples: [{ x: 2, y: 2, type: 'normal' }],
    portal: { x: 4, y: 2 },
    obstacles: [],
    objective: 'CLASSIC',
    requiredApples: 1,
    requiredBirds: 0,
    targetLength: 2,
    moveLimit: 20,
    parMoves: 4,
    optimalMoves: 4,
    fallbackMoves: 8,
    optimalSolution: ['right', 'right', 'right'],
    fallbackSolution: ['up', 'right', 'down', 'right', 'right'],
    starThresholds: {
      threeStars: { maxMoves: 4, minGoldenApples: 0 },
      twoStars: { maxMoves: 6 },
    },
    solutionPath: [],
    alternatePath: [],
    challengeText: 'Reach the exit',
    ...overrides,
  }
}

describe('Dual-Path 50-Level + 5 Bonus Level Catalog Validation', () => {
  it('includes 50 valid main levels and 5 bonus levels with zero validation errors', () => {
    assert.equal(LEVELS.length, 50)
    assert.equal(BONUS_LEVELS.length, 5)
    assert.equal(INVALID_LEVEL_ERRORS.length, 0)
  })

  it('verifies every campaign and bonus level has 3★ optimal strictly better than 1★ fallback', () => {
    for (const level of [...LEVELS, ...BONUS_LEVELS]) {
      const check = validateLevelDualPaths(level)
      assert.equal(check.valid, true, `Level ${level.id} (${level.name}) invalid: ${check.reason}`)

      const opt = simulateMoves(level, level.optimalSolution)
      const fb = simulateMoves(level, level.fallbackSolution)
      assert.equal(opt.state.status, 'completed')
      assert.equal(fb.state.status, 'completed')
      assert.equal(calculateStars(level, opt.state), 3)
      assert.equal(calculateStars(level, fb.state), 1)

      const optGolden = countGoldenCollected(level, opt.state)
      const fbGolden = countGoldenCollected(level, fb.state)
      assert.ok(
        opt.state.moves < fb.state.moves || optGolden > fbGolden,
        `Level ${level.id} optimal is not strictly better than fallback`,
      )
    }
  })

  it('generates deterministic daily challenge levels by date key', () => {
    const d1 = getDailyChallengeLevel('2026-12-14')
    const d2 = getDailyChallengeLevel('2026-12-14')
    assert.equal(d1.id, d2.id)
    assert.ok(d1.id >= 1000)
    const sim = simulateMoves(d1, d1.optimalSolution)
    assert.equal(sim.state.status, 'completed')
  })

  it('ensures Levels 1-20 are individually authored distinct layouts (no shared templates)', () => {
    const fingerprints = new Set<string>()
    for (const level of LEVELS.slice(0, 20)) {
      const fp = JSON.stringify({
        grid: level.grid,
        wormStart: level.wormStart,
        portal: level.portal,
        apples: level.apples,
        obstacles: level.obstacles,
      })
      assert.equal(fingerprints.has(fp), false, `Level ${level.id} shares an identical layout`)
      fingerprints.add(fp)
    }
  })
})

describe('Run-Based Star Scoring & Completion Breakdown', () => {
  it('awards 3★, 2★, 1★ fallback, and computes full scoreBreakdown on completion', () => {
    const level = makeTestLevel({
      apples: [
        { x: 2, y: 2, type: 'normal' },
        { x: 2, y: 1, type: 'golden' },
      ],
      starThresholds: {
        threeStars: { maxMoves: 5, minGoldenApples: 1 },
        twoStars: { maxMoves: 6 },
      },
    })

    const incomplete = createInitialState(level)
    assert.equal(calculateStars(level, incomplete), 0)

    const threeStarState = {
      ...incomplete,
      moves: 5,
      remainingApples: [],
      status: 'completed' as const,
    }
    assert.equal(calculateStars(level, threeStarState), 3)

    const twoStarFast = {
      ...incomplete,
      moves: 4,
      remainingApples: [{ x: 2, y: 1, type: 'golden' as const }],
      status: 'completed' as const,
    }
    assert.equal(calculateStars(level, twoStarFast), 2)

    const twoStarGolden = {
      ...incomplete,
      moves: 8,
      remainingApples: [],
      status: 'completed' as const,
    }
    assert.equal(calculateStars(level, twoStarGolden), 2)

    const oneStarFallback = {
      ...incomplete,
      moves: 9,
      remainingApples: [{ x: 2, y: 1, type: 'golden' as const }],
      status: 'completed' as const,
    }
    assert.equal(calculateStars(level, oneStarFallback), 1)

    // Score breakdown verification on LEVELS[0]
    const winRes = simulateMoves(LEVELS[0], LEVELS[0].optimalSolution)
    assert.ok(winRes.state.scoreBreakdown)
    assert.equal(winRes.state.scoreBreakdown!.completionBase, 100)
    assert.equal(winRes.state.scoreBreakdown!.perfectBonus, 250)
    assert.equal(winRes.state.scoreBreakdown!.noReviveBonus, 50)
  })
})

describe('Extended VELoop Mechanics (Apples, Switches, Crates, Shields & Revive)', () => {
  it('handles mega (+2 length), time (+2 moves/+12s), and mystery apples', () => {
    const level = makeTestLevel({
      grid: { rows: 3, columns: 7 },
      wormStart: [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      apples: [
        { x: 2, y: 1, type: 'mega' },
        { x: 3, y: 1, type: 'time' },
        { x: 4, y: 1, type: 'mystery' },
      ],
      requiredApples: 0,
      portal: { x: 6, y: 1 },
    })
    let state = createInitialState(level)
    state = moveGame(level, state, 'right').state // mega: length 2 -> 4
    assert.equal(state.worm.length, 4)

    state = moveGame(level, state, 'right').state // time: +2 moves, +12s
    assert.equal(state.extraMovesGranted, 2)
    assert.equal(state.bonusTimeSeconds, 12)

    state = moveGame(level, state, 'right').state // mystery
    assert.ok(
      (state.extraMovesGranted ?? 0) >= 5 ||
        (state.shieldCharges ?? 0) >= 1 ||
        state.score >= 150,
    )
  })

  it('supports switches, pressure plates with pushable crates, and one-way wind arches', () => {
    const level = makeTestLevel({
      grid: { rows: 4, columns: 6 },
      wormStart: [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      apples: [],
      requiredApples: 0,
      portal: { x: 5, y: 1 },
      obstacles: [
        { x: 2, y: 1, type: 'switch', keyId: 'sw-1' },
        { x: 3, y: 1, type: 'gate', keyId: 'sw-1' },
        { x: 2, y: 2, type: 'pushBlock' },
        { x: 3, y: 2, type: 'pressurePlate', keyId: 'pp-1' },
        { x: 4, y: 1, type: 'gate', keyId: 'pp-1' },
      ],
    })
    let state = createInitialState(level)
    // Flip switch at (2,1) -> unlocks gate (3,1)
    const sw = moveGame(level, state, 'right')
    assert.equal(sw.event, 'key')
    state = sw.state
    const passSwGate = moveGame(level, state, 'right')
    assert.equal(passSwGate.event, 'moved')

    // Gate (4,1) is still locked until crate sits on pressure plate (3,2)
    const lockedPlateGate = moveGame(level, passSwGate.state, 'right')
    assert.equal(lockedPlateGate.event, 'blocked')

    // Push crate from (2,2) right onto pressure plate (3,2), then loop back to row 1 and clear!
    state = createInitialState(level)
    state = moveGame(level, state, 'down').state // (1,2)
    const pushRes = moveGame(level, state, 'right') // pushes block onto (3,2) pressure plate!
    assert.deepEqual(pushRes.state.pushBlocks?.[0], { x: 3, y: 2 })
    state = moveGame(level, pushRes.state, 'up').state // (2,1)
    state = moveGame(level, state, 'right').state // (3,1)
    const thruPlateGate = moveGame(level, state, 'right') // (4,1) now unlocked by pressure plate!
    assert.equal(thruPlateGate.event, 'moved')
    const win = moveGame(level, thruPlateGate.state, 'right') // portal (5,1)
    assert.equal(win.event, 'completed')

    // One-way direction block check
    const oneWayLevel = makeTestLevel({
      apples: [],
      requiredApples: 0,
      obstacles: [{ x: 2, y: 2, type: 'oneWay', allowedDirection: 'up' }],
    })
    const owBlocked = moveGame(oneWayLevel, createInitialState(oneWayLevel), 'right')
    assert.equal(owBlocked.event, 'blocked')
  })

  it('absorbs hazard damage with Safe Move Shield booster and revives from checkpoints', () => {
    const hazardLevel = makeTestLevel({
      grid: { rows: 3, columns: 5 },
      wormStart: [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      apples: [],
      requiredApples: 0,
      portal: { x: 4, y: 1 },
      obstacles: [{ x: 2, y: 1, type: 'spike' }],
    })
    const init = createInitialState(hazardLevel)
    const shielded = applyBoosterEffect(hazardLevel, init, 'SAFE_MOVE')
    assert.equal(shielded.applied, true)
    assert.equal(shielded.nextState.shieldCharges, 1)

    // Stepping into spike with shield consumes shield instead of failing!
    const absorbed = moveGame(hazardLevel, shielded.nextState, 'right')
    assert.equal(absorbed.state.status, 'playing')
    assert.equal(absorbed.state.shieldCharges, 0)

    // Without shield, fails then revives cleanly from checkpoint
    const failed = moveGame(hazardLevel, init, 'right')
    assert.equal(failed.state.status, 'failed')
    const revived = reviveStateFromCheckpoint(hazardLevel, init, failed.state, 5)
    assert.equal(revived.status, 'playing')
    assert.equal(revived.failureCause, null)
    assert.equal(revived.revivesUsed, 1)
  })
})

describe('Rewarded Ad Adapter HMAC Challenge Verification', () => {
  it('signs challenge tokens, rejects early skips, and verifies completed rewards', async () => {
    const start = await adProviderAdapter.startRewardedAd({
      opportunityId: 'opp-test-1',
      placement: 'REVIVE',
      sessionId: 'sess-1',
      userId: 'user-1',
      providerMode: 'CONNECTED',
    })
    assert.equal(start.status, 'AD_STARTED')
    if (start.status !== 'AD_STARTED') return

    // Early skip must be rejected
    const skipped = await adProviderAdapter.verifyReward({
      opportunityId: 'opp-test-1',
      adEventId: 'event-test-01',
      placement: 'REVIVE',
      userId: 'user-1',
      challengeToken: start.challengeToken,
      completed: false,
      skippedEarly: true,
    })
    assert.equal(skipped.verified, false)
    assert.equal(skipped.reason, 'INCOMPLETE')

    // Immediate verify before watch duration must be rejected
    const tooFast = await adProviderAdapter.verifyReward({
      opportunityId: 'opp-test-1',
      adEventId: 'event-fast-01',
      placement: 'REVIVE',
      userId: 'user-1',
      challengeToken: start.challengeToken,
      completed: true,
    })
    assert.equal(tooFast.verified, false)
    assert.equal(tooFast.reason, 'INCOMPLETE')

    // Under 5s mock video floor (3.5s) must still be rejected
    const underFloorToken = createChallengeToken(
      'opp-test-1',
      'user-1',
      'REVIVE',
      Date.now() - 3500,
    )
    const underFloor = await adProviderAdapter.verifyReward({
      opportunityId: 'opp-test-1',
      adEventId: 'event-fast-02',
      placement: 'REVIVE',
      userId: 'user-1',
      challengeToken: underFloorToken,
      completed: true,
    })
    assert.equal(underFloor.verified, false)
    assert.equal(underFloor.reason, 'INCOMPLETE')

    // Valid completed claim after 5s watch floor succeeds
    const validAfterWatchToken = createChallengeToken(
      'opp-test-1',
      'user-1',
      'REVIVE',
      Date.now() - 5200,
    )
    const ok = await adProviderAdapter.verifyReward({
      opportunityId: 'opp-test-1',
      adEventId: 'event-test-02',
      placement: 'REVIVE',
      userId: 'user-1',
      challengeToken: validAfterWatchToken,
      completed: true,
      skippedEarly: false,
    })
    assert.equal(ok.verified, true)

    // Wrong user or tampered token rejected
    const wrongUser = await adProviderAdapter.verifyReward({
      opportunityId: 'opp-test-1',
      adEventId: 'event-test-03',
      placement: 'REVIVE',
      userId: 'attacker-user',
      challengeToken: validAfterWatchToken,
      completed: true,
    })
    assert.equal(wrongUser.verified, false)
  })
})

describe('Deterministic Original Mechanics (Keys, Ice, Fragile, Warp, Birds, Hints)', () => {
  it('unlocks color/ID-matched gates only after collecting the matching key', () => {
    const level = makeTestLevel({
      apples: [],
      requiredApples: 0,
      targetLength: 2,
      obstacles: [
        { x: 2, y: 2, type: 'gate', keyId: 'amber-key', color: 'amber' },
        { x: 1, y: 1, type: 'key', keyId: 'amber-key', color: 'amber' },
        { x: 3, y: 1, type: 'gate', keyId: 'emerald-key', color: 'emerald' },
      ],
    })

    let state = createInitialState(level)
    const blocked = moveGame(level, state, 'right')
    assert.equal(blocked.event, 'blocked')

    const keyRes = moveGame(level, state, 'up')
    assert.equal(keyRes.event, 'key')
    assert.deepEqual(keyRes.state.collectedKeys, ['amber-key'])
    state = keyRes.state

    state = moveGame(level, state, 'right').state
    const emeraldBlocked = moveGame(level, state, 'right')
    assert.equal(emeraldBlocked.event, 'blocked')

    const passedGate = moveGame(level, state, 'down')
    assert.equal(passedGate.event, 'moved')
  })

  it('slides deterministically across frost/ice tiles and collects apples in path', () => {
    const level = makeTestLevel({
      grid: { rows: 3, columns: 6 },
      wormStart: [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      apples: [{ x: 3, y: 1, type: 'normal' }],
      portal: { x: 5, y: 1 },
      obstacles: [
        { x: 2, y: 1, type: 'ice' },
        { x: 3, y: 1, type: 'ice' },
        { x: 4, y: 1, type: 'wall' },
      ],
    })

    const res = moveGame(level, createInitialState(level), 'right')
    assert.equal(res.state.status, 'playing')
    assert.deepEqual(res.state.worm[0], { x: 3, y: 1 })
    assert.equal(res.state.collectedApples, 1)
    assert.equal(res.state.moves, 1)
  })

  it('cracks fragile planks on crossing and collapses them into fatal hollows once vacated', () => {
    const level = makeTestLevel({
      grid: { rows: 3, columns: 5 },
      wormStart: [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      apples: [],
      requiredApples: 0,
      portal: { x: 4, y: 1 },
      obstacles: [{ x: 2, y: 1, type: 'fragile' }],
    })

    let state = createInitialState(level)
    state = moveGame(level, state, 'right').state
    assert.equal(state.status, 'playing')
    assert.ok(state.crackedTiles?.includes(coordKey({ x: 2, y: 1 })))

    state = moveGame(level, state, 'right').state
    assert.equal(state.collapsedTiles?.includes(coordKey({ x: 2, y: 1 })), false)

    state = moveGame(level, state, 'up').state
    assert.ok(state.collapsedTiles?.includes(coordKey({ x: 2, y: 1 })))

    state = moveGame(level, state, 'left').state
    const failRes = moveGame(level, state, 'down')
    assert.equal(failRes.event, 'failed')
    assert.equal(failRes.state.failureCause, 'pit')
  })

  it('warps seamlessly across paired teleport pads and checks tail occupancy', () => {
    const level = makeTestLevel({
      grid: { rows: 4, columns: 5 },
      wormStart: [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      apples: [],
      requiredApples: 0,
      portal: { x: 4, y: 3 },
      obstacles: [
        { x: 2, y: 1, type: 'teleport', pairId: 'warp-1', target: { x: 3, y: 3 } },
        { x: 3, y: 3, type: 'teleport', pairId: 'warp-1', target: { x: 2, y: 1 } },
      ],
    })

    const warpRes = moveGame(level, createInitialState(level), 'right')
    assert.equal(warpRes.event, 'teleport')
    assert.deepEqual(warpRes.state.worm[0], { x: 3, y: 3 })
    assert.deepEqual(warpRes.state.worm[1], { x: 1, y: 1 })

    const clearRes = moveGame(level, warpRes.state, 'right')
    assert.equal(clearRes.event, 'completed')
  })

  it('requires rescuing trapped birds before unlocking the exit portal', () => {
    const level = makeTestLevel({
      grid: { rows: 3, columns: 5 },
      wormStart: [
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      apples: [],
      requiredApples: 0,
      requiredBirds: 1,
      objective: 'BIRD_RESCUE',
      portal: { x: 4, y: 1 },
      obstacles: [{ x: 2, y: 0, type: 'trappedBird', birdId: 'bird-1' }],
    })

    let state = createInitialState(level)
    state = moveGame(level, state, 'right').state
    state = moveGame(level, state, 'right').state
    const sealed = moveGame(level, state, 'right')
    assert.equal(sealed.event, 'incomplete-portal')

    state = createInitialState(level)
    state = moveGame(level, state, 'up').state
    const rescueRes = moveGame(level, state, 'right')
    assert.equal(rescueRes.event, 'rescue')
    state = moveGame(level, rescueRes.state, 'right').state
    state = moveGame(level, state, 'right').state
    const winRes = moveGame(level, state, 'down')
    assert.equal(winRes.event, 'completed')
  })

  it('provides optimal and safe hint modes', () => {
    const level1 = LEVELS[0]
    const init = createInitialState(level1)
    assert.equal(findHintDirection(level1, init, 'optimal'), level1.optimalSolution[0])
    assert.equal(findHintDirection(level1, init, 'safe'), level1.fallbackSolution[0])
  })
})

describe('Smooth Rail-Interpolated Worm Crawl', () => {
  it('preserves endpoints, peristaltic stretch, and 90-degree corner vertices without cutting corners', () => {
    const prevWorm = [
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ]
    const nextWorm = [
      { x: 1, y: 0 },
      { x: 1, y: 1 },
    ]
    const rail = computeWormRail(prevWorm, 1, nextWorm, [
      { x: 1, y: 1 },
      { x: 1, y: 0 },
    ])
    assert.ok(rail !== null)
    const mid = computeCrawlingWormPoints(rail!, 0.45)
    assert.equal(mid.length, 3)
    assert.deepEqual(mid[1], { x: 1, y: 1 })
    assert.equal(getContinuousHeadDirection(mid, 'right'), 'up')
    assert.equal(getCrawlWaveParams(0, 1).waveAmp, 0)
  })
})
