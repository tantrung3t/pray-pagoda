// Motion of the other players, outside React: a short buffer of timestamped states per player,
// rendered slightly in the past so that it can be interpolated smoothly.
//
// - Each state carries the sender's clock (`ts`, ms). The receiver maps it onto its own clock with the
//   smallest observed (arrival - ts) offset, so network jitter does not distort the spacing of samples.
// - Render delay adapts per player: 2 x the measured update interval + jitter, clamped to 60–150 ms.
// - When the next state is late, the motion is extrapolated for at most 150 ms, then held.
// - A large error (teleport, reconnect) snaps instead of sliding across the map.
import type { Anim, NetPlayer } from './protocol'

export interface Sample {
  /** local time, ms (performance.now() scale) */
  t: number
  x: number
  y: number
  z: number
  r: number
  a: Anim
  /** local time (s, performance.now()/1000 scale) at which the sample's action started */
  start: number
}

const MIN_DELAY = 60
const MAX_DELAY = 150
const MAX_EXTRAPOLATE = 150
const SNAP_DISTANCE = 4
const MAX_SAMPLES = 24

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function angleLerp(a: number, b: number, k: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * k
}

export class Remote {
  samples: Sample[] = []
  /** estimated (local arrival - sender ts), the smallest seen, drifting up slowly */
  private offset: number | null = null
  private lastArrival = 0
  private lastTs = 0
  /** smoothed interval between states while moving, and lateness (jitter), ms */
  interval = 125
  jitter = 0
  delay = MAX_DELAY

  // rendered state
  x = 0
  y = 0
  z = 0
  yaw = 0
  anim: Anim = 'idle'
  actionStart = 0
  phase = 0
  /** metres per second of the rendered motion (drives the walk cycle) */
  speed = 0
  private placed = false

  /** Places the player at once (join / welcome). */
  place(p: NetPlayer) {
    const now = performance.now()
    this.samples = [{ t: now - MAX_DELAY, x: p.x, y: p.y, z: p.z, r: p.r, a: p.a, start: now / 1000 - (p.k ?? 0) }]
    this.x = p.x
    this.y = p.y
    this.z = p.z
    this.yaw = p.r
    this.anim = p.a
    this.actionStart = now / 1000 - (p.k ?? 0)
    this.placed = true
  }

  /** Adds a received state. */
  push(m: { x: number; y: number; z: number; r: number; a: Anim; k?: number; ts: number }, arrival = performance.now()) {
    const off = arrival - m.ts
    if (this.offset === null || m.ts < this.lastTs - 1000) this.offset = off // first state, or the sender reloaded
    else this.offset = Math.min(off, this.offset + (arrival - this.lastArrival) * 0.002)
    const late = off - this.offset
    this.jitter = this.jitter * 0.9 + late * 0.1

    const prev = this.samples[this.samples.length - 1]
    if (prev && prev.a === 'walk' && m.a === 'walk' && this.lastTs) {
      const gap = m.ts - this.lastTs
      if (gap > 0 && gap < 1000) this.interval = this.interval * 0.8 + gap * 0.2
    }
    this.delay = clamp(2 * this.interval + this.jitter, MIN_DELAY, MAX_DELAY)
    this.lastArrival = arrival
    this.lastTs = m.ts

    let t = m.ts + this.offset
    if (prev && t <= prev.t) t = prev.t + 1
    // the sender reports how long its current action has run (k, s)
    const start = m.k !== undefined ? (t - m.k * 1000) / 1000 : t / 1000
    this.samples.push({ t, x: m.x, y: m.y, z: m.z, r: m.r, a: m.a, start })
    if (this.samples.length > MAX_SAMPLES) this.samples.splice(0, this.samples.length - MAX_SAMPLES)
  }

  /** Advances the rendered state to `now` (ms). */
  update(now: number, dt: number) {
    const s = this.samples
    if (!s.length) return
    const rt = now - this.delay
    // drop samples that are no longer needed (keep one before the render time)
    while (s.length > 2 && s[1].t <= rt) s.shift()

    let tx: number, ty: number, tz: number, tr: number
    let cur: Sample
    const last = s[s.length - 1]
    if (rt <= s[0].t || s.length === 1) {
      cur = s[0]
      ;({ x: tx, y: ty, z: tz, r: tr } = cur)
    } else if (rt >= last.t) {
      // late: extrapolate a little along the last movement, then hold
      cur = last
      const before = s[s.length - 2]
      const ahead = Math.min(rt - last.t, MAX_EXTRAPOLATE)
      const span = last.t - before.t
      if (last.a === 'walk' && span > 0 && span < 500 && Math.hypot(last.x - before.x, last.z - before.z) < SNAP_DISTANCE) {
        const k = ahead / span
        tx = last.x + (last.x - before.x) * k
        ty = last.y + (last.y - before.y) * k
        tz = last.z + (last.z - before.z) * k
      } else {
        tx = last.x
        ty = last.y
        tz = last.z
      }
      tr = last.r
    } else {
      let i = 0
      while (s[i + 1].t < rt) i++
      const a = s[i]
      const b = s[i + 1]
      // a jump between two states (teleport): stay, then snap, instead of sliding across the map
      const k = Math.hypot(b.x - a.x, b.z - a.z) > SNAP_DISTANCE ? 0 : (rt - a.t) / (b.t - a.t)
      tx = a.x + (b.x - a.x) * k
      ty = a.y + (b.y - a.y) * k
      tz = a.z + (b.z - a.z) * k
      tr = angleLerp(a.r, b.r, k)
      cur = a
    }

    const dx = tx - this.x
    const dy = ty - this.y
    const dz = tz - this.z
    const err = Math.hypot(dx, dz)
    const px = this.x
    const pz = this.z
    if (!this.placed || err > SNAP_DISTANCE || Math.abs(dy) > 2) {
      this.x = tx
      this.y = ty
      this.z = tz
      this.yaw = tr
      this.placed = true
    } else if (err < 0.1) {
      this.x = tx
      this.y = ty
      this.z = tz
    } else {
      // a correction (e.g. after extrapolating): close the gap quickly instead of jumping
      const k = 1 - Math.exp(-dt * 20)
      this.x += dx * k
      this.y += dy * k
      this.z += dz * k
    }
    // smooth the facing
    this.yaw = angleLerp(this.yaw, tr, 1 - Math.exp(-dt * 14))

    const moved = Math.hypot(this.x - px, this.z - pz)
    this.speed = dt > 0 ? this.speed * 0.8 + (moved / dt) * 0.2 : this.speed
    this.anim = cur.a
    this.actionStart = cur.start
    // the same cadence as the local player: 7.5 rad/s at 2.3 m/s
    if (this.anim === 'walk') this.phase += dt * 7.5 * Math.min(1.3, this.speed / 2.3)
  }
}

/** Remote players by id. */
export const remotes = new Map<string, Remote>()

// dev-only handle for automated checks
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__remotes = remotes
