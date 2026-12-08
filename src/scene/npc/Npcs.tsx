import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { Monk, newRig, type MonkRig } from './Monk'
import { SpeechBubble } from '../SpeechBubble'
import { BANYAN, READER_POS } from '../../lib/layout'
import { M } from '../materials'
import { npcPositions, npcTalk, type NpcId } from '../../lib/npcs'
import { dynamicObstacles } from '../../lib/navigation'
import { player } from '../../lib/player'
import { findPath } from '../../lib/pathfinding'
import { AnimatedCharacter, CharacterBoundary, loadManifest, type CharacterSpec, type CharacterState } from '../character/AnimatedCharacter'
import { gripPoint, setWorldBasis } from '../character/handGrips'

const NOVICE_SCALE = 0.68

/* ------------------------------------------------------------------ */
/* Fallen banyan leaves: shared state so the sweeper can push them.    */
/* ------------------------------------------------------------------ */

const LEAF_COUNT = 150
const leaves = Array.from({ length: LEAF_COUNT }, () => ({
  x: 0,
  z: 0,
  rot: Math.random() * Math.PI * 2,
  fallStart: -1, // seconds; >= 0 while the leaf is falling from the canopy
  fromX: 0,
  fromZ: 0,
  toX: 0,
  toZ: 0,
}))

function scatterLeaf(l: (typeof leaves)[number]) {
  // land under the canopy or drift a little into the courtyard
  const a = Math.random() * Math.PI * 2
  const d = Math.sqrt(Math.random()) * 5.5
  l.x = BANYAN.x + Math.cos(a) * d + Math.random() * 2.5
  l.z = BANYAN.z + Math.sin(a) * d * 0.9 - 1.5
}
leaves.forEach(scatterLeaf)

const leafGeom = (() => {
  const s = new THREE.Shape()
  s.moveTo(0, -0.09)
  s.bezierCurveTo(0.09, -0.07, 0.08, 0.05, 0, 0.11)
  s.bezierCurveTo(-0.08, 0.05, -0.09, -0.07, 0, -0.09)
  const g = new THREE.ShapeGeometry(s, 6)
  g.rotateX(-Math.PI / 2)
  return g
})()

function Leaves() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const o = useMemo(() => new THREE.Object3D(), [])
  const nextFall = useRef(2)
  useLayoutEffect(() => {
    const palette = ['#c99a2e', '#a86f24', '#7f5a26', '#b5a03a', '#6e7f2c']
    const c = new THREE.Color()
    for (let i = 0; i < LEAF_COUNT; i++) ref.current!.setColorAt(i, c.set(palette[i % palette.length]))
    ref.current!.instanceColor!.needsUpdate = true
  }, [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = clock.elapsedTime
    // every few seconds a leaf drops from the canopy
    if (t > nextFall.current) {
      nextFall.current = t + 1.5 + Math.random() * 2.5
      const l = leaves[Math.floor(Math.random() * LEAF_COUNT)]
      if (l.fallStart < 0) {
        const a = Math.random() * Math.PI * 2
        const d = Math.random() * 4.5
        l.fromX = BANYAN.x + Math.cos(a) * d
        l.fromZ = BANYAN.z + Math.sin(a) * d
        const prev = { x: l.x, z: l.z }
        scatterLeaf(l)
        l.toX = l.x
        l.toZ = l.z
        l.x = prev.x
        l.z = prev.z
        l.fallStart = t
      }
    }
    for (let i = 0; i < LEAF_COUNT; i++) {
      const l = leaves[i]
      let y = 0.03 + (i % 7) * 0.002
      let x = l.x
      let z = l.z
      let tiltX = 0
      if (l.fallStart >= 0) {
        const k = (t - l.fallStart) / 6
        if (k >= 1) {
          l.fallStart = -1
          l.x = l.toX
          l.z = l.toZ
          x = l.x
          z = l.z
        } else {
          // flutter down in a swaying spiral
          x = l.fromX + (l.toX - l.fromX) * k + Math.sin(k * 14) * 0.35
          z = l.fromZ + (l.toZ - l.fromZ) * k + Math.cos(k * 11) * 0.25
          y = 5 * (1 - k) + y
          tiltX = Math.sin(k * 20) * 0.9
        }
      }
      o.position.set(x, y, z)
      o.rotation.set(tiltX, l.rot + (l.fallStart >= 0 ? t * 2 : 0), 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[leafGeom, undefined, LEAF_COUNT]} receiveShadow frustumCulled={false}>
      <meshStandardMaterial roughness={0.9} side={THREE.DoubleSide} />
    </instancedMesh>
  )
}

/* ------------------------------------------------------------------ */
/* Shared helpers                                                       */
/* ------------------------------------------------------------------ */

const TALK_MS = 6000

function useTalk(id: NpcId, lines: string[]) {
  const [text, setText] = useState<string | null>(null)
  const until = useRef(0)
  const talk = (e?: ThreeEvent<MouseEvent>) => {
    e?.stopPropagation()
    const line = lines[Math.floor(Math.random() * lines.length)]
    setText(line)
    until.current = performance.now() + TALK_MS
  }
  const isTalking = () => performance.now() < until.current
  /** seconds since the current line started */
  const talkTime = () => (performance.now() - (until.current - TALK_MS)) / 1000
  // the bubble closes on the same clock as the talking pose (a timer could drift from the frame clock)
  useFrame(() => {
    if (text !== null && !isTalking()) setText(null)
  })
  useEffect(() => {
    npcTalk[id] = () => talk()
    return () => {
      delete npcTalk[id]
    }
  })
  const hover = {
    onPointerOver: () => (document.body.style.cursor = 'pointer'),
    onPointerOut: () => (document.body.style.cursor = ''),
  }
  return { text, talk, isTalking, talkTime, close: () => setText(null), hover }
}

const turnTowards = (current: number, target: number, k: number) => {
  let d = target - current
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return current + d * k
}

function animateWalk(rig: MonkRig, phase: number, amount: number) {
  const s = Math.sin(phase)
  if (rig.footL) rig.footL.position.z = 0.12 + s * 0.13 * amount
  if (rig.footR) rig.footR.position.z = 0.12 - s * 0.13 * amount
  if (rig.body) rig.body.position.y = Math.abs(Math.cos(phase)) * 0.025 * amount
}

const tmpV = new THREE.Vector3()

/* ------------------------------------------------------------------ */
/* Polite walking: monks never walk into the visitor. When the visitor */
/* stands in the way they wait a moment, then step around along the   */
/* navigation mesh and carry on.                                       */
/* ------------------------------------------------------------------ */

const VISITOR_R = 0.3
/** gap (m) kept in front of a walking monk */
const LOOK_AHEAD = 1
/** seconds a monk waits for the visitor before stepping around */
const WAIT_BEFORE_DETOUR = 1.2

interface Walker {
  x: number
  z: number
  /** corners of a path around the visitor, ending at the current stop */
  detour: { x: number; z: number }[]
  wait: number
}

type Step = { state: 'arrived' } | { state: 'waiting' } | { state: 'walking'; dx: number; dz: number }

/** Plans a path around the visitor (on the side the monk is already on, else the other) to the stop. */
function planDetour(w: Walker, r: number, ux: number, uz: number, side: number, stopX: number, stopZ: number) {
  const px = player.pos.x
  const pz = player.pos.z
  const R = r + VISITOR_R + 0.45
  const from = new THREE.Vector3(w.x, 0, w.z)
  for (const s of side > 0 ? [-1, 1] : [1, -1]) {
    // beside the visitor and a little past them
    const cx = px + uz * s * R + ux * 0.2
    const cz = pz - ux * s * R + uz * 0.2
    const a = findPath(from, new THREE.Vector3(cx, 0, cz))
    const end = a?.[a.length - 1]
    if (!a || !end || Math.hypot(end.x - cx, end.z - cz) > 0.15) continue
    const b = findPath(end, new THREE.Vector3(stopX, 0, stopZ))
    if (!b) continue
    w.detour = [...a, ...b].map((p) => ({ x: p.x, z: p.z }))
    return
  }
}

/** One step of a monk of radius `r` towards a stop, keeping clear of the visitor. */
function politeStep(w: Walker, r: number, stopX: number, stopZ: number, speed: number, dt: number): Step {
  while (w.detour.length && Math.hypot(w.detour[0].x - w.x, w.detour[0].z - w.z) < 0.05) w.detour.shift()
  const tx = w.detour.length ? w.detour[0].x : stopX
  const tz = w.detour.length ? w.detour[0].z : stopZ
  const dx = tx - w.x
  const dz = tz - w.z
  const d = Math.hypot(dx, dz)
  const clear = r + VISITOR_R
  if (!w.detour.length) {
    if (d < 0.05) return { state: 'arrived' }
    // the visitor stands on the stop itself: close enough
    if (Math.hypot(stopX - player.pos.x, stopZ - player.pos.z) < clear + 0.2 && d < clear + 1.3) {
      w.wait = 0
      return { state: 'arrived' }
    }
  }
  const ux = dx / d
  const uz = dz / d
  const ox = player.pos.x - w.x
  const oz = player.pos.z - w.z
  const ahead = ox * ux + oz * uz
  const side = ox * uz - oz * ux
  const blocked = ahead > 0 && ahead < clear + LOOK_AHEAD && Math.abs(side) < clear + 0.15
  if (!blocked) {
    w.wait = 0
    const v = Math.min(d, speed * dt)
    w.x += ux * v
    w.z += uz * v
    return { state: 'walking', dx: ux, dz: uz }
  }
  w.wait += dt
  if (w.wait > WAIT_BEFORE_DETOUR) {
    w.wait = 0
    w.detour = []
    planDetour(w, r, ux, uz, side, stopX, stopZ)
  }
  return { state: 'waiting' }
}

/* ------------------------------------------------------------------ */
/* The novices: the chibi "chú tiểu" model when the manifest has one    */
/* (public/characters/novice_chibi.glb), else the procedural figure.  */
/* ------------------------------------------------------------------ */

/** The `novice` entry of the character manifest, once loaded (undefined without one). */
function useNoviceSpec() {
  const [spec, setSpec] = useState<CharacterSpec | undefined>()
  useEffect(() => {
    loadManifest().then((m) => setSpec(m.novice))
  }, [])
  return spec
}

/** The skinned novice, with the procedural `figure` while it loads, without a model, and if it fails. */
function NoviceBody({ spec, getState, onPose, figure }: { spec?: CharacterSpec; getState: () => CharacterState; onPose: (model: THREE.Object3D) => void; figure: ReactNode }) {
  if (!spec) return figure
  return (
    <CharacterBoundary fallback={figure}>
      <Suspense fallback={figure}>
        <AnimatedCharacter spec={spec} getState={getState} fallback={figure} onPose={onPose} />
      </Suspense>
    </CharacterBoundary>
  )
}

/** ms after its last pose during which the skinned novice counts as shown (else the procedural one is) */
const POSED_RECENTLY = 250
const UP = new THREE.Vector3(0, 1, 0)
const _gu = new THREE.Vector3()
const _gl = new THREE.Vector3()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()
const _m = new THREE.Matrix4()

/* ------------------------------------------------------------------ */
/* Novice sweeping banyan leaves with a bamboo broom                   */
/* ------------------------------------------------------------------ */

/** ground speed (m/s) of the skinned novice's sweeping shuffle (novice_chibi.glb#sweep) */
const SWEEP_SPEED = 0.23
/** upper grip to the bottom of the bristles (m), as in the baked sweep and hold clips */
const BROOM_LEN = 0.74
const BRISTLES = new THREE.MeshStandardMaterial({ color: '#b89a55', roughness: 1, side: THREE.DoubleSide })

function sweepRoute() {
  const pts: [number, number][] = []
  let dir = 1
  for (let z = 5.6; z <= 9.6; z += 1) {
    pts.push(dir > 0 ? [-7.2, z] : [-2.4, z], dir > 0 ? [-2.4, z] : [-7.2, z])
    dir = -dir
  }
  return pts.concat([...pts].reverse())
}

function Sweeper() {
  const root = useRef<THREE.Group>(null)
  const broom = useRef<THREE.Group>(null)
  const head = useRef<THREE.Object3D>(null)
  const rig = useMemo(newRig, [])
  const route = useMemo(sweepRoute, [])
  const st = useRef({ i: 0, x: route[0][0], z: route[0][1], yaw: Math.PI / 2, phase: 0, prev: new THREE.Vector3(), has: false, detour: [] as Walker['detour'], wait: 0 })
  const { text, talk, isTalking, talkTime, close, hover } = useTalk('sweeper', [
    'A Di Đà Phật! Con chào thí chủ.',
    'Lá rụng về cội. Quét lá cũng là quét lòng mình đó ạ.',
    'Quét xong lá lại rơi… nên con cứ quét thôi.',
    'Thí chủ ghé gốc đa ngồi nghỉ cho mát nha.',
  ])
  // skinned novice: its broom is drawn through the two hands' grips (see onPose)
  const spec = useNoviceSpec()
  const anim = useRef<CharacterState>({ state: 'idle' })
  const getState = useMemo(() => () => anim.current, [])
  const skBroom = useRef<THREE.Group>(null)
  const skTip = useMemo(() => new THREE.Vector3(), [])
  const skDir = useMemo(() => new THREE.Vector3(0, -1, 0), [])
  const posedAt = useRef(-Infinity)
  const onPose = useMemo(
    () => (model: THREE.Object3D) => {
      const b = skBroom.current
      if (!b || !gripPoint(model, 'Left', _gu) || !gripPoint(model, 'Right', _gl)) return
      // the handle runs from the upper (left) grip through the lower (right) one; the fan spreads sideways
      const down = _z.copy(_gl).sub(_gu).normalize()
      // eased, so that the handle does not flick round while the clips blend and the grips cross
      const now = performance.now()
      const dt = (now - posedAt.current) / 1000
      if (dt < 0.25) down.lerpVectors(skDir, down, 1 - Math.exp(-dt * 12)).normalize()
      // never pointing up: at least 17 degrees below level
      if (down.y > -0.3) {
        const h = Math.hypot(down.x, down.z)
        if (h < 1e-4) down.set(0, -1, 0)
        else down.set((down.x / h) * 0.954, -0.3, (down.z / h) * 0.954)
      }
      skDir.copy(down)
      _y.copy(down).negate()
      _x.crossVectors(_y, UP)
      if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0)
      _x.normalize()
      _z.crossVectors(_x, _y)
      skTip.copy(_gu).addScaledVector(_y, -BROOM_LEN)
      setWorldBasis(b, _x, _y, _z, _gu)
      posedAt.current = now
    },
    [skTip, skDir],
  )

  useFrame(({ clock }, dt) => {
    const s = st.current
    const g = root.current
    if (!g) return
    const t = clock.elapsedTime
    const skinned = performance.now() - posedAt.current < POSED_RECENTLY
    if (skBroom.current) skBroom.current.visible = skinned
    const talking = isTalking()
    let still = talking // not walking: talking, or waiting for the visitor
    if (talking) {
      tmpV.copy(player.pos)
      s.yaw = turnTowards(s.yaw, Math.atan2(tmpV.x - s.x, tmpV.z - s.z), Math.min(1, dt * 4))
    } else {
      const [tx, tz] = route[s.i]
      const step = politeStep(s, 0.3, tx, tz, skinned ? SWEEP_SPEED : 0.28, dt)
      if (step.state === 'arrived') s.i = (s.i + 1) % route.length
      else if (step.state === 'walking') {
        s.yaw = turnTowards(s.yaw, Math.atan2(step.dx, step.dz), Math.min(1, dt * 3))
        s.phase += dt * 5
      } else still = true // waiting for the visitor, broom at rest
    }
    g.position.set(s.x, 0, s.z)
    g.rotation.y = s.yaw
    npcPositions.sweeper.set(s.x, 0, s.z)
    dynamicObstacles.set('sweeper', { x: s.x, z: s.z, r: 0.3 })

    // skinned: sweeping shuffle, or standing with the broom upright; greets with a little bow
    const since = talkTime()
    const bow = talking && since < 1.6 ? Math.sin((since / 1.6) * Math.PI) : 0
    anim.current = still ? { state: 'idle', bend: bow * 0.4, nod: bow * 0.25 } : { state: 'sweep' }

    // procedural figure: broom pulled on the ground, then lifted back
    animateWalk(rig, s.phase, still ? 0 : 1)
    const cyc = (t * 0.55) % 1
    const k = cyc < 0.6 ? cyc / 0.6 : 1 - (cyc - 0.6) / 0.4
    const swing = still ? 0 : 0.75 - k * 1.5
    if (broom.current) {
      broom.current.rotation.y = swing
      broom.current.position.y = cyc < 0.6 || still ? 0 : 0.08
    }
    if (rig.armL) rig.armL.rotation.set(-0.95, swing * 0.5, 0.25)
    if (rig.armR) rig.armR.rotation.set(-0.75, swing * 0.5, -0.2)
    if (rig.body) rig.body.rotation.y = swing * 0.2

    // push leaves touched by the broom while its bristles are on the ground
    let touching = false
    if (skinned) {
      tmpV.copy(skTip)
      touching = tmpV.y - g.position.y < 0.05
    } else if (head.current) {
      head.current.getWorldPosition(tmpV)
      touching = cyc < 0.6
    } else return
    if (s.has && touching && !still) {
      const vx = (tmpV.x - s.prev.x) / Math.max(dt, 1e-3)
      const vz = (tmpV.z - s.prev.z) / Math.max(dt, 1e-3)
      for (const l of leaves) {
        if (l.fallStart >= 0) continue
        const dx = l.x - tmpV.x
        const dz = l.z - tmpV.z
        if (dx * dx + dz * dz < 0.2) {
          l.x += vx * dt * 0.9
          l.z += vz * dt * 0.9
          l.rot += dt * 3
        }
      }
    }
    s.prev.copy(tmpV)
    s.has = true
  })

  const figure = (
    <group scale={NOVICE_SCALE}>
      <Monk kind="novice" rig={rig}>
        {/* bamboo broom held in both hands, pivoting at the hands */}
        <group ref={broom} position={[0, 0, 0]}>
          <group position={[0.05, 0.85, 0.3]} rotation={[-0.75, 0, 0]}>
            <mesh position={[0, -0.58, 0]} material={M.wood}>
              <cylinderGeometry args={[0.018, 0.022, 1.16, 6]} />
            </mesh>
            <group position={[0, -1.16, 0]} rotation={[0.75, 0, 0]}>
              <mesh position={[0, 0.12, 0.02]} scale={[1.5, 1, 0.25]} material={BRISTLES}>
                <coneGeometry args={[0.22, 0.35, 10, 1, true]} />
              </mesh>
              <object3D ref={head} position={[0, 0, 0.05]} />
            </group>
          </group>
        </group>
      </Monk>
    </group>
  )

  return (
    <group ref={root} onClick={talk} {...hover}>
      <NoviceBody spec={spec} getState={getState} onPose={onPose} figure={figure} />
      {/* the skinned novice's broom: origin at the upper grip, the handle down -y to the bristles */}
      <group ref={skBroom} visible={false}>
        <mesh position={[0, -0.27, 0]} material={M.wood}>
          <cylinderGeometry args={[0.011, 0.013, 0.74, 6]} />
        </mesh>
        <mesh position={[0, -BROOM_LEN + 0.1, 0]} scale={[1.45, 1, 0.32]} material={BRISTLES}>
          <coneGeometry args={[0.12, 0.2, 10, 1, true]} />
        </mesh>
      </group>
      <SpeechBubble text={text} position={[0, 1.55, 0]} onClose={close} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Abbot walking slowly around the courtyard                           */
/* ------------------------------------------------------------------ */

interface Stop {
  x: number
  z: number
  /** seconds to pause here, and where to face (yaw) while pausing */
  pause?: number
  face?: number
  bow?: boolean
}

const ABBOT_ROUTE: Stop[] = [
  { x: 0, z: -3.6, pause: 6, face: Math.PI, bow: true }, // before the main hall
  { x: 5.2, z: -3.2 },
  { x: 5.6, z: 4 },
  { x: 6.2, z: 10.6, pause: 5, face: Math.atan2(8.6 - 6.2, 12.8 - 10.6) }, // by the wish tree
  { x: 1.2, z: 13.4, pause: 4, face: 0 }, // looking towards the gate
  { x: -1.4, z: 8 },
  { x: -1.6, z: 1.2 },
  { x: -1.6, z: -3.2 }, // walk around the incense burner
]

/** walking speed in m/s: slow, mindful steps */
const ABBOT_SPEED = 0.5

function Abbot() {
  const root = useRef<THREE.Group>(null)
  const rig = useMemo(newRig, [])
  const st = useRef({ i: 1, x: ABBOT_ROUTE[0].x, z: ABBOT_ROUTE[0].z, yaw: 0, phase: 0, pauseUntil: 0, pausedAt: 0, detour: [] as Walker['detour'], wait: 0 })
  // skinned model from public/characters/characters.json, if one is provided
  const [spec, setSpec] = useState<CharacterSpec | undefined>()
  useEffect(() => {
    loadManifest().then((m) => setSpec(m.abbot))
  }, [])
  const anim = useRef<CharacterState>({ state: 'idle' })
  const getState = useMemo(() => () => anim.current, [])
  const { text, talk, isTalking, close, hover } = useTalk('abbot', [
    'A Di Đà Phật. Chúc thí chủ một ngày an lạc.',
    'Tâm an thì cảnh an.',
    'Mỗi bước chân đều có thể là một bước chân thiền.',
    'Buông được thì nhẹ, thí chủ ạ.',
    'Hít vào thật sâu… thở ra thật chậm… mọi chuyện rồi sẽ qua.',
  ])

  useFrame(({ clock }, dt) => {
    const s = st.current
    const g = root.current
    if (!g) return
    const t = clock.elapsedTime
    const talking = isTalking()
    let walking = false
    let joined = false
    let bowAmount = 0
    let bowing: number | null = null // length of the bow in seconds, while bowing
    if (talking) {
      s.yaw = turnTowards(s.yaw, Math.atan2(player.pos.x - s.x, player.pos.z - s.z), Math.min(1, dt * 4))
      joined = true
    } else if (t < s.pauseUntil) {
      const stop = ABBOT_ROUTE[(s.i + ABBOT_ROUTE.length - 1) % ABBOT_ROUTE.length]
      if (stop.face !== undefined) s.yaw = turnTowards(s.yaw, stop.face, Math.min(1, dt * 2.5))
      joined = true
      if (stop.bow) {
        const k = (t - s.pausedAt) / (s.pauseUntil - s.pausedAt)
        bowAmount = Math.sin(Math.min(1, Math.max(0, (k - 0.25) / 0.5)) * Math.PI)
        if (k > 0.25 && k < 0.75) bowing = (s.pauseUntil - s.pausedAt) * 0.5
      }
    } else {
      const stop = ABBOT_ROUTE[s.i]
      const step = politeStep(s, 0.35, stop.x, stop.z, ABBOT_SPEED, dt)
      if (step.state === 'arrived') {
        if (stop.pause) {
          s.pausedAt = t
          s.pauseUntil = t + stop.pause
        }
        s.i = (s.i + 1) % ABBOT_ROUTE.length
      } else if (step.state === 'walking') {
        s.yaw = turnTowards(s.yaw, Math.atan2(step.dx, step.dz), Math.min(1, dt * 2.5))
        s.phase += dt * 4.2
        walking = true
      } else joined = true // waiting for the visitor to pass, palms joined
    }
    g.position.set(s.x, 0, s.z)
    g.rotation.y = s.yaw
    npcPositions.abbot.set(s.x, 0, s.z)
    dynamicObstacles.set('abbot', { x: s.x, z: s.z, r: 0.35 })
    // talking: standing, palms joined before the chest, turned to the visitor (the manifest's `talk` clip)
    anim.current = talking
      ? { state: 'talk' }
      : bowing !== null
        ? { state: 'bow', duration: bowing }
        : walking
          ? { state: 'walk', speed: ABBOT_SPEED }
          : { state: 'idle' }
    animateWalk(rig, s.phase, walking ? 1 : 0)
    if (rig.body) rig.body.rotation.x = bowAmount * 0.35
    // palms joined at the chest when pausing; gentle swing when walking
    const swing = walking ? Math.sin(s.phase) * 0.22 : 0
    if (rig.armL) rig.armL.rotation.set(joined ? -1.25 : swing, 0, joined ? 0.65 : 0.05)
    if (rig.armR) rig.armR.rotation.set(joined ? -1.25 : -swing, 0, joined ? -0.65 : -0.05)
  })

  // procedural figure: used without a skinned abbot, while it loads, and if it fails to load
  const figure = <Monk kind="abbot" rig={rig} />

  return (
    <group ref={root} onClick={talk} {...hover}>
      {spec ? (
        <CharacterBoundary fallback={figure}>
          <Suspense fallback={figure}>
            <AnimatedCharacter spec={spec} getState={getState} fallback={figure} />
          </Suspense>
        </CharacterBoundary>
      ) : (
        figure
      )}
      <SpeechBubble text={text} position={[0, 2.15, 0]} onClose={close} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Novice sitting under the banyan, reading a sutra book               */
/* ------------------------------------------------------------------ */

/** The open sutra book; `page` turns now and then. */
function Book({ page }: { page: React.Ref<THREE.Group> }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} rotation={[0, 0, s * 0.2]}>
          <mesh position={[s * 0.1, 0, 0]}>
            <boxGeometry args={[0.2, 0.012, 0.26]} />
            <meshStandardMaterial color="#f3ead2" roughness={0.9} />
          </mesh>
          <mesh position={[s * 0.1, -0.01, 0]}>
            <boxGeometry args={[0.21, 0.008, 0.27]} />
            <meshStandardMaterial color="#7a2a1c" />
          </mesh>
        </group>
      ))}
      <group ref={page}>
        <mesh position={[0.1, 0.012, 0]}>
          <boxGeometry args={[0.2, 0.004, 0.25]} />
          <meshStandardMaterial color="#fbf4e2" side={THREE.DoubleSide} />
        </mesh>
      </group>
    </>
  )
}

/** the book's page faces up and back towards the reader's face (in the reader's frame, facing +z) */
const BOOK_NORMAL = new THREE.Vector3(0, 0.76, -0.65).normalize()

function Reader() {
  const rig = useMemo(newRig, [])
  const page = useRef<THREE.Group>(null)
  const skPage = useRef<THREE.Group>(null)
  const nextFlip = useRef(6)
  const { text, talk, isTalking, close, hover } = useTalk('reader', [
    'Con đang học kinh, thí chủ ạ.',
    '“Sắc tức thị không, không tức thị sắc”… câu này khó hiểu quá!',
    'Dưới gốc đa mát lắm, thí chủ ngồi nghỉ chút nhé.',
    'Sư phụ dặn: đọc chậm mà hiểu, hơn đọc nhanh mà quên.',
  ])
  // skinned novice: sits cross-legged with the book between his hands (see onPose)
  const spec = useNoviceSpec()
  const anim = useRef<CharacterState>({ state: 'read' })
  const getState = useMemo(() => () => anim.current, [])
  const skBook = useRef<THREE.Group>(null)
  const posedAt = useRef(-Infinity)
  const nod = useRef(0.3)
  const onPose = useMemo(
    () => (model: THREE.Object3D) => {
      const b = skBook.current
      const parent = b?.parent
      if (!b || !parent || !gripPoint(model, 'Left', _gu) || !gripPoint(model, 'Right', _gl)) return
      // in the reader's frame: across from the right hand to the left, tilted towards his face
      parent.worldToLocal(_gu)
      parent.worldToLocal(_gl)
      _x.copy(_gu).sub(_gl).normalize()
      _y.copy(BOOK_NORMAL).addScaledVector(_x, -BOOK_NORMAL.dot(_x)).normalize()
      _z.crossVectors(_x, _y)
      _m.makeBasis(_x, _y, _z).setPosition(_gu.add(_gl).multiplyScalar(0.5).addScaledVector(_y, 0.012))
      _m.decompose(b.position, b.quaternion, b.scale)
      b.scale.setScalar(0.72)
      posedAt.current = performance.now()
    },
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const talking = isTalking()
    const skinned = performance.now() - posedAt.current < POSED_RECENTLY
    if (skBook.current) skBook.current.visible = skinned
    // reads with a slight nod, now and then looks up at the courtyard
    const lookUp = talking || Math.sin(t * 0.13) > 0.85
    nod.current = THREE.MathUtils.lerp(nod.current, lookUp ? -0.12 : 0.3 + Math.sin(t * 1.3) * 0.04, 0.05)
    anim.current = { state: 'read', nod: nod.current }
    if (rig.head) {
      rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, lookUp ? -0.05 : 0.38 + Math.sin(t * 1.3) * 0.04, 0.05)
      rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, lookUp ? 0.35 : 0, 0.04)
    }
    if (rig.body) rig.body.rotation.x = Math.sin(t * 0.9) * 0.015
    if (rig.armL) rig.armL.rotation.set(-1.05, 0, 0.45)
    if (rig.armR) rig.armR.rotation.set(-1.05, 0, -0.45)
    // turn a page every few seconds
    if (t > nextFlip.current + 0.8) nextFlip.current = t + 6 + Math.random() * 6
    const k = THREE.MathUtils.clamp((t - nextFlip.current) / 0.8, 0, 1)
    for (const p of [page.current, skPage.current]) {
      if (!p) continue
      p.rotation.z = -0.2 - k * (Math.PI - 0.4)
      p.visible = k > 0 && k < 1
    }
  })
  const figure = (
    <group scale={NOVICE_SCALE}>
      <Monk kind="novice" sitting rig={rig}>
        {/* open book on the lap */}
        <group position={[0, 0.5, 0.36]} rotation={[-0.7, 0, 0]}>
          <Book page={page} />
        </group>
      </Monk>
    </group>
  )
  return (
    <group position={READER_POS} rotation={[0, Math.PI / 2 - 0.25, 0]} onClick={talk} {...hover}>
      <NoviceBody spec={spec} getState={getState} onPose={onPose} figure={figure} />
      <group ref={skBook} visible={false}>
        <Book page={skPage} />
      </group>
      {/* straw mat */}
      <mesh position={[0, 0.012, 0.03]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.75, 0.62]} />
        <meshStandardMaterial color="#b8a06a" roughness={1} />
      </mesh>
      <SpeechBubble text={text} position={[0, 1.15, 0]} onClose={close} />
    </group>
  )
}

export function Npcs() {
  useEffect(() => {
    // dev-only hook so automated tests can follow the walking monks
    if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __npcs: npcPositions })
  }, [])
  return (
    <>
      <Leaves />
      <Sweeper />
      <Abbot />
      <Reader />
    </>
  )
}
