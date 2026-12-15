import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { WaterMaterial } from './WaterMaterial'
import { petalGeom } from './LotusPond'
import { SpeechBubble } from './SpeechBubble'
import { onGroundClick } from './groundClick'
import { lanternGlowMaterial } from './LampLights'
import { StaticMerge } from './StaticMerge'
import { DOCK, RIVER, RIVER_FLOW, lanternPosition, riverZ } from '../lib/river'
import { world } from '../lib/world'
import { setWaterProximity } from '../lib/audio'
import { FALLS } from './LotusPond'
import { LANTERN_LIFE_MS, lanternSeed, useStore, type LanternColor } from '../store'
import { useShared } from '../net/shared'

const STEP = 2
/** UV scale of the river strips: one texture unit spans 4 m. */
const UV_PER_M = 1 / 4

/** Strip along the river between two z offsets from the centre line, at height y. */
function stripGeometry(y: number, zFrom: (x: number) => number, zTo: (x: number) => number, yTo = y) {
  const pos: number[] = []
  const idx: number[] = []
  let i = 0
  for (let x = RIVER.xMin; x <= RIVER.xMax; x += STEP, i++) {
    pos.push(x, y, zFrom(x), x, yTo, zTo(x))
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const uv: number[] = []
  for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] * UV_PER_M, pos[k + 2] * UV_PER_M)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Outline of the river used to cut a hole in the ground (in Shape XY space: y = -z). */
export function riverHolePath() {
  const path = new THREE.Path()
  const half = RIVER.width / 2
  path.moveTo(RIVER.xMin, -(riverZ(RIVER.xMin) - half))
  for (let x = RIVER.xMin; x <= RIVER.xMax; x += STEP) path.lineTo(x, -(riverZ(x) - half))
  for (let x = RIVER.xMax; x >= RIVER.xMin; x -= STEP) path.lineTo(x, -(riverZ(x) + half))
  path.closePath()
  return path
}

function Reeds() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const items = useMemo(() => {
    const out: [number, number, number][] = []
    for (let x = -70; x <= 70; x += 0.9) {
      if (Math.abs(x - DOCK.x) < 3.5) continue
      for (const side of [-1, 1]) {
        if (Math.random() < 0.45) continue
        const z = riverZ(x) + side * (RIVER.width / 2 - 0.3 + Math.random() * 0.8)
        out.push([x + Math.random() * 0.6, z, 0.6 + Math.random() * 0.9])
      }
    }
    return out
  }, [])
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    items.forEach(([x, z, h], i) => {
      o.position.set(x, RIVER.waterY + h / 2, z)
      o.rotation.set((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3)
      o.scale.set(1, h, 1)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    })
    ref.current!.instanceMatrix.needsUpdate = true
  }, [items])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow>
      <coneGeometry args={[0.05, 1, 4]} />
      <meshStandardMaterial color="#6f8f3a" roughness={0.9} flatShading />
    </instancedMesh>
  )
}

/** Wooden landing stage reaching into the river. */
function Dock() {
  const len = 5
  const z0 = DOCK.z - 3
  return (
    <group position={[DOCK.x, 0, 0]}>
      <mesh position={[0, 0.2, z0 + len / 2]} material={M.wood} castShadow receiveShadow onClick={onGroundClick}>
        <boxGeometry args={[2.6, 0.12, len]} />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} position={[0, 0.27, z0 + 0.25 + i * 0.5]} material={M.darkWood}>
          <boxGeometry args={[2.6, 0.02, 0.04]} />
        </mesh>
      ))}
      {[-1.2, 1.2].map((x) =>
        [z0 + 1.5, z0 + 3, z0 + len - 0.1].map((z) => (
          <mesh key={`${x}${z}`} position={[x, (0.7 + RIVER.bedY) / 2, z]} material={M.darkWood} castShadow>
            <cylinderGeometry args={[0.08, 0.08, 0.7 - RIVER.bedY, 8]} />
          </mesh>
        )),
      )}
      {/* small stone lantern post at the landing */}
      <group position={[-1.6, 0, z0 + 0.6]}>
        <mesh position={[0, 0.5, 0]} material={M.stonePlain} castShadow>
          <boxGeometry args={[0.25, 1, 0.25]} />
        </mesh>
        <mesh position={[0, 1.02, 0]} material={M.stonePlain}>
          <boxGeometry args={[0.42, 0.05, 0.42]} />
        </mesh>
        {[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => (
          <mesh key={`${sx}${sz}`} position={[sx * 0.17, 1.13, sz * 0.17]} material={M.stonePlain}>
            <boxGeometry args={[0.06, 0.18, 0.06]} />
          </mesh>
        ))}
        {/* its light over the landing comes from the lamp light pool (LampLights.tsx) */}
        <mesh position={[0, 1.12, 0]} material={lanternGlowMaterial}>
          <boxGeometry args={[0.2, 0.14, 0.2]} />
        </mesh>
        <mesh position={[0, 1.235, 0]} material={M.stonePlain}>
          <boxGeometry args={[0.44, 0.05, 0.44]} />
        </mesh>
        <mesh position={[0, 1.32, 0]} material={M.tileSolid}>
          <coneGeometry args={[0.42, 0.25, 4]} />
        </mesh>
      </group>
    </group>
  )
}

const LANTERN_COLORS: Record<LanternColor, string> = {
  pink: '#f48fb1',
  yellow: '#ffd54f',
  red: '#e53935',
  white: '#fff3e0',
}

const glowTex = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,200,120,1)')
  grd.addColorStop(0.4, 'rgba(255,150,60,0.35)')
  grd.addColorStop(1, 'rgba(255,120,40,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
})()

/**
 * A lotus-shaped paper lantern with a candle, floating downstream. Its path depends only on the release
 * time `at` (local clock, ms) and `seed`, so another visitor's lantern drifts at the same place here.
 * `text` is shown in a bubble when it is clicked (the visitor's own wish, or whose lantern it is).
 */
function FlowerLanternMesh({ at, color: colorKey, seed, text }: { at: number; color: LanternColor; seed: number; text: string }) {
  const group = useRef<THREE.Group>(null)
  const [bubble, setBubble] = useState(false)
  const mats = useMemo(() => {
    const color = LANTERN_COLORS[colorKey]
    return {
      petal: new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.15, roughness: 0.6, side: THREE.DoubleSide, transparent: true }),
      glow: new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.4, 0.8), toneMapped: false, transparent: true }),
    }
  }, [colorKey])
  // materials made here are not disposed by R3F (the shared glow texture stays)
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  const pos = useMemo(() => ({ x: 0, z: 0 }), [])

  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const age = (Date.now() - at) / 1000
    lanternPosition(age, seed, pos)
    const t = clock.elapsedTime
    g.position.set(pos.x, RIVER.waterY + 0.02 + Math.sin(t * 1.3 + seed * 20) * 0.015, pos.z)
    g.rotation.set(Math.sin(t * 0.9 + seed * 7) * 0.05, age * 0.05 + seed * 6, Math.cos(t * 1.1 + seed * 3) * 0.05)
    // pop in on release, fade out at the end of its journey
    const life = LANTERN_LIFE_MS / 1000
    const fade = Math.min(1, age / 1.2) * Math.min(1, (life - age) / 20)
    g.scale.setScalar(0.4 + 0.6 * Math.min(1, age / 1.2))
    mats.petal.opacity = fade
    mats.petal.emissiveIntensity = 0.15 + world.night * 2.2
    mats.flame.opacity = fade
    mats.glow.opacity = fade * (0.25 + world.night * 0.75) * (0.9 + Math.sin(t * 9 + seed * 50) * 0.1)
  })

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation()
        if (text) setBubble((b) => !b)
      }}
    >
      {/* leaf base */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[0.3, 16]} />
        <meshStandardMaterial color="#3e7a2c" side={THREE.DoubleSide} />
      </mesh>
      {[
        { n: 8, tilt: 1.05, y: 0.02, s: 1.7, off: 0 },
        { n: 8, tilt: 0.6, y: 0.03, s: 1.45, off: Math.PI / 8 },
        { n: 6, tilt: 0.25, y: 0.04, s: 1.1, off: 0 },
      ].map((r, ri) => (
        <group key={ri} position={[0, r.y, 0]}>
          {Array.from({ length: r.n }, (_, i) => (
            <group key={i} rotation={[0, (i / r.n) * Math.PI * 2 + r.off, 0]}>
              <mesh geometry={petalGeom} material={mats.petal} rotation={[r.tilt, 0, 0]} position={[0, 0, 0.03]} scale={r.s} />
            </group>
          ))}
        </group>
      ))}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.14, 8]} />
        <meshStandardMaterial color="#fff6e0" />
      </mesh>
      <mesh position={[0, 0.22, 0]} material={mats.flame}>
        <coneGeometry args={[0.022, 0.07, 8]} />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.glow}>
        <planeGeometry args={[2.6, 2.6]} />
      </mesh>
      <SpeechBubble text={bubble ? text : null} position={[0, 0.7, 0]} onClose={() => setBubble(false)} />
    </group>
  )
}

/** The visitor's own lanterns and, online, the other visitors' (identical, without their wish). */
function FlowerLanterns() {
  const lanterns = useStore((s) => s.lanterns)
  const remote = useShared((s) => s.lanterns)
  const [, force] = useState(0)
  // re-render occasionally so finished lanterns are unmounted
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 10000)
    return () => clearInterval(id)
  }, [])
  const now = Date.now()
  return (
    <>
      {lanterns
        .filter((l) => now - l.at < LANTERN_LIFE_MS)
        .map((l) => (
          <FlowerLanternMesh key={l.id} at={l.at} color={l.color} seed={lanternSeed(l)} text={l.wish} />
        ))}
      {remote
        .filter((l) => now - l.at < LANTERN_LIFE_MS)
        .map((l) => (
          <FlowerLanternMesh key={`r${l.e}`} at={l.at} color={l.color} seed={l.seed} text={l.name ? `Hoa đăng của ${l.name}` : ''} />
        ))}
    </>
  )
}

export function River() {
  const geoms = useMemo(() => {
    const half = RIVER.width / 2
    const near = (x: number) => riverZ(x) - half
    const far = (x: number) => riverZ(x) + half
    return {
      water: stripGeometry(RIVER.waterY, near, far),
      bed: stripGeometry(RIVER.bedY, near, far),
      nearBank: stripGeometry(RIVER.bedY, near, near, 0.01),
      farBank: stripGeometry(RIVER.bedY, far, far, 0.01),
    }
  }, [])
  return (
    <group>
      <mesh geometry={geoms.bed}>
        <meshStandardMaterial color="#2c3326" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      {[geoms.nearBank, geoms.farBank].map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#5b4a36" roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={geoms.water}>
        {/* ripples drift downstream (+x) at the same speed as the flower lanterns */}
        <WaterMaterial flow={[RIVER_FLOW, 0]} uvPerMeter={UV_PER_M} opacity={0.92} deep="#2a3f36" repeat={1} />
      </mesh>
      <Reeds />
      <StaticMerge>
        <Dock />
      </StaticMerge>
      <FlowerLanterns />
    </group>
  )
}


/** Sets the flowing-water sound level from the camera's distance to the waterfall and the river. */
export function WaterSound() {
  const acc = useRef(0)
  useFrame(({ camera }, dt) => {
    acc.current += dt
    if (acc.current < 0.25) return
    acc.current = 0
    const near = (d: number, range: number) => Math.pow(THREE.MathUtils.clamp(1 - (d - 3) / range, 0, 1), 1.6)
    const p = camera.position
    const falls = near(p.distanceTo(FALLS), 24)
    const river = near(Math.max(0, Math.abs(p.z - riverZ(p.x)) - RIVER.width / 2), 22)
    setWaterProximity(Math.max(falls, river * 0.9))
  })
  return null
}
