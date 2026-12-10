import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { QUALITY } from '../lib/quality'
import { world } from '../lib/world'
import { BELL_TOWER, BURNER, GATE_Z, HALL, POND, STONE_LANTERNS } from '../lib/layout'
import { DOCK } from '../lib/river'

/**
 * Night lighting from the pagoda's lamps.
 *
 * Every lamp is an anchor. A small, fixed pool of real point lights (no shadows; the pool size
 * depends on the quality preset) is handed to the anchors nearest to where the camera looks.
 * The number of lights never changes while the scene runs, so switching lamps on and off or
 * moving them between anchors only changes uniforms and never recompiles a shader. A light
 * fades out before it moves to another anchor and fades in there, so nothing pops.
 *
 * Every anchor also gets a soft additive pool of light painted on the ground under it, which
 * costs no per-pixel lighting: it carries the full glow while the anchor has no real light and
 * a faint one under a real light. On low quality, most lamps are lit this way.
 */

interface Anchor {
  pos: THREE.Vector3
  /** candela at full night */
  intensity: number
  /** cut-off distance of the light */
  distance: number
  color: string
  /** painted light pool on the ground: centre x, ground height, centre z, radius */
  pool?: [x: number, y: number, z: number, r: number]
}

/** warm lamp light, about 2700 K */
const LAMP = '#ffad60'
const RED_LANTERN = '#ff9c5a'
const CANDLE = '#ff9548'

const stoneLantern = (x: number, z: number): Anchor => {
  // a lantern close to the lotus pond paints a smaller pool, moved away from the water
  const ex = (x - POND.x) / POND.rx
  const ez = (z - POND.z) / POND.rz
  const nearPond = Math.hypot(ex, ez) < 1.8
  const away = Math.hypot(x - POND.x, z - POND.z) || 1
  return {
    pos: new THREE.Vector3(x, 1.17, z),
    intensity: 7,
    distance: 13,
    color: LAMP,
    pool: nearPond ? [x + ((x - POND.x) / away) * 1.2, 0.03, z + ((z - POND.z) / away) * 1.2, 2.2] : [x, 0.03, z, 3.4],
  }
}

const ANCHORS: Anchor[] = [
  // stone lanterns: the light sits in the lantern's firebox
  ...STONE_LANTERNS.map(([x, z]) => stoneLantern(x, z)),
  // red lanterns hung under the main hall's veranda eave (one light for each pair); their pool
  // lies on the courtyard in front of the platform, since the veranda floor is too narrow for it
  ...[-4.05, 4.05].map((x): Anchor => ({ pos: new THREE.Vector3(x, 4.1, HALL.z + 6.1), intensity: 12, distance: 15, color: RED_LANTERN, pool: [x, 0.03, HALL.z + HALL.halfD + 2.1, 2.6] })),
  // red lanterns on the gate pillars, outside the gate
  ...[-5.85, 5.85].map((x): Anchor => ({ pos: new THREE.Vector3(x, 3.1, GATE_Z + 1.0), intensity: 10, distance: 13, color: RED_LANTERN, pool: [x, 0.03, GATE_Z + 1.6, 2.6] })),
  // the lanterns hanging inside the main hall (one light for each side pair), pool on the hall floor
  ...[-4.05, 4.05].map((x): Anchor => ({ pos: new THREE.Vector3(x, HALL.floorY + 3.0, HALL.z - 0.15), intensity: 5, distance: 9, color: RED_LANTERN, pool: [x, HALL.floorY + 0.03, HALL.z - 0.15, 2.4] })),
  // the bell tower's pair of lanterns, pool on the ground in front of its plinth
  { pos: new THREE.Vector3(BELL_TOWER.x, 3.3, BELL_TOWER.z + 2.1), intensity: 10, distance: 13, color: RED_LANTERN, pool: [BELL_TOWER.x, 0.03, BELL_TOWER.z + 3.6, 2.4] },
  // embers and candles around the incense burner
  { pos: new THREE.Vector3(BURNER.x, 1.6, BURNER.z + 0.9), intensity: 5, distance: 10, color: CANDLE, pool: [BURNER.x, 0.03, BURNER.z, 2.8] },
  // the stone lantern at the river landing, pool on the bank (not over the water)
  { pos: new THREE.Vector3(DOCK.x - 1.6, 1.15, DOCK.z - 2.4), intensity: 7, distance: 13, color: LAMP, pool: [DOCK.x - 1.6, 0.03, DOCK.z - 3.3, 2.1] },
]

const GLOW = new THREE.Color(2.4, 1.5, 0.7)

/**
 * The glowing firebox of the stone lanterns (shared, so StaticMerge batches them): a dim warm
 * glow by day, bright enough at night for the bloom to pick it up.
 */
export const lanternGlowMaterial = new THREE.MeshBasicMaterial({ color: GLOW.clone().multiplyScalar(0.5), toneMapped: false })

/** The user's lamp brightness setting ("Độ sáng đèn"), read every frame; a bad stored value counts as 1. */
function brightness() {
  const v = useStore.getState().lampBrightness
  return Number.isFinite(v) ? THREE.MathUtils.clamp(v, 0.25, 2) : 1
}

/** How brightly the lamps burn right now: 0 by day, about 0.5 at dusk, 1 at night (times the user's setting). */
export function lampLevel() {
  return world.lamps * brightness()
}

const poolTexture = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  // roughly an inverse-square falloff that reaches zero at the rim
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.15, 'rgba(255,255,255,0.72)')
  grd.addColorStop(0.35, 'rgba(255,255,255,0.34)')
  grd.addColorStop(0.6, 'rgba(255,255,255,0.12)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
})()

/** Painted light pools on the ground: one instanced mesh, coloured per lamp every frame. */
function LightPools({ level }: { level: Float32Array }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const pools = useMemo(() => ANCHORS.flatMap((a, i) => (a.pool ? [{ a, i, pool: a.pool }] : [])), [])
  const geom = useMemo(() => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: poolTexture,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        // fog would add its own colour to an additive surface
        fog: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    [],
  )
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), c: new THREE.Color(), q: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3() }), [])
  const placed = useRef(false)

  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    if (!placed.current) {
      placed.current = true
      pools.forEach(({ pool: [x, y, z, r] }, k) => {
        mesh.setMatrixAt(k, tmp.m.compose(tmp.p.set(x, y, z), tmp.q, tmp.s.set(r, 1, r)))
        // create the colour attribute before the first draw, so the shader is compiled once with it
        mesh.setColorAt(k, tmp.c.setRGB(0, 0, 0))
      })
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    const lamps = lampLevel()
    mesh.visible = lamps > 0.002
    if (!mesh.visible) return
    pools.forEach(({ a, i }, k) => {
      // full painted glow while the lamp has no real light, a faint one under a real light
      const strength = lamps * (0.06 + 0.22 * (1 - level[i])) * (a.intensity / 7)
      mesh.setColorAt(k, tmp.c.set(a.color).multiplyScalar(Math.min(strength, 0.6)))
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  return <instancedMesh ref={ref} args={[geom, mat, pools.length]} frustumCulled={false} renderOrder={1} />
}

export function LampLights() {
  const count = QUALITY[useStore((s) => s.quality)].lamps
  const lights = useRef<(THREE.PointLight | null)[]>([])
  // per anchor: how much of a real light it has right now (0..1)
  const level = useMemo(() => new Float32Array(ANCHORS.length), [])
  const slots = useMemo(() => Array.from({ length: count }, () => ({ anchor: -1 })), [count])
  const state = useMemo(() => ({ wanted: new Set<number>(), nextRank: 0, dir: new THREE.Vector3(), focus: new THREE.Vector3(), order: ANCHORS.map((_, i) => i), dist: new Float32Array(ANCHORS.length) }), [])

  useFrame(({ camera, clock }, dt) => {
    const lamps = lampLevel()
    const t = clock.elapsedTime
    lanternGlowMaterial.color.copy(GLOW).multiplyScalar(0.5 + Math.min(lamps, 1.5) * 0.9)
    // rank the anchors by distance to a point a little ahead of the camera, a few times a second
    if (t >= state.nextRank) {
      state.nextRank = t + 0.25
      camera.getWorldDirection(state.dir)
      state.dir.y = 0
      if (state.dir.lengthSq() > 1e-6) state.dir.normalize()
      state.focus.copy(camera.position).addScaledVector(state.dir, 7)
      state.focus.y = 1
      ANCHORS.forEach((a, i) => (state.dist[i] = a.pos.distanceToSquared(state.focus)))
      state.order.sort((a, b) => state.dist[a] - state.dist[b])
      state.wanted.clear()
      for (let k = 0; k < count; k++) state.wanted.add(state.order[k])
    }
    // a slot keeps its anchor while it is wanted; otherwise it fades out and then moves to a wanted anchor without a light
    const step = Math.min(1, dt * 2.5)
    slots.forEach((slot, k) => {
      if (slot.anchor >= 0 && !state.wanted.has(slot.anchor)) {
        level[slot.anchor] = Math.max(0, level[slot.anchor] - step)
        if (level[slot.anchor] === 0 || lamps <= 0.002) {
          level[slot.anchor] = 0
          slot.anchor = -1
        }
      }
      if (slot.anchor < 0) {
        for (const i of state.order) {
          if (state.wanted.has(i) && !slots.some((s) => s.anchor === i)) {
            slot.anchor = i
            // in daylight there is nothing to fade
            level[i] = lamps <= 0.002 ? 1 : 0
            break
          }
        }
      } else if (state.wanted.has(slot.anchor)) {
        level[slot.anchor] = Math.min(1, level[slot.anchor] + step)
      }
      const light = lights.current[k]
      if (!light) return
      if (slot.anchor < 0 || lamps <= 0.002) {
        light.intensity = 0
        return
      }
      const a = ANCHORS[slot.anchor]
      light.position.copy(a.pos)
      light.color.set(a.color)
      light.distance = a.distance
      // a gentle flame flicker
      const flicker = 1 + Math.sin(t * 7.3 + slot.anchor * 1.7) * 0.03 + Math.sin(t * 12.1 + slot.anchor) * 0.02
      light.intensity = a.intensity * lamps * level[slot.anchor] * flicker
    })
  })

  return (
    <>
      {slots.map((_, k) => (
        <pointLight key={`${count}-${k}`} ref={(l) => void (lights.current[k] = l)} intensity={0} decay={2} distance={13} castShadow={false} />
      ))}
      <LightPools level={level} />
    </>
  )
}
