export type SoundName =
  | 'move'
  | 'apple'
  | 'golden'
  | 'timeApple'
  | 'mysteryApple'
  | 'megaApple'
  | 'portal'
  | 'portalOpen'
  | 'locked'
  | 'blocked'
  | 'failure'
  | 'hint'
  | 'coin'
  | 'complete'
  | 'toggle'
  | 'key'
  | 'switch'
  | 'gate'
  | 'teleport'
  | 'ice'
  | 'crack'
  | 'rescue'
  | 'undo'
  | 'star1'
  | 'star2'
  | 'star3'
  | 'revive'
  | 'booster'
  | 'doubleReward'
  | 'achievement'

let context: AudioContext | null = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const AudioContextConstructor = window.AudioContext
  if (!AudioContextConstructor) return null
  context ??= new AudioContextConstructor()
  if (context.state === 'suspended') void context.resume()
  return context
}

function playTone(
  frequency: number,
  duration: number,
  startAt: number,
  volume: number,
  waveform: OscillatorType = 'sine',
  endFrequency?: number,
) {
  const audio = getAudioContext()
  if (!audio) return
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  oscillator.type = waveform
  oscillator.frequency.setValueAtTime(frequency, startAt)
  if (endFrequency && endFrequency !== frequency) {
    oscillator.frequency.exponentialRampToValueAtTime(
      Math.max(40, endFrequency),
      startAt + duration * 0.9,
    )
  }
  gain.gain.setValueAtTime(0.0001, startAt)
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.014)
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)
  oscillator.connect(gain)
  gain.connect(audio.destination)
  oscillator.start(startAt)
  oscillator.stop(startAt + duration + 0.025)
}

const soundNotes: Record<SoundName, number[]> = {
  move: [392],
  apple: [523.25, 659.25],
  golden: [659.25, 783.99, 987.77, 1318.51],
  timeApple: [587.33, 739.99, 987.77],
  mysteryApple: [523.25, 622.25, 783.99, 1046.5],
  megaApple: [440, 554.37, 659.25, 880],
  portal: [440, 554.37, 659.25],
  portalOpen: [523.25, 659.25, 987.77],
  locked: [246.94, 220],
  blocked: [155.56, 123.47],
  failure: [311.13, 246.94, 185],
  hint: [587.33, 783.99],
  coin: [659.25, 880],
  complete: [523.25, 659.25, 783.99, 1046.5],
  toggle: [440],
  key: [698.46, 880, 1046.5],
  switch: [523.25, 783.99],
  gate: [329.63, 440, 523.25],
  teleport: [440, 659.25, 880, 1174.66],
  ice: [783.99, 987.77, 1174.66],
  crack: [261.63, 196],
  rescue: [783.99, 1046.5, 1318.51],
  undo: [440, 349.23],
  star1: [587.33],
  star2: [739.99],
  star3: [987.77, 1174.66],
  revive: [440, 554.37, 659.25, 880, 1174.66],
  booster: [587.33, 880, 1174.66],
  doubleReward: [659.25, 880, 1046.5, 1318.51, 1567.98],
  achievement: [523.25, 659.25, 783.99, 1046.5, 1318.51],
}

const brightHarmonicSounds = new Set<SoundName>([
  'apple',
  'golden',
  'timeApple',
  'mysteryApple',
  'megaApple',
  'portal',
  'portalOpen',
  'complete',
  'key',
  'switch',
  'rescue',
  'star1',
  'star2',
  'star3',
  'coin',
  'revive',
  'booster',
  'doubleReward',
  'achievement',
])

export function playGameSound(name: SoundName, enabled: boolean) {
  if (!enabled) return
  const audio = getAudioContext()
  if (!audio) return
  const notes = soundNotes[name]
  const waveform: OscillatorType =
    name === 'crack' || name === 'blocked' || name === 'locked'
      ? 'triangle'
      : name === 'teleport' || name === 'ice'
        ? 'triangle'
        : 'sine'
  const step =
    name === 'teleport'
      ? 0.05
      : name === 'blocked' || name === 'crack'
        ? 0.045
        : name === 'rescue' || name === 'portalOpen'
          ? 0.065
          : 0.08
  const duration =
    name === 'move' || name === 'undo' || name === 'blocked'
      ? 0.075
      : name === 'complete' || name === 'portalOpen'
        ? 0.22
        : 0.17
  const volume =
    name === 'move' || name === 'undo'
      ? 0.018
      : name === 'blocked' || name === 'locked'
        ? 0.026
        : 0.034

  notes.forEach((frequency, index) => {
    const startAt = audio.currentTime + index * step
    const endFreq = name === 'move' ? frequency * 1.04 : undefined
    playTone(frequency, duration, startAt, volume, waveform, endFreq)
    if (brightHarmonicSounds.has(name)) {
      playTone(frequency * 2, duration * 0.72, startAt, volume * 0.22, 'sine')
    }
  })
}

export function playAppleComboSound(combo: number, isGolden: boolean, enabled: boolean) {
  if (!enabled) return
  const audio = getAudioContext()
  if (!audio) return
  const scaleMultiplier = Math.pow(1.06, Math.min(Math.max(combo - 1, 0), 8))
  const notes = isGolden ? soundNotes.golden : soundNotes.apple
  notes.forEach((frequency, index) => {
    const startAt = audio.currentTime + index * 0.068
    const freq = frequency * scaleMultiplier
    playTone(freq, 0.18, startAt, 0.036, 'sine')
    playTone(freq * 2, 0.12, startAt, 0.009, 'sine')
  })
}

export function triggerHaptic(pattern: number | number[], enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate(pattern)
  } catch {
    // Ignore unsupported environments
  }
}

export function startAmbientMusic() {
  const audio = getAudioContext()
  if (!audio || typeof window === 'undefined') return () => undefined
  const notes = [196, 246.94, 293.66, 246.94, 174.61, 220, 261.63, 220]
  let index = 0
  const tick = () => {
    playTone(notes[index % notes.length], 0.58, audio.currentTime, 0.006)
    if (index % 4 === 0) playTone(notes[(index + 3) % notes.length] / 2, 0.75, audio.currentTime, 0.003)
    index += 1
  }
  tick()
  const interval = window.setInterval(tick, 720)
  return () => window.clearInterval(interval)
}
