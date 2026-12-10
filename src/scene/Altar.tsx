import { Suspense, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { BuddhaStatue, VARIANTS, type StatueVariant } from './buddha/BuddhaStatue'
import { BuddhaModel } from './buddha/BuddhaModel'
import { lampLevel } from './LampLights'
import { Smoke } from './Smoke'
import { hallGold } from './hall/hallMaterials'
import type { FlameSpot } from './hall/HallFlames'
import { Candlestick, candleFlameY, Censer, FruitTray, IncenseBowl, INCENSE_TIPS, LotusVase, OIL_LAMP_FLAME, OilLamp, WaterCup } from './hall/Offerings'

/** Procedural statue to show instead of the scanned model, when `?statue=` asks for one. */
function statueVariant(): StatueVariant | null {
  const q = new URLSearchParams(location.search).get('statue')
  return q && q in VARIANTS ? (q as StatueVariant) : null
}

/** The altar's place in the hall floor's local coordinates (world z -15.2). */
export const ALTAR_POS: [number, number, number] = [0, 0, -3.2]

// The Tam Bao altar: three lacquered tiers in the old altar's footprint (x -1.75..1.75, z -1.4..1.05
// relative to ALTAR_POS), the statue on the top tier; the offering table (huong an) in front.
const TIERS = [
  // half width, front z, height
  { hw: 1.75, front: 1.05, top: 0.82 },
  { hw: 1.45, front: 0.75, top: 0.99 },
  { hw: 1.15, front: 0.45, top: 1.15 },
]
const BACK = -1.4
const SLAB = 0.03
/** the offering table: centre z, half width, half depth, top */
const TABLE = { z: 1.6, hw: 1.3, hd: 0.4, top: 0.945 }

const OIL_LAMPS = [-1.14, -0.91, -0.68, -0.45, 0.45, 0.68, 0.91, 1.14]
const TABLE_CANDLE = { x: 1.05, h: 0.35, c: 0.22 }
const TALL_CANDLE = { x: 1.6, z: 0.3, h: 0.5, c: 0.22 }

/** Flames on the altar and the offering table, in hall-local coordinates (for HallFlames). */
export const ALTAR_FLAMES: FlameSpot[] = (() => {
  const [ax, , az] = ALTAR_POS
  const mid = TIERS[1].top + SLAB
  const low = TIERS[0].top + SLAB
  const out: FlameSpot[] = []
  for (const x of OIL_LAMPS) out.push([ax + x, mid + OIL_LAMP_FLAME, az + (TIERS[1].front + TIERS[2].front) / 2, 0.7])
  for (const s of [-1, 1]) {
    out.push([ax + s * TABLE_CANDLE.x, TABLE.top + candleFlameY(TABLE_CANDLE.h, TABLE_CANDLE.c), az + TABLE.z, 1])
    out.push([ax + s * TALL_CANDLE.x, low + candleFlameY(TALL_CANDLE.h, TALL_CANDLE.c), az + TALL_CANDLE.z, 1])
  }
  for (const [x, y, z] of INCENSE_TIPS) out.push([ax + x, TABLE.top + y, az + TABLE.z - 0.05 + z, 0.22])
  return out
})()

/** Gilt frame and medallions on the front of a tier or table: rails, stiles and a disc in each panel. */
function Apron({ hw, y0, y1, z, panels }: { hw: number; y0: number; y1: number; z: number; panels: number }) {
  const w = hw * 2
  const stiles = Array.from({ length: panels + 1 }, (_, i) => -hw + (i * w) / panels)
  return (
    <group position={[0, 0, z + 0.006]}>
      {[y0, y1].map((y) => (
        <mesh key={y} position={[0, y, 0]} material={hallGold}>
          <boxGeometry args={[w, 0.035, 0.012]} />
        </mesh>
      ))}
      {stiles.map((x) => (
        <mesh key={x} position={[x, (y0 + y1) / 2, 0]} material={hallGold}>
          <boxGeometry args={[0.035, y1 - y0, 0.012]} />
        </mesh>
      ))}
      {stiles.slice(1).map((x) => (
        <mesh key={`m${x}`} position={[x - w / panels / 2, (y0 + y1) / 2, 0.004]} rotation={[Math.PI / 2, Math.PI / 4, 0]} material={hallGold}>
          <cylinderGeometry args={[Math.min(0.09, (y1 - y0) * 0.28), Math.min(0.09, (y1 - y0) * 0.28), 0.012, 4]} />
        </mesh>
      ))}
    </group>
  )
}

/** Altar inside the main hall, in the hall floor's local coordinates. */
export function Altar() {
  const light = useRef<THREE.PointLight>(null)
  const spotTarget = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    // candle light, stronger once the lamps are lit so the hall glows out through its doors at night
    if (light.current) light.current.intensity = 9 + Math.sin(clock.elapsedTime * 9) * 0.6 + Math.min(lampLevel(), 1.5) * 10
  })
  const top = TIERS[2].top
  const mid = TIERS[1].top + SLAB
  const low = TIERS[0].top + SLAB
  const ledge = (i: number) => (TIERS[i].front + TIERS[i + 1].front) / 2
  return (
    <group position={ALTAR_POS}>
      {/* the three tiers, each with a gilt top and a carved gilt apron on its visible front */}
      {TIERS.map((t, i) => {
        const d = t.front - BACK
        return (
          <group key={i}>
            <mesh position={[0, t.top / 2, BACK + d / 2]} material={M.lacquer} castShadow receiveShadow>
              <boxGeometry args={[t.hw * 2, t.top, d]} />
            </mesh>
            {/* lacquered top with a gilt moulding along its front edge */}
            <mesh position={[0, t.top + SLAB / 2 - 0.002, BACK + d / 2]} material={M.lacquer}>
              <boxGeometry args={[t.hw * 2 + 0.04, SLAB, d + 0.04]} />
            </mesh>
            <mesh position={[0, t.top + SLAB / 2 - 0.002, t.front + 0.02]} material={hallGold}>
              <boxGeometry args={[t.hw * 2 + 0.05, SLAB + 0.008, 0.02]} />
            </mesh>
            {i === 0 ? (
              <Apron hw={t.hw} y0={0.16} y1={t.top - 0.07} z={t.front} panels={3} />
            ) : (
              <mesh position={[0, (TIERS[i - 1].top + SLAB + t.top) / 2, t.front + 0.006]} material={hallGold}>
                <boxGeometry args={[t.hw * 2, 0.03, 0.012]} />
              </mesh>
            )}
          </group>
        )
      })}
      {/* dark plinth under the lowest tier */}
      <mesh position={[0, 0.04, BACK + (TIERS[0].front - BACK) / 2]} material={M.darkWood}>
        <boxGeometry args={[TIERS[0].hw * 2 + 0.06, 0.08, TIERS[0].front - BACK + 0.06]} />
      </mesh>
      {/* the bronze statue (scanned model) on a bronze double-lotus throne; ?statue= shows the procedural sculpts instead */}
      {statueVariant() ? (
        <BuddhaStatue variant={statueVariant()!} position={[0, top + 0.85 * 0.8, -0.55]} scale={0.8} />
      ) : (
        <>
          <BuddhaStatue variant="bronze" figure={false} position={[0, top + 0.85 * 0.8, -0.55]} scale={0.8} />
          <Suspense fallback={null}>
            <BuddhaModel height={1.75} position={[0, top + 0.85 * 0.8 - 0.02, -0.5]} />
          </Suspense>
        </>
      )}
      {/* middle tier: a row of oil lamps around three cups of water; tall lotus vases on its shoulders */}
      {OIL_LAMPS.map((x) => (
        <OilLamp key={x} position={[x, mid, ledge(1)]} />
      ))}
      {[-0.22, 0, 0.22].map((x) => (
        <WaterCup key={x} position={[x, mid, ledge(1)]} />
      ))}
      {[-1, 1].map((s) => (
        <LotusVase key={s} position={[s * 1.3, mid, -0.35]} scale={1.25} />
      ))}
      {/* lowest tier: the tripod censer between two five-fruit trays, tall candlesticks at the ends */}
      <Censer position={[0, low, ledge(0)]} />
      {[-1, 1].map((s) => (
        <FruitTray key={s} position={[s * 0.62, low, ledge(0)]} />
      ))}
      {[-1, 1].map((s) => (
        <Candlestick key={s} position={[s * TALL_CANDLE.x, low, TALL_CANDLE.z]} height={TALL_CANDLE.h} candle={TALL_CANDLE.c} />
      ))}
      {/* offering table (huong an) in front */}
      <group position={[0, 0, TABLE.z]}>
        <mesh position={[0, 0.45, 0]} material={M.lacquer} castShadow receiveShadow>
          <boxGeometry args={[TABLE.hw * 2, 0.9, TABLE.hd * 2]} />
        </mesh>
        <mesh position={[0, 0.92, 0]} material={M.lacquer}>
          <boxGeometry args={[TABLE.hw * 2 + 0.1, 0.05, TABLE.hd * 2 + 0.1]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, 0.92, s * (TABLE.hd + 0.05)]} material={hallGold}>
            <boxGeometry args={[TABLE.hw * 2 + 0.11, 0.056, 0.015]} />
          </mesh>
        ))}
        <mesh position={[0, 0.04, 0]} material={M.darkWood}>
          <boxGeometry args={[TABLE.hw * 2 + 0.06, 0.08, TABLE.hd * 2 + 0.06]} />
        </mesh>
        <Apron hw={TABLE.hw} y0={0.16} y1={0.8} z={TABLE.hd} panels={3} />
        {/* the big incense bowl with three burning sticks, candlesticks and lotus vases */}
        <IncenseBowl position={[0, TABLE.top, -0.05]} />
        {[-1, 1].map((s) => (
          <Candlestick key={s} position={[s * TABLE_CANDLE.x, TABLE.top, 0]} height={TABLE_CANDLE.h} candle={TABLE_CANDLE.c} />
        ))}
        {[-1, 1].map((s) => (
          <LotusVase key={s} position={[s * 0.62, TABLE.top, 0]} />
        ))}
        {/* a thin thread of smoke from the incense */}
        <group position={[0, TABLE.top + 0.5, -0.05]} userData={{ dynamic: true }}>
          <Smoke count={18} height={1.3} opacity={0.22} />
        </group>
      </group>
      <pointLight ref={light} position={[0, 2.2, 2.4]} color="#ffb060" distance={9} decay={1.6} />
      {/* warm spotlight from under the ceiling onto the statue's face */}
      <primitive object={spotTarget} position={[0, 2.6, -0.5]} />
      <spotLight position={[0, 3.95, 2.2]} target={spotTarget} angle={0.42} penumbra={0.7} intensity={28} distance={9} decay={1.5} color="#ffd2a0" />
    </group>
  )
}
