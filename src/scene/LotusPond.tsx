import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { world } from '../lib/world'
import { Smoke } from './Smoke'
import { WaterMaterial } from './WaterMaterial'
import { rockGeometry } from './Vegetation'
import { StaticMerge } from './StaticMerge'

import { POND, FALLS } from '../lib/layout'
export { POND, FALLS }
export const WATER_Y = -0.15

function Water() {
  return (
    <mesh position={[POND.x, WATER_Y, POND.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[POND.rx, POND.rz, 1]}>
      <circleGeometry args={[1, 64]} />
      <WaterMaterial repeat={2.5} deep="#24382e" />
    </mesh>
  )
}

function PondBasin() {
  return (
    <group position={[POND.x, 0, POND.z]}>
      {/* pond bed */}
      <mesh position={[0, -0.9, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[POND.rx, POND.rz, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshStandardMaterial color="#2a3524" roughness={1} />
      </mesh>
      <mesh position={[0, -0.45, 0]} scale={[POND.rx, 1, POND.rz]}>
        <cylinderGeometry args={[1, 1, 0.9, 64, 1, true]} />
        <meshStandardMaterial color="#5a5345" roughness={1} side={THREE.BackSide} />
      </mesh>
    </group>
  )
}

function RimStones() {
  const rimGeom = useMemo(() => rockGeometry(11), [])
  const ref = useRef<THREE.InstancedMesh>(null)
  const n = 70
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      o.position.set(POND.x + Math.cos(a) * (POND.rx + 0.15), 0.05, POND.z + Math.sin(a) * (POND.rz + 0.15))
      o.rotation.set(Math.random(), Math.random() * 3, Math.random())
      const s = 0.2 + Math.random() * 0.14
      o.scale.set(s * 1.4, s * 0.7, s)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <instancedMesh ref={ref} args={[rimGeom, undefined, n]} material={M.rock} castShadow receiveShadow />
  )
}

function insidePond(x: number, z: number, margin = 0.6) {
  const dx = (x - POND.x) / (POND.rx - margin)
  const dz = (z - POND.z) / (POND.rz - margin)
  return dx * dx + dz * dz < 1
}

function randomInPond(margin = 0.6): [number, number] {
  for (;;) {
    const x = POND.x + (Math.random() * 2 - 1) * POND.rx
    const z = POND.z + (Math.random() * 2 - 1) * POND.rz
    if (insidePond(x, z, margin)) return [x, z]
  }
}

function LilyPads() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const n = 34
  const geom = useMemo(() => {
    const g = new THREE.CircleGeometry(1, 20, 0.25, Math.PI * 2 - 0.5)
    g.rotateX(-Math.PI / 2)
    return g
  }, [])
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    for (let i = 0; i < n; i++) {
      const [x, z] = randomInPond()
      o.position.set(x, WATER_Y + 0.02 + Math.random() * 0.01, z)
      o.rotation.set(0, Math.random() * Math.PI * 2, 0)
      const s = 0.28 + Math.random() * 0.32
      o.scale.set(s, 1, s)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }, [])
  return (
    <instancedMesh ref={ref} args={[geom, undefined, n]} receiveShadow>
      <meshStandardMaterial color="#3e7a2c" roughness={0.6} side={THREE.DoubleSide} />
    </instancedMesh>
  )
}

export const petalGeom = (() => {
  const g = new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  g.scale(0.07, 0.2, 0.025)
  g.translate(0, 0, 0)
  return g
})()
const petalMat = new THREE.MeshStandardMaterial({ color: '#f39ab8', emissive: '#f06292', emissiveIntensity: 0.08, roughness: 0.5, side: THREE.DoubleSide })
const petalMatWhite = new THREE.MeshStandardMaterial({ color: '#fbeef2', emissive: '#ffffff', emissiveIntensity: 0.05, roughness: 0.5, side: THREE.DoubleSide })
const podMat = new THREE.MeshStandardMaterial({ color: '#e3c94a', roughness: 0.6 })
const stemMat = new THREE.MeshStandardMaterial({ color: '#4f7f33', roughness: 0.8 })

const PETAL_RINGS = [
  { n: 8, open: 1.25, closed: 0.18, y: 0 },
  { n: 8, open: 0.85, closed: 0.1, y: 0.01 },
  { n: 6, open: 0.45, closed: 0.05, y: 0.02 },
]

interface LotusSpec {
  position: [number, number]
  height: number
  white: boolean
  bud: boolean
}

/**
 * All lotus flowers. Petals are two instanced meshes (pink and white) re-posed every frame:
 * they open with the time of day, in full bloom in the morning and closed by evening.
 * Stems and seed pods are static.
 */
function LotusFlowers({ lotuses }: { lotuses: LotusSpec[] }) {
  const pink = useRef<THREE.InstancedMesh>(null)
  const white = useRef<THREE.InstancedMesh>(null)
  const seeds = useMemo(() => lotuses.map(() => Math.random()), [lotuses])
  const perFlower = PETAL_RINGS.reduce((n, r) => n + r.n, 0)
  const counts = useMemo(() => ({ pink: lotuses.filter((l) => !l.white).length * perFlower, white: lotuses.filter((l) => l.white).length * perFlower }), [lotuses, perFlower])
  const tmp = useMemo(() => ({ head: new THREE.Matrix4(), ring: new THREE.Matrix4(), petal: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), offset: new THREE.Matrix4().makeTranslation(0, 0, 0.02) }), [])

  useFrame(({ clock }) => {
    const h = world.hour
    // opens 5-8h, fully open until 14h, closes by 18h
    const day = h < 5 ? 0 : h < 8 ? (h - 5) / 3 : h < 14 ? 1 : h < 18 ? 1 - (h - 14) / 4 : 0
    let ip = 0
    let iw = 0
    lotuses.forEach((l, li) => {
      const seed = seeds[li]
      const openness = l.bud ? day * 0.15 : 0.15 + day * 0.85
      const breathe = Math.sin(clock.elapsedTime * 0.6 + seed * 10) * 0.02
      tmp.head.compose(tmp.v.set(l.position[0], WATER_Y + l.height, l.position[1]), tmp.q.setFromEuler(tmp.e.set(0, seed * 6, 0)), tmp.one)
      PETAL_RINGS.forEach((L, ri) => {
        const tilt = L.closed + (L.open - L.closed) * openness + breathe
        for (let i = 0; i < L.n; i++) {
          tmp.ring.compose(tmp.v.set(0, L.y, 0), tmp.q.setFromEuler(tmp.e.set(0, (i / L.n) * Math.PI * 2 + ri * 0.4, 0)), tmp.one)
          // the petal pivots at its base: rotate first, then offset
          tmp.petal.makeRotationX(tilt).multiply(tmp.offset)
          const m = tmp.ring.premultiply(tmp.head).multiply(tmp.petal)
          if (l.white) white.current?.setMatrixAt(iw++, m)
          else pink.current?.setMatrixAt(ip++, m)
        }
      })
    })
    if (pink.current) pink.current.instanceMatrix.needsUpdate = true
    if (white.current) white.current.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={pink} args={[petalGeom, petalMat, counts.pink]} castShadow frustumCulled={false} />
      <instancedMesh ref={white} args={[petalGeom, petalMatWhite, counts.white]} castShadow frustumCulled={false} />
      <StaticMerge>
        {lotuses.map((l, i) => (
          <group key={i} position={[l.position[0], WATER_Y, l.position[1]]}>
            <mesh position={[0, l.height / 2, 0]} material={stemMat}>
              <cylinderGeometry args={[0.012, 0.016, l.height, 5]} />
            </mesh>
            {!l.bud && (
              <mesh position={[0, l.height + 0.05, 0]} material={podMat}>
                <cylinderGeometry args={[0.05, 0.035, 0.06, 12]} />
              </mesh>
            )}
          </group>
        ))}
      </StaticMerge>
    </>
  )
}

/** Koi swimming in loops under the water. */
function Koi() {
  const fish = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        r: 0.45 + Math.random() * 0.4,
        speed: (0.12 + Math.random() * 0.12) * (i % 2 ? 1 : -1),
        phase: Math.random() * Math.PI * 2,
        depth: -0.32 - Math.random() * 0.2,
        color: ['#ff7a1a', '#ffffff', '#ff5722', '#ffb74d', '#e64a19', '#fff3e0', '#ff8a65'][i],
      })),
    [],
  )
  const refs = useRef<THREE.Group[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    fish.forEach((f, i) => {
      const g = refs.current[i]
      if (!g) return
      const a = f.phase + t * f.speed
      const wob = Math.sin(t * 0.3 + i) * 0.1
      const x = POND.x + Math.cos(a) * POND.rx * (f.r + wob)
      const z = POND.z + Math.sin(a) * POND.rz * (f.r + wob)
      g.position.set(x, f.depth, z)
      g.rotation.y = -a + (f.speed > 0 ? Math.PI : 0)
      const tail = g.children[1]
      if (tail) tail.rotation.y = Math.sin(t * 8 + i) * 0.4
    })
  })
  return (
    <>
      {fish.map((f, i) => (
        <group key={i} ref={(g) => { if (g) refs.current[i] = g }}>
          <mesh scale={[0.06, 0.05, 0.2]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color={f.color} roughness={0.4} />
          </mesh>
          <group position={[0, 0, -0.18]}>
            <mesh position={[0, 0, -0.06]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.3]}>
              <coneGeometry args={[0.06, 0.12, 6]} />
              <meshStandardMaterial color={f.color} roughness={0.4} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  )
}

/** Waterfall position on the pond's back edge. */
const FALL_TOP = 1.55

const fallVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const fallFrag = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    // streaks scrolling downwards
    vec2 p = vec2(vUv.x * 9.0, vUv.y * 2.5 + uTime * 2.2);
    float n = noise(p) * 0.6 + noise(p * 2.3 + 7.0) * 0.4;
    float streak = smoothstep(0.35, 0.85, n);
    float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
    float a = (0.35 + streak * 0.55) * edge;
    vec3 col = mix(vec3(0.62, 0.78, 0.85), vec3(0.97, 1.0, 1.0), streak);
    col *= mix(1.0, 0.35, uNight);
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`

/** Small rockery with a waterfall pouring into the pond. */
function Waterfall() {
  const fallRock = useMemo(() => rockGeometry(21), [])
  const mat = useRef<THREE.ShaderMaterial>(null)
  const foam = useRef<THREE.Mesh>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uNight: { value: 0 } }), [])
  const rocks = useMemo(
    () =>
      [
        [-0.8, 0.5, -0.5, 0.75], [0.8, 0.45, -0.45, 0.7], [0, 0.6, -0.95, 0.9], [-0.45, 1.25, -0.75, 0.55],
        [0.5, 1.2, -0.7, 0.5], [0, 1.7, -0.95, 0.5], [-1.4, 0.3, -0.2, 0.5], [1.35, 0.3, -0.15, 0.45],
      ] as [number, number, number, number][],
    [],
  )
  useFrame((_, dt) => {
    uniforms.uTime.value += dt
    uniforms.uNight.value = world.night
    if (foam.current) {
      const s = 1 + Math.sin(uniforms.uTime.value * 3) * 0.04
      foam.current.scale.set(s, s, 1)
    }
  })
  return (
    <group position={FALLS}>
      {rocks.map(([x, y, z, s], i) => (
        <mesh key={i} geometry={fallRock} position={[x, y, z]} rotation={[i, i * 1.7, i * 0.5]} scale={[s * 1.2, s, s]} material={M.rock} castShadow receiveShadow />
      ))}
      {/* lip stone the water spills over */}
      <mesh position={[0, FALL_TOP, -0.35]} material={M.stonePlain} castShadow>
        <boxGeometry args={[0.8, 0.12, 0.6]} />
      </mesh>
      {/* falling sheet of water */}
      <mesh position={[0, (FALL_TOP + WATER_Y) / 2, -0.06]} rotation={[0.08, 0, 0]}>
        <planeGeometry args={[0.55, FALL_TOP - WATER_Y, 1, 8]} />
        <shaderMaterial ref={mat} vertexShader={fallVert} fragmentShader={fallFrag} uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* foam ring where it lands */}
      <mesh ref={foam} position={[0, WATER_Y + 0.02, 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.15, 0.55, 32]} />
        <meshBasicMaterial color="#e8f4f6" transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <group position={[0, WATER_Y + 0.05, 0.1]}>
        <Smoke count={26} height={0.55} opacity={0.22} color="#f4fbff" />
      </group>
    </group>
  )
}

export function LotusPond() {
  const lotuses = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        position: randomInPond(0.9),
        height: 0.25 + Math.random() * 0.45,
        white: i % 5 === 0,
        bud: i % 4 === 3,
      })),
    [],
  )
  return (
    <group>
      <PondBasin />
      <Water />
      <RimStones />
      <LilyPads />
      <Koi />
      <Waterfall />
      <LotusFlowers lotuses={lotuses} />
      {/* small arched stone bridge across the pond */}
      <StaticMerge>
      <group position={[POND.x - 1.2, 0, POND.z]} rotation={[0, 0.2, 0]}>
        {Array.from({ length: 9 }, (_, i) => {
          const t = i / 8 - 0.5
          return (
            <mesh key={i} position={[0, 0.05 + 0.6 * (1 - 4 * t * t), t * 10]} rotation={[Math.atan(0.48 * t), 0, 0]} material={M.stone} castShadow receiveShadow>
              <boxGeometry args={[1.0, 0.12, 1.2]} />
            </mesh>
          )
        })}
      </group>
      </StaticMerge>
    </group>
  )
}
