// All sounds are synthesized with Web Audio, no audio files needed.
let ctx: AudioContext | null = null
let master: GainNode | null = null
let ambienceStarted = false
let birdTimer: number | undefined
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

export function setMuted(muted: boolean) {
  ac()
  master!.gain.setTargetAtTime(muted ? 0 : 0.9, ctx!.currentTime, 0.15)
}

/** Temple bell: a sum of inharmonic partials with slow decay. */
export function ringBell(strength = 1) {
  const c = ac()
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
  const out = c.createGain()
  out.gain.value = 0.22 * strength
  out.connect(master!)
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
export function knockMo(accent = false) {
  const c = ac()
  const t = c.currentTime
  const out = c.createGain()
  out.gain.value = accent ? 0.5 : 0.36
  out.connect(master!)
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

  // wind: low-passed brown noise with a slow gain LFO
  const len = c.sampleRate * 4
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    d[i] = last * 3.5
  }
  const src = c.createBufferSource()
  src.buffer = buf
  src.loop = true
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 420
  const g = c.createGain()
  g.gain.value = 0.05
  const lfo = c.createOscillator()
  lfo.frequency.value = 0.07
  const lfoG = c.createGain()
  lfoG.gain.value = 0.03
  lfo.connect(lfoG).connect(g.gain)
  src.connect(lp).connect(g).connect(master!)
  src.start()
  lfo.start()

  const schedule = () => {
    birdTimer = window.setTimeout(() => {
      if (isDay()) chirp()
      else cricket()
      schedule()
    }, 2500 + Math.random() * 6000)
  }
  schedule()
}

export function stopAmbience() {
  if (birdTimer) clearTimeout(birdTimer)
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
