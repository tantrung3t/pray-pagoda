// Incense sticks held between a visitor's joined palms while lighting incense ("Thắp nhang"): 1, 3 or 5 thin
// sticks with a red handle end and a glowing tip, and a faint wisp of smoke. Geometry and materials are
// shared by every holder; no lights.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { fingerDirection, gripPoint, setWorldBasis } from './handGrips'
import { STICK_BELOW as BELOW, STICK_FAN, STICK_HANDLE as HANDLE, STICK_LEN as LEN, STICK_SPACING } from '../../lib/incenseRite'

/** Most sticks one offering holds (the panel offers 1, 3 or 5). */
export const MAX_HELD = 5

// the same sticks as in the burner (IncenseBurner.tsx), a little thinner
const handleGeo = new THREE.CylinderGeometry(0.004, 0.004, HANDLE, 5).translate(0, HANDLE / 2, 0)
const bodyGeo = new THREE.CylinderGeometry(0.0045, 0.0045, LEN - HANDLE, 5).translate(0, HANDLE + (LEN - HANDLE) / 2, 0)
const tipGeo = new THREE.SphereGeometry(0.006, 6, 4).translate(0, LEN, 0)
const handleMat = new THREE.MeshStandardMaterial({ color: '#b2382a', roughness: 0.8 })
const bodyMat = new THREE.MeshStandardMaterial({ color: '#4c241a', roughness: 0.9 })
const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.6, 0.3), toneMapped: false })

/** soft round puff for the smoke sprites */
let puffTex: THREE.Texture | null = null
function puff() {
  if (!puffTex) {
    const c = document.createElement('canvas')
    c.width = c.height = 32
    const g = c.getContext('2d')!
    const r = g.createRadialGradient(16, 16, 0, 16, 16, 16)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 32, 32)
    puffTex = new THREE.CanvasTexture(c)
  }
  return puffTex
}

/** The sticks of a bundle of `n`: side offset and lean of each, a slight fan. */
function layout(i: number, n: number): [number, number] {
  const k = i - (n - 1) / 2
  return [k * STICK_SPACING, -k * STICK_FAN]
}

/** Shows the first `count` sticks of a bundle and fans them out. */
function arrange(bundle: THREE.Object3D, count: number) {
  bundle.children.forEach((stick, i) => {
    stick.visible = i < count
    if (i < count) {
      const [x, lean] = layout(i, count)
      stick.position.set(x, -BELOW, 0)
      stick.rotation.set(0, 0, lean)
    }
  })
}

/** The bundle: MAX_HELD sticks along +y from its origin (the bottom of the handles), the first `count` shown. */
function Sticks({ group }: { group: React.Ref<THREE.Group> }) {
  return (
    <group ref={group} visible={false}>
      {Array.from({ length: MAX_HELD }, (_, i) => (
        <group key={i}>
          <mesh geometry={handleGeo} material={handleMat} />
          <mesh geometry={bodyGeo} material={bodyMat} />
          <mesh geometry={tipGeo} material={tipMat} />
        </group>
      ))}
    </group>
  )
}

/** glowing tips flicker together (one shared material) */
function flicker(t: number) {
  const f = 4 + Math.sin(t * 6) * 1.2 + Math.sin(t * 13.7) * 0.6
  tipMat.color.setRGB(f, f * 0.25, f * 0.05)
}

const _gr = new THREE.Vector3()
const _gl = new THREE.Vector3()
const _dr = new THREE.Vector3()
const _dl = new THREE.Vector3()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()
const _tip = new THREE.Vector3()
const _side = new THREE.Vector3()
const _fwd = new THREE.Vector3()
const _q = new THREE.Quaternion()

const _up = new THREE.Vector3(0, 1, 0)
const _goal = new THREE.Vector3()

/**
 * Planting the sticks (the incense rite): `at` is where the bundle's lower end should be (world), `reach`
 * how much it is drawn there from the hands (0–1), `upright` how much the sticks are turned straight up.
 */
export interface PlantHold {
  at: THREE.Vector3
  reach: number
  upright: number
}

/** Per-model fine tuning (characters.json `incense`): metres along the stick and towards the chest. */
export interface IncenseHold {
  /** shift along the sticks (m, + towards the tips) */
  along?: number
  /** shift away from the body (m, + forwards) */
  out?: number
}

/**
 * Sticks held by a skinned character: render `node` beside the character (in its root group) and call
 * `place(model, count)` from the character's onPose every frame (count 0 hides them). Placed at the grip
 * of the right hand (mixamorig:RightHand), between both palms when they are joined, pointing where the
 * fingers point (upwards when the palms are joined), with a smoke wisp rising from the tips. Hidden by
 * itself when not placed for a moment (e.g. while the procedural figure stands in).
 */
export function useHeldIncense(hold?: IncenseHold) {
  const bundle = useRef<THREE.Group>(null)
  const smoke = useRef<THREE.Group>(null)
  const placedAt = useRef(-Infinity)
  const shown = useRef(0)
  // two puffs per holder, each fading in and out on its own way up (own materials for their opacity)
  const puffs = useMemo(
    () => [0, 1].map(() => new THREE.SpriteMaterial({ map: puff(), color: '#e4e0d8', transparent: true, depthWrite: false, opacity: 0 })),
    [],
  )
  useEffect(() => () => puffs.forEach((m) => m.dispose()), [puffs])
  const hide = () => {
    if (bundle.current) bundle.current.visible = false
    if (smoke.current) smoke.current.visible = false
    shown.current = 0
  }
  useFrame(() => {
    if (shown.current && performance.now() - placedAt.current > 250) hide()
  })
  const place = (model: THREE.Object3D, count: number, plant?: PlantHold) => {
    const b = bundle.current
    const s = smoke.current
    if (!b || !s || count <= 0 || !gripPoint(model, 'Right', _gr) || !fingerDirection(model, 'Right', _dr)) {
      hide()
      return
    }
    if (shown.current !== count) arrange(b, count)
    shown.current = count
    placedAt.current = performance.now()
    b.visible = s.visible = true
    // joined palms: between the two grips, along both hands' fingers; else in the right fist
    const joined = gripPoint(model, 'Left', _gl) && fingerDirection(model, 'Left', _dl) && _gl.distanceTo(_gr) < 0.12
    if (joined) {
      _gr.add(_gl).multiplyScalar(0.5)
      _dr.add(_dl).normalize()
    }
    // held nearly upright, leaning a little forwards and with the hands (fingers may point anywhere)
    model.getWorldQuaternion(_q)
    _fwd.set(0, 0, 1).applyQuaternion(_q)
    _y.set(0, 1, 0).addScaledVector(_fwd, 0.15).addScaledVector(_dr, 0.45).normalize()
    if (plant) _y.lerp(_up, plant.upright).normalize()
    // across the palms (left to right hand), else the character's own side axis
    if (joined) _side.copy(_gl).sub(_gr)
    if (!joined || _side.lengthSq() < 1e-6) _side.set(1, 0, 0).applyQuaternion(_q)
    _x.copy(_side).addScaledVector(_y, -_side.dot(_y))
    if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0)
    _x.normalize()
    _z.crossVectors(_x, _y)
    if (hold?.along) _gr.addScaledVector(_y, hold.along)
    if (hold?.out) _gr.addScaledVector(_z, hold.out)
    // the bundle's origin is the lower end of the sticks
    _gr.addScaledVector(_y, -BELOW)
    if (plant) _gr.lerp(_goal.copy(plant.at), plant.reach)
    _gr.addScaledVector(_y, BELOW)
    setWorldBasis(b, _x, _y, _z, _gr)
    // smoke: rises straight up from the tips (its group is not turned with the hands)
    _tip.copy(_gr).addScaledVector(_y, LEN - BELOW)
    s.parent?.worldToLocal(_tip)
    s.position.copy(_tip)
    const t = performance.now() / 1000
    flicker(t)
    s.children.forEach((p, i) => {
      const k = (t * 0.45 + i * 0.5) % 1
      p.position.set(Math.sin(t * 1.3 + i * 2) * 0.015 * k, 0.02 + k * 0.26, 0)
      p.scale.set(0.025 + k * 0.06, 0.06 + k * 0.12, 1)
      puffs[i].opacity = 0.2 * Math.sin(k * Math.PI)
    })
  }
  const node = (
    <>
      <Sticks group={bundle} />
      <group ref={smoke} visible={false}>
        {puffs.map((m, i) => (
          <sprite key={i} material={m} />
        ))}
      </group>
    </>
  )
  return { node, place }
}

/**
 * Sticks for the procedural figure, held at its joined hands (fixed in its frame). Show them with
 * showFixedSticks(group, count).
 */
export function FixedIncense({ group }: { group: React.Ref<THREE.Group> }) {
  return (
    <group position={[0, 1.2, 0.42]}>
      <Sticks group={group} />
    </group>
  )
}

export function showFixedSticks(group: THREE.Group | null, count: number) {
  if (!group) return
  group.visible = count > 0
  if (count > 0 && group.userData.count !== count) {
    arrange(group, count)
    group.userData.count = count
  }
  if (count > 0) flicker(performance.now() / 1000)
}
