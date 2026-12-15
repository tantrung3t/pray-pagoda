// Furnishings of the main hall: the red runner and meditation cushions, the wooden fish and the bowl
// bell beside the bowing spot (their strikers tap in time with the sounds), the hanging lanterns and
// silk banners, the side altars and a light incense haze. Static pieces use the
// hall's shared materials so StaticMerge batches them; moving pieces are marked `dynamic`.
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { M } from '../materials'
import { QuanAmModel } from '../buddha/BuddhaModel'
import { lampLevel } from '../LampLights'
import { onSound, type SoundAt } from '../../lib/audio'
import { player } from '../../lib/player'
import {
  BELL_STAND,
  BOW_CUSHION_PLACE,
  BOW_SPOT,
  CUSHION_PROFILE,
  HALL_CEILING,
  HALL_LANTERNS,
  MO_STAND,
  SIDE_ALTARS,
  SIDE_ALTAR_SIZE,
  local,
} from '../../lib/hallLayout'
import { HALL } from '../../lib/layout'
import { atlasColor, BANNER, CARPET, paint, toRegion } from './hallAtlas'
import { hallArt, hallBronze, hallGold, lanternPaper } from './hallMaterials'
import type { FlameSpot } from './HallFlames'
import { lathe } from './lathe'
import { Candlestick, candleFlameY, IncenseBowl, INCENSE_TIPS, LotusVase, WaterCup } from './Offerings'

const H = HALL_CEILING
/** where the bowing visitor stands, hall-local */
const BOW = local(BOW_SPOT.x, BOW_SPOT.z)
const BOW_CUSHION = local(BOW_CUSHION_PLACE.x, BOW_CUSHION_PLACE.z)

// ---------------------------------------------------------------------------------------------
// carpet and cushions

const cushionGeom = paint(lathe(CUSHION_PROFILE, 18), 'cushion')

function CarpetAndCushions() {
  const front = 3.78
  const back = BOW[1] - 0.6
  const n = 4
  const seg = (front - back) / n
  const carpet = useMemo(() => toRegion(new THREE.PlaneGeometry(1.6, seg).rotateX(-Math.PI / 2), CARPET), [seg])
  const blocks: [number, number][] = []
  for (const s of [-1, 1]) for (const x of [3.8, 4.7, 5.6]) for (const z of [-10.8, -11.9, -13.0]) blocks.push(local(s * x, z))
  return (
    <group>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} geometry={carpet} position={[0, 0.016, front - seg * (i + 0.5)]} material={hallArt} receiveShadow />
      ))}
      {/* the visitor kneels on this one */}
      <mesh
        geometry={cushionGeom}
        position={[BOW_CUSHION[0], BOW_CUSHION_PLACE.y, BOW_CUSHION[1]]}
        scale={[BOW_CUSHION_PLACE.scaleXZ, BOW_CUSHION_PLACE.scaleY, BOW_CUSHION_PLACE.scaleXZ]}
        material={hallArt}
        receiveShadow
      />
      {blocks.map(([x, z]) => (
        <mesh key={`${x},${z}`} geometry={cushionGeom} position={[x, 0, z]} material={hallArt} receiveShadow />
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------------------------
// wooden fish (mo) and bowl bell (chuong gia tri)

const standGeom = lathe([[0.001, 0], [0.26, 0], [0.27, 0.04], [0.24, 0.06], [0.22, 0.3], [0.25, 0.34], [0.26, 0.38], [0.001, 0.38]], 20)
const STAND_TOP = 0.38
const bellGeom = lathe([[0.001, 0], [0.07, 0], [0.12, 0.02], [0.155, 0.07], [0.16, 0.13], [0.155, 0.135], [0.148, 0.08], [0.12, 0.035], [0.001, 0.03]], 28)
const padGeom = paint(new THREE.SphereGeometry(1, 14, 8), 'cushionRed')
const malletGeom = (() => {
  // handle along +x from the pivot, a padded head at the end
  const handle = new THREE.CylinderGeometry(0.012, 0.014, 0.3, 6).rotateZ(Math.PI / 2).translate(0.15, 0, 0)
  const head = new THREE.SphereGeometry(0.04, 10, 8).scale(1, 1, 1.3).translate(0.31, 0, 0)
  return mergeGeometries([handle.toNonIndexed(), head.toNonIndexed()])!
})()
const stickGeom = new THREE.CylinderGeometry(0.01, 0.013, 0.3, 6).rotateZ(Math.PI / 2).translate(0.15, 0, 0)

/** Is a sound at `at` (or the visitor's own sound, at the visitor) inside the hall? */
function inHall(at?: SoundAt) {
  const x = at ? at.x : player.pos.x
  const z = at ? at.z : player.pos.z
  return Math.abs(x - HALL.x) < 7.2 && z < HALL.z + 3.85 && z > HALL.z - 5.2
}

/**
 * A striker, held over its instrument, that taps whenever that sound plays in the hall: `rest` is the
 * raised angle, `rest + swing` the angle of contact. The sound starts at the impact, so the striker
 * drops to the contact pose at once and springs back up.
 */
function Striker({ sound, geometry, rest, swing, ...props }: { sound: 'mo' | 'bell'; geometry: THREE.BufferGeometry; rest: number; swing: number } & ThreeElements['group']) {
  const ref = useRef<THREE.Group>(null)
  const hit = useRef(-10)
  useEffect(
    () =>
      onSound((name, at, strength) => {
        // the big bell in the tower is struck at full strength from the tower, never in the hall
        if (name === sound && inHall(at) && !(name === 'bell' && strength >= 1)) hit.current = performance.now() / 1000
      }),
    [sound],
  )
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const t = performance.now() / 1000 - hit.current
    const k = t < 0 || t > 0.6 ? 0 : t < 0.03 ? t / 0.03 : Math.exp(-(t - 0.03) * 7) * Math.cos((t - 0.03) * 9)
    g.rotation.z = rest + swing * k
  })
  return (
    <group {...props} userData={{ dynamic: true }}>
      <group ref={ref} rotation={[0, 0, rest]} name={`striker-${sound}`}>
        <mesh geometry={geometry} material={M.darkWood} />
      </group>
    </group>
  )
}

function Instruments() {
  const [mx, mz] = local(MO_STAND.x, MO_STAND.z)
  const [bx, bz] = local(BELL_STAND.x, BELL_STAND.z)
  return (
    <group>
      {/* wooden fish on a red stand, turned towards the bowing spot */}
      <group position={[mx, 0, mz]} rotation={[0, -0.5, 0]}>
        <mesh geometry={standGeom} material={M.lacquer} />
        <mesh position={[0, 0.33, 0]} rotation={[Math.PI / 2, 0, 0]} material={hallGold}>
          <torusGeometry args={[0.245, 0.012, 5, 24]} />
        </mesh>
        <mesh geometry={padGeom} position={[0, STAND_TOP + 0.03, 0]} scale={[0.2, 0.04, 0.2]} material={hallArt} />
        <group position={[0, STAND_TOP + 0.2, 0]}>
          {/* rounded body with the mouth slit facing the visitor */}
          <mesh scale={[0.25, 0.17, 0.22]} material={M.lacquer}>
            <sphereGeometry args={[1, 20, 14]} />
          </mesh>
          <mesh position={[0, -0.02, 0.175]} scale={[0.19, 0.022, 0.06]} material={M.darkWood}>
            <sphereGeometry args={[1, 12, 6]} />
          </mesh>
          <mesh position={[0, -0.02, 0.19]} rotation={[0, 0, 0]} scale={[1.25, 0.32, 1]} material={hallGold}>
            <torusGeometry args={[0.16, 0.008, 5, 24, Math.PI]} />
          </mesh>
          {/* the fish's eyes */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.15, 0.06, 0.12]} scale={0.02} material={hallGold}>
              <sphereGeometry args={[1, 8, 6]} />
            </mesh>
          ))}
        </group>
        <Striker sound="mo" geometry={malletGeom} rest={-0.1} swing={-0.3} position={[0.37, STAND_TOP + 0.5, 0.16]} rotation={[0, Math.PI - 0.41, 0]} />
      </group>
      {/* bowl bell on a red cushion */}
      <group position={[bx, 0, bz]} rotation={[0, 0.5, 0]}>
        <mesh geometry={standGeom} material={M.lacquer} />
        <mesh position={[0, 0.33, 0]} rotation={[Math.PI / 2, 0, 0]} material={hallGold}>
          <torusGeometry args={[0.245, 0.012, 5, 24]} />
        </mesh>
        <mesh geometry={padGeom} position={[0, STAND_TOP + 0.05, 0]} scale={[0.19, 0.06, 0.19]} material={hallArt} />
        <mesh geometry={bellGeom} position={[0, STAND_TOP + 0.08, 0]} material={hallBronze} />
        <Striker sound="bell" geometry={stickGeom} rest={-0.3} swing={-0.26} position={[-0.39, STAND_TOP + 0.4, 0.17]} rotation={[0, 0.41, 0]} />
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------------------------
// hanging lanterns (one shared paper material; static, so they merge)

function Lanterns() {
  const parts = useMemo(() => {
    const body = new THREE.SphereGeometry(0.24, 16, 12).scale(1, 1.18, 1)
    const cap = new THREE.CylinderGeometry(0.1, 0.12, 0.05, 12)
    const tassel = new THREE.ConeGeometry(0.045, 0.24, 8).rotateX(Math.PI)
    const cord = new THREE.CylinderGeometry(0.008, 0.008, 1, 4)
    return { body, cap, tassel, cord }
  }, [])
  const y = 3.1
  useFrame(({ clock }) => {
    lanternPaper.emissiveIntensity = 0.15 + Math.min(lampLevel(), 1.5) * (1.0 + Math.sin(clock.elapsedTime * 2.7) * 0.06)
  })
  return (
    <group>
      {HALL_LANTERNS.map(([wx, wz]) => {
        const [x, z] = local(wx, wz)
        return (
          <group key={`${x},${z}`} position={[x, y, z]}>
            <mesh geometry={parts.cord} position={[0, (H - y) / 2 + 0.15, 0]} scale={[1, H - y - 0.3, 1]} material={M.darkWood} />
            <mesh geometry={parts.body} material={lanternPaper} />
            <mesh geometry={parts.cap} position={[0, 0.29, 0]} material={hallGold} />
            <mesh geometry={parts.cap} position={[0, -0.29, 0]} rotation={[Math.PI, 0, 0]} material={hallGold} />
            <mesh geometry={parts.tassel} position={[0, -0.44, 0]} material={lanternPaper} />
          </group>
        )
      })}
    </group>
  )
}

// ---------------------------------------------------------------------------------------------
// silk banners (phuon) hanging from the lengthwise beams, swaying gently (one mesh, one draw call)

const BANNER_SPOTS: [number, number][] = [
  [-2.7, -11.7],
  [2.7, -11.7],
  [-2.7, -13.2],
  [2.7, -13.2],
]

function Banners() {
  const { geometry, material } = useMemo(() => {
    const top = H - 0.3
    const len = 1.5
    const parts = BANNER_SPOTS.map(([wx, wz], i) => {
      const [x, z] = local(wx, wz)
      const g = toRegion(new THREE.PlaneGeometry(0.34, len, 1, 10), BANNER)
      g.translate(x, top - len / 2, z)
      // per vertex: distance below the top, and a phase per banner
      const p = g.attributes.position
      const sway = new Float32Array(p.count * 2)
      for (let k = 0; k < p.count; k++) {
        sway[k * 2] = top - p.getY(k)
        sway[k * 2 + 1] = i * 1.7
      }
      g.setAttribute('aSway', new THREE.BufferAttribute(sway, 2))
      return g
    })
    const geometry = mergeGeometries(parts)!
    const material = new THREE.MeshStandardMaterial({ map: atlasColor, roughness: 0.6, side: THREE.DoubleSide, alphaTest: 0.5 })
    const uTime = { value: 0 }
    material.userData.uTime = uTime
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aSway;\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float d = aSway.x;
          transformed.z += sin(uTime * 0.9 + aSway.y) * 0.035 * d * d;
          transformed.x += sin(uTime * 0.6 + aSway.y * 1.3) * 0.012 * d;`,
        )
    }
    return { geometry, material }
  }, [])
  useFrame((_, dt) => {
    material.userData.uTime.value += dt
  })
  const rods = BANNER_SPOTS.map(([wx, wz]) => local(wx, wz))
  return (
    <group userData={{ dynamic: true }}>
      <mesh geometry={geometry} material={material} />
      {rods.map(([x, z]) => (
        <mesh key={`${x},${z}`} position={[x, H - 0.3, z]} rotation={[0, 0, Math.PI / 2]} material={hallGold}>
          <cylinderGeometry args={[0.012, 0.012, 0.42, 6]} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------------------------
// side altars: the Quan Am statue model, and a placeholder for Dia Tang

/**
 * Stand-in for a Bodhisattva statue (Dia Tang) of the right size: a plain cylinder on a gilt
 * lotus base. It is a placeholder until a statue model (GLB, like buddha.glb) is supplied; replace
 * this component's body with the model, standing on y = 0 and about 1.2 m tall.
 */
export function BodhisattvaPlaceholder({ name, ...props }: { name: string } & ThreeElements['group']) {
  const geom = useMemo(() => paint(new THREE.CylinderGeometry(0.19, 0.22, 1.2, 20), 'placeholder'), [])
  return (
    <group {...props} name={`placeholder: ${name}`}>
      <mesh geometry={LOTUS_BASE} material={hallGold} />
      <mesh geometry={geom} position={[0, 0.12 + 0.6, 0]} material={hallArt} />
    </group>
  )
}
const LOTUS_BASE = lathe([[0.001, 0], [0.26, 0], [0.27, 0.03], [0.22, 0.05], [0.3, 0.1], [0.28, 0.12], [0.001, 0.12]], 20)

const SIDE_TOP = 0.85
const SIDE_CANDLE = { x: 0.62, z: 0.25, h: 0.2, c: 0.16 }

function SideAltars() {
  const { w, d } = SIDE_ALTAR_SIZE
  return (
    <group>
      {SIDE_ALTARS.map((a) => {
        const [x, z] = local(a.x, a.z)
        return (
          <group key={a.name} position={[x, 0, z]}>
            <mesh position={[0, SIDE_TOP / 2, 0]} material={M.lacquer} receiveShadow>
              <boxGeometry args={[w, SIDE_TOP, d]} />
            </mesh>
            <mesh position={[0, 0.04, 0]} material={M.darkWood}>
              <boxGeometry args={[w + 0.06, 0.08, d + 0.06]} />
            </mesh>
            <mesh position={[0, SIDE_TOP + 0.015, 0]} material={hallGold}>
              <boxGeometry args={[w + 0.06, 0.03, d + 0.06]} />
            </mesh>
            {/* gilt apron frame on the front */}
            {[0.14, SIDE_TOP - 0.1].map((y) => (
              <mesh key={y} position={[0, y, d / 2 + 0.005]} material={hallGold}>
                <boxGeometry args={[w - 0.1, 0.03, 0.012]} />
              </mesh>
            ))}
            {[-1, 0, 1].map((k) => (
              <mesh key={k} position={[k * 0.6, (SIDE_TOP + 0.04) / 2, d / 2 + 0.006]} rotation={[Math.PI / 2, 0, 0]} material={hallGold}>
                <cylinderGeometry args={[0.08, 0.08, 0.012, 16]} />
              </mesh>
            ))}
            {/* raised stand at the back for the statue */}
            <mesh position={[0, SIDE_TOP + 0.13, -0.3]} material={M.lacquer}>
              <boxGeometry args={[0.9, 0.26, 0.5]} />
            </mesh>
            <mesh position={[0, SIDE_TOP + 0.27, -0.3]} material={hallGold}>
              <boxGeometry args={[0.94, 0.02, 0.54]} />
            </mesh>
            {a.name === 'Quan Âm' ? (
              <Suspense fallback={null}>
                <QuanAmModel position={[0, SIDE_TOP + 0.28, -0.3]} />
              </Suspense>
            ) : (
              <BodhisattvaPlaceholder name={a.name} position={[0, SIDE_TOP + 0.28, -0.3]} />
            )}
            {/* offerings: incense bowl, a pair of candlesticks, a lotus vase and a cup of water */}
            <IncenseBowl position={[0, SIDE_TOP + 0.03, 0.3]} scale={0.55} />
            {[-1, 1].map((s) => (
              <Candlestick key={s} position={[s * SIDE_CANDLE.x, SIDE_TOP + 0.03, SIDE_CANDLE.z]} height={SIDE_CANDLE.h} candle={SIDE_CANDLE.c} />
            ))}
            <LotusVase position={[-0.42, SIDE_TOP + 0.03, -0.05]} scale={0.8} />
            <LotusVase position={[0.42, SIDE_TOP + 0.03, -0.05]} scale={0.8} />
            <WaterCup position={[0, SIDE_TOP + 0.03, 0.05]} />
          </group>
        )
      })}
    </group>
  )
}

/** Flames of the side altars' candles and incense, hall-local. */
export const SIDE_ALTAR_FLAMES: FlameSpot[] = SIDE_ALTARS.flatMap((a) => {
  const [x, z] = local(a.x, a.z)
  const y = SIDE_TOP + 0.03
  return [
    ...[-1, 1].map((s): FlameSpot => [x + s * SIDE_CANDLE.x, y + candleFlameY(SIDE_CANDLE.h, SIDE_CANDLE.c), z + SIDE_CANDLE.z, 0.8]),
    ...INCENSE_TIPS.map(([tx, ty, tz]): FlameSpot => [x + tx * 0.55, y + ty * 0.55, z + 0.3 + tz, 0.18]),
  ]
})

// ---------------------------------------------------------------------------------------------
// incense haze: a few large, faint, slowly drifting billboards under the ceiling

const hazeVert = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    vUv = uv;
    vec3 c = aSeed.xyz;
    float ph = aSeed.w;
    c.x += sin(uTime * 0.05 + ph) * 0.8;
    c.z += cos(uTime * 0.04 + ph * 1.7) * 0.6;
    c.y += sin(uTime * 0.07 + ph * 2.3) * 0.15;
    vec4 mv = modelViewMatrix * vec4(c, 1.0);
    float size = 2.6 + fract(ph * 3.7) * 1.6;
    mv.xy += position.xy * size;
    gl_Position = projectionMatrix * mv;
    vAlpha = 0.6 + 0.4 * sin(uTime * 0.1 + ph * 5.0);
    // fade out when the camera is close, so a puff never fills the screen
    vAlpha *= smoothstep(0.8, 2.5, -mv.z);
  }
`
const hazeFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = smoothstep(1.0, 0.0, d);
    gl_FragColor = vec4(uColor, a * a * vAlpha * uOpacity);
  }
`

export function IncenseHaze({ count = 10 }: { count?: number }) {
  const { geometry, material } = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1)
    const g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    g.setAttribute('position', base.attributes.position)
    g.setAttribute('uv', base.attributes.uv)
    const seeds = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const r = (k: number) => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1
      seeds[i * 4] = (Math.abs(r(1)) - 0.5) * 11
      seeds[i * 4 + 1] = 2.6 + Math.abs(r(2)) * 1.2
      seeds[i * 4 + 2] = -4.5 + Math.abs(r(3)) * 7.5
      seeds[i * 4 + 3] = i * 1.37
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4))
    g.instanceCount = count
    const material = new THREE.ShaderMaterial({
      vertexShader: hazeVert,
      fragmentShader: hazeFrag,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#e8dccb') }, uOpacity: { value: 0.07 } },
      transparent: true,
      depthWrite: false,
    })
    return { geometry: g, material }
  }, [count])
  useFrame((_, dt) => {
    material.uniforms.uTime.value += dt
    // dimmer at night, when the hall is lit only by candles
    material.uniforms.uOpacity.value = 0.07 * (1 - Math.min(lampLevel(), 1) * 0.5)
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={2} userData={{ dynamic: true }} />
}

export function HallFurnishings() {
  return (
    <group>
      <CarpetAndCushions />
      <Instruments />
      <Lanterns />
      <Banners />
      <SideAltars />
    </group>
  )
}
