// Generative meditation music, synthesized with Web Audio (no audio files):
// - a slow, breathing drone on the root and fifth
// - zither-like (dan tranh) plucked melody on a pentatonic scale, with bends and vibrato
// - a bamboo flute (sao truc) playing long, breathy phrases with grace notes
// - an occasional singing bowl
// - everything goes through a synthetic reverb to sound like a large hall
import { audioGraph } from './audio'

/** Vietnamese northern pentatonic mode (do re fa sol la), rooted on D. */
const SCALE = [0, 2, 5, 7, 9]
const ROOT = 62 // D4
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12)

let bus: GainNode | null = null
let duck: GainNode | null = null
let droneStarted = false
let timer: number | undefined
let stopTimer: number | undefined
let nightFn = () => false

// sequencer state
let nextTime = 0
let restSteps = 4
let phraseLeft = 0
let degree = 5
let fluteNext = 0
let fluteDegree = 7
let fluteActiveUntil = 0
let noiseBuf: AudioBuffer | null = null

function whiteNoise(ctx: AudioContext) {
  if (!noiseBuf) {
    const len = ctx.sampleRate * 2
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}

function impulseResponse(ctx: AudioContext, seconds = 4.5) {
  const len = Math.floor(ctx.sampleRate * seconds)
  const buf = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2
  }
  return buf
}

function graph() {
  const { ctx, master } = audioGraph()
  if (!bus) {
    bus = ctx.createGain()
    bus.gain.value = 0
    duck = ctx.createGain()
    const dry = ctx.createGain()
    dry.gain.value = 0.55
    const wet = ctx.createGain()
    wet.gain.value = 0.7
    const conv = ctx.createConvolver()
    conv.buffer = impulseResponse(ctx)
    bus.connect(duck)
    duck.connect(dry).connect(master)
    duck.connect(conv).connect(wet).connect(master)
  }
  return { ctx, bus, duck: duck! }
}

function startDrone() {
  if (droneStarted) return
  droneStarted = true
  const { ctx, bus } = graph()
  const out = ctx.createGain()
  out.gain.value = 0.026
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 520
  lp.Q.value = 0.7
  lp.connect(out).connect(bus)

  // slow "breathing" of the filter and level
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.045
  const lfoDepth = ctx.createGain()
  lfoDepth.gain.value = 260
  lfo.connect(lfoDepth).connect(lp.frequency)
  const ampLfo = ctx.createOscillator()
  ampLfo.frequency.value = 0.031
  const ampDepth = ctx.createGain()
  ampDepth.gain.value = 0.018
  ampLfo.connect(ampDepth).connect(out.gain)
  lfo.start()
  ampLfo.start()

  for (const [midi, type, detune, level] of [
    [ROOT - 24, 'triangle', -4, 0.9],
    [ROOT - 24, 'triangle', 5, 0.9],
    [ROOT - 17, 'triangle', 2, 0.5], // fifth
    [ROOT - 12, 'sine', 0, 0.35],
  ] as const) {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = mtof(midi)
    o.detune.value = detune
    const g = ctx.createGain()
    g.gain.value = level
    o.connect(g).connect(lp)
    o.start()
  }
}

/** Plucked zither note: bright attack, mellowing decay, optional bend-in and vibrato. */
function pluck(t: number, midi: number, vel: number, bend: boolean) {
  const { ctx, bus } = graph()
  const f = mtof(midi)
  const dur = 2.6 + Math.random() * 1.2

  const out = ctx.createGain()
  out.gain.setValueAtTime(0, t)
  out.gain.linearRampToValueAtTime(vel, t + 0.006)
  out.gain.exponentialRampToValueAtTime(vel * 0.35, t + 0.25)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur)

  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(5200, t)
  lp.frequency.exponentialRampToValueAtTime(900, t + 0.8)
  const pan = ctx.createStereoPanner()
  pan.pan.value = (midi - ROOT) / 30
  lp.connect(out).connect(pan).connect(bus)

  // vibrato fading in after the attack, typical of dan tranh "rung"
  const vib = ctx.createOscillator()
  vib.frequency.value = 5.2
  const vibDepth = ctx.createGain()
  vibDepth.gain.setValueAtTime(0, t)
  vibDepth.gain.linearRampToValueAtTime(0, t + 0.3)
  vibDepth.gain.linearRampToValueAtTime(f * 0.009, t + 0.8)
  vib.connect(vibDepth)

  for (const [mult, type, level] of [
    [1, 'triangle', 1],
    [2, 'sine', 0.28],
    [3, 'sine', 0.08],
  ] as const) {
    const o = ctx.createOscillator()
    o.type = type
    if (bend) {
      // "nhan": start a step below and glide up
      o.frequency.setValueAtTime(mtof(midi - 2) * mult, t)
      o.frequency.linearRampToValueAtTime(f * mult, t + 0.14)
    } else {
      o.frequency.setValueAtTime(f * mult, t)
    }
    const vd = ctx.createGain()
    vd.gain.value = mult
    vibDepth.connect(vd).connect(o.frequency)
    const g = ctx.createGain()
    g.gain.value = level
    o.connect(g).connect(lp)
    o.start(t)
    o.stop(t + dur + 0.1)
  }
  vib.start(t)
  vib.stop(t + dur + 0.1)
}

/** Bamboo flute note: soft breathy attack, pure tone with weak harmonics, delayed vibrato. */
function flute(t: number, midi: number, dur: number, vel: number) {
  const { ctx, bus } = graph()
  const f = mtof(midi)
  const end = t + dur

  const out = ctx.createGain()
  out.gain.setValueAtTime(0, t)
  out.gain.linearRampToValueAtTime(vel, t + 0.09)
  out.gain.linearRampToValueAtTime(vel * 0.8, end)
  out.gain.exponentialRampToValueAtTime(0.0001, end + 0.3)
  const pan = ctx.createStereoPanner()
  pan.pan.value = 0.3
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 3200
  lp.connect(out).connect(pan).connect(bus)

  const vib = ctx.createOscillator()
  vib.frequency.value = 5 + Math.random() * 0.8
  const vibDepth = ctx.createGain()
  vibDepth.gain.setValueAtTime(0, t)
  vibDepth.gain.linearRampToValueAtTime(0, t + Math.min(0.35, dur * 0.4))
  vibDepth.gain.linearRampToValueAtTime(f * 0.011, t + Math.min(0.9, dur * 0.8))
  vib.connect(vibDepth)

  for (const [mult, level] of [
    [1, 1],
    [2, 0.16],
    [3, 0.05],
  ] as const) {
    const o = ctx.createOscillator()
    o.frequency.value = f * mult
    const vd = ctx.createGain()
    vd.gain.value = mult
    vibDepth.connect(vd).connect(o.frequency)
    const g = ctx.createGain()
    g.gain.value = level
    o.connect(g).connect(lp)
    o.start(t)
    o.stop(end + 0.35)
  }
  vib.start(t)
  vib.stop(end + 0.35)

  // breath noise around the pitch, plus a short "chiff" at the start of the note
  const breath = ctx.createBufferSource()
  breath.buffer = whiteNoise(ctx)
  breath.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = f
  bp.Q.value = 2.5
  const bg = ctx.createGain()
  bg.gain.setValueAtTime(0, t)
  bg.gain.linearRampToValueAtTime(0.5, t + 0.03)
  bg.gain.exponentialRampToValueAtTime(0.12, t + 0.25)
  bg.gain.exponentialRampToValueAtTime(0.0001, end + 0.3)
  breath.connect(bp).connect(bg).connect(out)
  breath.start(t, Math.random())
  breath.stop(end + 0.35)
}

/** Schedule one flute phrase starting at t; returns when it ends. */
function flutePhrase(t: number, night: boolean) {
  const beat = night ? 1.1 : 0.84
  const notes = 3 + Math.floor(Math.random() * 4)
  for (let i = 0; i < notes; i++) {
    fluteDegree = Math.max(5, Math.min(13, fluteDegree + pick([-2, -1, -1, 1, 1, 2])))
    const last = i === notes - 1
    if (last) fluteDegree = Math.round(fluteDegree / SCALE.length) * SCALE.length
    const midi = degreeToMidi(fluteDegree, night) + 12
    const dur = beat * (last ? 3 + Math.random() * 1.5 : pick([1, 1.5, 2, 2, 3]))
    const vel = 0.05 + Math.random() * 0.02
    // grace note from the next scale step above (a typical sao truc ornament)
    if (!last && Math.random() < 0.3) {
      flute(t, degreeToMidi(fluteDegree + 1, night) + 12, 0.09, vel * 0.8)
      t += 0.09
    }
    flute(t, midi, dur, vel)
    t += dur
  }
  return t
}

/** Singing bowl: inharmonic partials with slow beating and a long decay. */
function bowl(t: number) {
  const { ctx, bus } = graph()
  const base = mtof(ROOT - 12 + (Math.random() < 0.5 ? 0 : 7))
  const out = ctx.createGain()
  out.gain.value = 0.08
  out.connect(bus)
  for (const [ratio, amp, decay] of [
    [1, 1, 10],
    [1.004, 0.6, 10],
    [2.76, 0.45, 7],
    [5.4, 0.2, 4.5],
    [8.93, 0.08, 2.5],
  ] as const) {
    const o = ctx.createOscillator()
    o.frequency.value = base * ratio
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(amp, t + 0.04)
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + decay + 0.1)
  }
}

const pick = <T>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)]

function degreeToMidi(d: number, night: boolean) {
  const octave = Math.floor(d / SCALE.length)
  return ROOT - (night ? 12 : 0) + octave * 12 + SCALE[((d % SCALE.length) + SCALE.length) % SCALE.length] - 12
}

function tick() {
  const { ctx } = graph()
  const now = ctx.currentTime
  // tab was throttled in the background: skip ahead instead of bursting notes
  if (nextTime < now - 0.2) nextTime = now + 0.05
  const night = nightFn()
  const step = night ? 0.55 : 0.42 // seconds per eighth note

  while (nextTime < now + 0.35) {
    const t = nextTime
    if (restSteps > 0) {
      restSteps--
    } else if (phraseLeft > 0) {
      if (Math.random() < (night ? 0.42 : 0.58)) {
        degree = Math.max(2, Math.min(12, degree + pick([-2, -1, -1, 1, 1, 2, 0])))
        // resolve the phrase onto the tonic
        if (phraseLeft === 1) degree = Math.round(degree / SCALE.length) * SCALE.length
        const vel = 0.2 + Math.random() * 0.1
        // pluck more sparsely while the flute is playing
        if (t < fluteActiveUntil && Math.random() < 0.5) {
          phraseLeft--
          nextTime += step
          continue
        }
        pluck(t, degreeToMidi(degree, night), vel, Math.random() < 0.22)
        // occasional soft lower octave to thicken the line
        if (Math.random() < 0.12) pluck(t, degreeToMidi(degree, night) - 12, vel * 0.5, false)
      }
      phraseLeft--
    } else {
      restSteps = 6 + Math.floor(Math.random() * (night ? 22 : 14))
      phraseLeft = 5 + Math.floor(Math.random() * 9)
      if (Math.random() < 0.45) bowl(t + step)
    }
    nextTime += step * (Math.random() < 0.15 ? 1.5 : 1) // slight rubato
  }

  if (fluteNext < now + 0.35) {
    if (fluteNext < now) fluteNext = now + 0.1
    fluteActiveUntil = flutePhrase(fluteNext, night)
    fluteNext = fluteActiveUntil + (night ? 14 : 8) + Math.random() * 14
  }
}

export function setMusicOn(on: boolean, isNight?: () => boolean) {
  if (isNight) nightFn = isNight
  const { ctx, bus } = graph()
  const t = ctx.currentTime
  clearTimeout(stopTimer)
  if (on) {
    startDrone()
    bus.gain.cancelScheduledValues(t)
    bus.gain.setTargetAtTime(0.9, t, 1.8)
    if (!timer) {
      nextTime = t + 0.5
      restSteps = 3
      phraseLeft = 0
      fluteNext = t + 6
      timer = window.setInterval(tick, 100)
    }
  } else {
    bus.gain.cancelScheduledValues(t)
    bus.gain.setTargetAtTime(0, t, 0.8)
    stopTimer = window.setTimeout(() => {
      clearInterval(timer)
      timer = undefined
    }, 4000)
  }
}

/** Lower the music briefly, e.g. while the temple bell rings. */
export function duckMusic(level = 0.3, seconds = 5) {
  if (!duck) return
  const t = duck.context.currentTime
  duck.gain.cancelScheduledValues(t)
  duck.gain.setTargetAtTime(level, t, 0.15)
  duck.gain.setTargetAtTime(1, t + seconds, 1.5)
}

/** Keep the music lowered while chanting. */
export function setMusicDucked(ducked: boolean) {
  if (!duck) return
  const t = duck.context.currentTime
  duck.gain.cancelScheduledValues(t)
  duck.gain.setTargetAtTime(ducked ? 0.25 : 1, t, ducked ? 0.3 : 1.5)
}
