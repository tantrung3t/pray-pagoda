// All sounds are synthesized with Web Audio, no audio files needed.
let ctx: AudioContext | null = null
let master: GainNode | null = null
let ambienceStarted = false
let muted = false
let isDay = () => true

function ac() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.9
    const comp = ctx.createDynamicsCompressor()
    master.connect(comp).connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** Shared audio context and master bus, created lazily (used by the music engine). */
export function audioGraph() {
  ac()
  return { ctx: ctx!, master: master! }
}

/** Where a sound comes from (world metres); sounds without one play at the listener (own actions). */
export interface SoundAt {
  x: number
  y: number
  z: number
  /** distance (m) up to which the sound plays at full level; it gets quieter beyond (inverse law) */
  ref?: number
}

/**
 * The output of one sound: a gain to the master bus, through a panner placed at `at` when the sound
 * comes from somewhere in the world (other visitors' actions: direction and distance attenuation).
 */
function soundOut(c: AudioContext, gain: number, at?: SoundAt) {
  const out = c.createGain()
  out.gain.value = gain
  if (!at) {
    out.connect(master!)
    return out
  }
  const p = c.createPanner()
  p.panningModel = 'equalpower'
  p.distanceModel = 'inverse'
  p.refDistance = at.ref ?? 5
  p.rolloffFactor = 1.3
  p.maxDistance = 300
  if (p.positionX) {
    p.positionX.value = at.x
    p.positionY.value = at.y
    p.positionZ.value = at.z
  } else p.setPosition(at.x, at.y, at.z)
  out.connect(p).connect(master!)
  return out
}

/** Moves the listener (the camera) for positional sounds; does nothing before audio has started. */
const listener = { x: 0, y: 0, z: 0, set: false }

/** Last listener position given to setListener(), or null. */
export const listenerPos = () => (listener.set ? listener : null)

export function setListener(x: number, y: number, z: number, fx: number, fy: number, fz: number) {
  Object.assign(listener, { x, y, z, set: true })
  if (!ctx) return
  const l = ctx.listener
  if (l.positionX) {
    l.positionX.value = x
    l.positionY.value = y
    l.positionZ.value = z
    l.forwardX.value = fx
    l.forwardY.value = fy
    l.forwardZ.value = fz
    l.upX.value = 0
    l.upY.value = 1
    l.upZ.value = 0
  } else {
    l.setPosition(x, y, z)
    l.setOrientation(fx, fy, fz, 0, 1, 0)
  }
}

/** Hook for automated checks: called with the name of every sound played at a position. */
export const soundLog: { hook: ((name: string, at: SoundAt) => void) | null } = { hook: null }

type SoundListener = (name: 'bell' | 'mo', at: SoundAt | undefined, strength: number) => void
const soundListeners = new Set<SoundListener>()
/**
 * Calls `fn` whenever a bell or the wooden fish sounds (`at` is undefined for the visitor's own
 * sounds), so the instruments in the scene can be struck in time. Returns the unsubscribe function.
 */
export function onSound(fn: SoundListener) {
  soundListeners.add(fn)
  return () => void soundListeners.delete(fn)
}

export function setMuted(m: boolean) {
  ac()
  muted = m
  master!.gain.setTargetAtTime(muted ? 0 : 0.9, ctx!.currentTime, 0.15)
  updateWaterTimer()
}

/** Temple bell: a sum of inharmonic partials with slow decay. */
export function ringBell(strength = 1, at?: SoundAt) {
  const c = ac()
  if (at) soundLog.hook?.('bell', at)
  soundListeners.forEach((fn) => fn('bell', at, strength))
  const t = c.currentTime
  const base = 98
  const partials: [number, number, number][] = [
    // [frequency ratio, amplitude, decay time (s)]
    [0.5, 0.5, 9],
    [1, 0.9, 8],
    [1.003, 0.5, 8], // creates beating
    [1.19, 0.35, 6],
    [1.56, 0.3, 5],
    [2.0, 0.28, 4.5],
    [2.66, 0.2, 3.5],
    [3.01, 0.15, 3],
    [4.1, 0.1, 2],
    [5.4, 0.06, 1.4],
  ]
  const out = soundOut(c, 0.22 * strength, at)
  for (const [ratio, amp, decay] of partials) {
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.value = base * ratio
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(amp, t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + decay + 0.1)
  }
  // initial strike transient
  noiseBurst(c, out, t, 0.05, 900, 0.5)
}

/** Wooden fish (temple woodblock) knock. */
export function knockMo(accent = false, at?: SoundAt) {
  const c = ac()
  if (at) soundLog.hook?.('mo', at)
  soundListeners.forEach((fn) => fn('mo', at, accent ? 1 : 0.7))
  const t = c.currentTime
  const out = soundOut(c, accent ? 0.5 : 0.36, at)
  const o = c.createOscillator()
  o.type = 'sine'
  o.frequency.setValueAtTime(accent ? 620 : 680, t)
  o.frequency.exponentialRampToValueAtTime(420, t + 0.08)
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(1, t + 0.003)
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.16)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + 0.2)
  noiseBurst(c, out, t, 0.03, 1800, 0.35)
}

/** Small crackle when lighting incense. */
export function strikeMatch() {
  const c = ac()
  const out = c.createGain()
  out.gain.value = 0.25
  out.connect(master!)
  noiseBurst(c, out, c.currentTime, 0.25, 3000, 0.6)
}

function noiseBurst(c: AudioContext, dest: AudioNode, t: number, dur: number, freq: number, amp: number) {
  const len = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = 1.2
  const g = c.createGain()
  g.gain.value = amp
  src.connect(f).connect(g).connect(dest)
  src.start(t)
}

/** Ambience: soft wind, birds during the day, crickets at night. */
export function startAmbience(dayFn: () => boolean) {
  isDay = dayFn
  const c = ac()
  if (ambienceStarted) return
  ambienceStarted = true
  startWater()

  // no continuous wind bed: any noise layer reads as hiss; the grounds stay quiet apart from
  // birds or crickets, distant wind chimes, and running water near the pond and river

  // distant wind chimes now and then
  const chimes = () => {
    window.setTimeout(() => {
      windChimes(isDay() ? 1 : 0.6)
      chimes()
    }, (isDay() ? 14000 : 24000) + Math.random() * 20000)
  }
  chimes()

  const schedule = () => {
    window.setTimeout(() => {
      if (isDay()) chirp()
      else cricket()
      schedule()
    }, 2500 + Math.random() * 6000)
  }
  schedule()
}

function chirp() {
  const c = ac()
  const n = 2 + Math.floor(Math.random() * 4)
  const base = 2800 + Math.random() * 1800
  const pan = c.createStereoPanner()
  pan.pan.value = Math.random() * 1.6 - 0.8
  pan.connect(master!)
  for (let i = 0; i < n; i++) {
    const t = c.currentTime + i * (0.09 + Math.random() * 0.05)
    const o = c.createOscillator()
    o.frequency.setValueAtTime(base, t)
    o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + 0.05)
    o.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.08)
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.035, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
    o.connect(g).connect(pan)
    o.start(t)
    o.stop(t + 0.1)
  }
}

function cricket() {
  const c = ac()
  const pan = c.createStereoPanner()
  pan.pan.value = Math.random() * 1.6 - 0.8
  pan.connect(master!)
  for (let i = 0; i < 3; i++) {
    const t = c.currentTime + i * 0.18
    const o = c.createOscillator()
    o.frequency.value = 4400
    const am = c.createOscillator()
    am.frequency.value = 45
    const amG = c.createGain()
    amG.gain.value = 0.012
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.012, t + 0.02)
    g.gain.linearRampToValueAtTime(0, t + 0.12)
    am.connect(amG).connect(g.gain)
    o.connect(g).connect(pan)
    o.start(t)
    am.start(t)
    o.stop(t + 0.14)
    am.stop(t + 0.14)
  }
}

let waterGain: GainNode | null = null
/** moves the water's band-pass filters (the bubbles); null when the water is not started */
let waterStep: (() => void) | null = null
let waterTimer: number | undefined
let waterLevel = 0

/** The bubbling only changes while it can be heard: sound on, tab visible and the visitor near the water. */
function updateWaterTimer() {
  const run = !!waterStep && !muted && waterLevel > 0.001 && document.visibilityState === 'visible'
  if (run && waterTimer === undefined) waterTimer = window.setInterval(waterStep!, 55)
  else if (!run && waterTimer !== undefined) {
    clearInterval(waterTimer)
    waterTimer = undefined
  }
}

/**
 * Babbling water from the pond waterfall: white noise through several narrow
 * band-pass filters whose centre frequencies jump randomly (bubbles and gurgles),
 * on top of a low-passed rush. Its level follows the listener's distance to the falls.
 */
function startWater() {
  const c = ac()
  if (waterGain) return
  waterGain = c.createGain()
  waterGain.gain.value = 0
  waterGain.connect(master!)

  const len = c.sampleRate * 3
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  src.loop = true

  const rush = c.createBiquadFilter()
  rush.type = 'lowpass'
  rush.frequency.value = 1100
  const rushGain = c.createGain()
  rushGain.gain.value = 0.22
  src.connect(rush).connect(rushGain).connect(waterGain)

  const bands: { f: BiquadFilterNode; g: GainNode }[] = []
  for (let i = 0; i < 5; i++) {
    const f = c.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 9 + Math.random() * 8
    f.frequency.value = 600 + Math.random() * 1500
    const g = c.createGain()
    g.gain.value = 0.5
    src.connect(f).connect(g).connect(waterGain)
    bands.push({ f, g })
  }
  src.start()

  waterStep = () => {
    const t = c.currentTime
    for (const b of bands) {
      if (Math.random() < 0.55) {
        b.f.frequency.setTargetAtTime(350 + Math.random() ** 2 * 2600, t, 0.015 + Math.random() * 0.03)
        b.g.gain.setTargetAtTime(0.2 + Math.random() * 0.9, t, 0.02)
      }
    }
  }
  document.addEventListener('visibilitychange', updateWaterTimer)
  updateWaterTimer()
}

/** 0..1 proximity to the waterfall or river. */
export function setWaterProximity(p: number) {
  if (!waterGain) return
  // silent away from the water, rising as the visitor approaches
  waterLevel = 0.16 * p * p
  waterGain.gain.setTargetAtTime(waterLevel, waterGain.context.currentTime, 0.4)
  updateWaterTimer()
}

/** Small, bright chime (wind-bell like) for releasing a lantern or hanging a wish. */
export function softChime(at?: SoundAt) {
  const c = ac()
  if (at) soundLog.hook?.('chime', at)
  const t = c.currentTime
  const out = soundOut(c, 0.12, at)
  ;[0, 0.12, 0.26].forEach((delay, i) => {
    const base = [1318.5, 1760, 1568][i]
    for (const [ratio, amp, decay] of [
      [1, 1, 2.4],
      [2.76, 0.3, 1.2],
      [5.4, 0.1, 0.6],
    ] as const) {
      const o = c.createOscillator()
      o.frequency.value = base * ratio
      const g = c.createGain()
      g.gain.setValueAtTime(0, t + delay)
      g.gain.linearRampToValueAtTime(amp, t + delay + 0.005)
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + decay)
      o.connect(g).connect(out)
      o.start(t + delay)
      o.stop(t + delay + decay + 0.05)
    }
  })
}

/** A few soft, high notes of a bamboo/metal wind chime (pentatonic so it never clashes with the music). */
function windChimes(level = 1) {
  const c = ac()
  const notes = [1174.7, 1318.5, 1568, 1760, 2093, 2349.3]
  const pan = c.createStereoPanner()
  pan.pan.value = Math.random() * 1.2 - 0.6
  const out = c.createGain()
  out.gain.value = 0.028 * level
  out.connect(pan).connect(master!)
  const count = 2 + Math.floor(Math.random() * 4)
  let t = c.currentTime + 0.05
  for (let n = 0; n < count; n++) {
    const f = notes[Math.floor(Math.random() * notes.length)]
    for (const [ratio, amp, decay] of [
      [1, 1, 3.2],
      [2.76, 0.18, 1.2],
      [5.4, 0.05, 0.5],
    ] as const) {
      const o = c.createOscillator()
      o.frequency.value = f * ratio
      const g = c.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(amp, t + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
      o.connect(g).connect(out)
      o.start(t)
      o.stop(t + decay + 0.05)
    }
    t += 0.18 + Math.random() * 0.5
  }
}
