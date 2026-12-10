// Altar furnishings (do tho), turned and modelled procedurally from the hall's shared materials:
// bronze and gilt pieces reuse hallBronze / hallGold, and everything coloured (candles, fruit, lotus
// flowers, ceramic cups) takes a flat colour from the shared atlas palette, so StaticMerge batches them.
// Flames are not drawn here: the caller lists their positions for HallFlames (one instanced mesh).
import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeElements } from '@react-three/fiber'
import { M } from '../materials'
import { hallArt, hallBronze, hallGold } from './hallMaterials'
import { paint, type PaletteName } from './hallAtlas'
import { lathe } from './lathe'

type G = ThreeElements['group']

const geo = {
  bowl: lathe([[0.001, 0], [0.13, 0], [0.14, 0.03], [0.12, 0.05], [0.19, 0.09], [0.215, 0.16], [0.205, 0.2], [0.19, 0.2], [0.19, 0.17]], 24),
  ash: new THREE.CircleGeometry(0.19, 20).rotateX(-Math.PI / 2),
  stick: new THREE.CylinderGeometry(0.005, 0.005, 1, 4),
  candleBase: lathe([[0.001, 0], [0.09, 0], [0.09, 0.02], [0.04, 0.05], [0.025, 0.09], [0.03, 0.12], [0.018, 0.16], [0.018, 1]], 14),
  drip: lathe([[0.02, 0], [0.065, 0.005], [0.07, 0.02], [0.06, 0.02], [0.02, 0.015]], 14),
  vase: lathe([[0.001, 0], [0.06, 0], [0.065, 0.02], [0.05, 0.04], [0.085, 0.12], [0.08, 0.18], [0.04, 0.25], [0.035, 0.3], [0.055, 0.34], [0.05, 0.34]], 16),
  plate: lathe([[0.001, 0], [0.06, 0], [0.06, 0.05], [0.04, 0.07], [0.17, 0.09], [0.18, 0.1], [0.16, 0.095]], 20),
  cup: lathe([[0.001, 0], [0.022, 0], [0.024, 0.01], [0.04, 0.05], [0.036, 0.05], [0.02, 0.012], [0.001, 0.012]], 12),
  water: new THREE.CircleGeometry(0.035, 12).rotateX(-Math.PI / 2),
  oilLamp: lathe([[0.001, 0], [0.04, 0], [0.04, 0.012], [0.012, 0.03], [0.01, 0.08], [0.045, 0.1], [0.05, 0.125], [0.042, 0.125], [0.03, 0.11]], 12),
  censerBody: lathe([[0.001, 0.12], [0.08, 0.12], [0.13, 0.16], [0.145, 0.22], [0.13, 0.28], [0.1, 0.3], [0.11, 0.31]], 20),
  censerLid: lathe([[0.11, 0], [0.1, 0.04], [0.07, 0.08], [0.03, 0.1], [0.025, 0.12], [0.001, 0.13]], 16),
  sphere: new THREE.SphereGeometry(1, 10, 8),
}

function painted(g: THREE.BufferGeometry, name: PaletteName) {
  return paint(g.clone(), name)
}

/** Big bronze incense bowl (bat huong) with three sticks; returns nothing to light (the tips glow via HallFlames). */
export function IncenseBowl(props: G) {
  return (
    <group {...props}>
      <mesh geometry={geo.bowl} material={hallBronze} />
      <mesh geometry={geo.ash} position={[0, 0.18, 0]} material={M.ash} />
      {[-1, 0, 1].map((k) => (
        <mesh key={k} geometry={geo.stick} position={[k * 0.035, 0.34, 0]} rotation={[0, 0, -k * 0.08]} scale={[1, 0.32, 1]} material={M.incense} />
      ))}
    </group>
  )
}
/** Tips of IncenseBowl's sticks, relative to the bowl. */
export const INCENSE_TIPS: [number, number, number][] = [-1, 0, 1].map((k) => [k * 0.035 + k * 0.0128, 0.5, 0])

/** Bronze candlestick with a red candle; the flame sits at `CANDLE_FLAME(height)`. */
export function Candlestick({ height = 0.35, candle = 0.2, wax = 'waxRed' as PaletteName, ...props }: { height?: number; candle?: number; wax?: PaletteName } & G) {
  const wick = useMemo(() => painted(new THREE.CylinderGeometry(0.028, 0.03, candle, 10), wax), [candle, wax])
  return (
    <group {...props}>
      <mesh geometry={geo.candleBase} scale={[1, height, 1]} material={hallBronze} />
      <mesh geometry={geo.drip} position={[0, height, 0]} material={hallBronze} />
      <mesh geometry={wick} position={[0, height + candle / 2 + 0.01, 0]} material={hallArt} />
    </group>
  )
}
export const candleFlameY = (height = 0.35, candle = 0.2) => height + candle + 0.05

/** Gilt vase with lotus: an open flower, two buds and two leaves. */
export function LotusVase({ scale = 1, ...props }: { scale?: number } & G) {
  const parts = useMemo(() => {
    const stem = painted(new THREE.CylinderGeometry(0.005, 0.006, 1, 4), 'stem')
    const bud = painted(geo.sphere, 'lotusPink')
    const petal = painted(geo.sphere, 'lotusPink')
    const heart = painted(geo.sphere, 'lotusHeart')
    const leaf = painted(geo.sphere, 'leaf')
    return { stem, bud, petal, heart, leaf }
  }, [])
  const stems: [x: number, z: number, len: number, lean: number][] = [
    [0, 0, 0.36, 0],
    [0.04, 0.01, 0.3, -0.25],
    [-0.04, -0.01, 0.28, 0.3],
  ]
  const tip = (x: number, len: number, lean: number): [number, number, number] => [x - Math.sin(lean) * len, 0.32 + Math.cos(lean) * len, 0]
  return (
    <group {...props} scale={scale}>
      <mesh geometry={geo.vase} material={hallGold} />
      {stems.map(([x, z, len, lean], i) => (
        <mesh key={i} geometry={parts.stem} position={[x - (Math.sin(lean) * len) / 2, 0.32 + (Math.cos(lean) * len) / 2, z]} rotation={[0, 0, lean]} scale={[1, len, 1]} material={hallArt} />
      ))}
      {/* open flower on the middle stem */}
      <group position={tip(0, 0.36, 0)}>
        <mesh geometry={parts.heart} scale={[0.022, 0.014, 0.022]} material={hallArt} />
        {Array.from({ length: 8 }, (_, k) => {
          const a = (k / 8) * Math.PI * 2
          return (
            <group key={k} rotation={[0, a, 0]}>
              <mesh geometry={parts.petal} position={[0, 0.02, 0.03]} rotation={[0.55, 0, 0]} scale={[0.02, 0.045, 0.008]} material={hallArt} />
            </group>
          )
        })}
      </group>
      {/* buds */}
      {[1, 2].map((i) => {
        const [x, , len, lean] = stems[i]
        const p = tip(x, len, lean)
        return <mesh key={i} geometry={parts.bud} position={[p[0], p[1] + 0.03, stems[i][1]]} rotation={[0, 0, lean]} scale={[0.024, 0.045, 0.024]} material={hallArt} />
      })}
      {/* leaves */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={parts.leaf} position={[s * 0.09, 0.42, -0.02]} rotation={[0.3, 0, s * 0.5]} scale={[0.08, 0.006, 0.07]} material={hallArt} />
      ))}
    </group>
  )
}

/** Bronze tripod censer (dinh) with handles and a domed lid. */
export function Censer(props: G) {
  return (
    <group {...props}>
      <mesh geometry={geo.censerBody} material={hallBronze} />
      <mesh geometry={geo.censerLid} position={[0, 0.31, 0]} material={hallBronze} />
      {/* lion knob */}
      <mesh geometry={geo.sphere} position={[0, 0.47, 0]} scale={0.035} material={hallGold} />
      {[0, 1, 2].map((k) => {
        const a = (k / 3) * Math.PI * 2 + Math.PI / 6
        return (
          <mesh key={k} position={[Math.sin(a) * 0.095, 0.065, Math.cos(a) * 0.095]} rotation={[Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25]} material={hallBronze}>
            <cylinderGeometry args={[0.018, 0.012, 0.14, 6]} />
          </mesh>
        )
      })}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.15, 0.31, 0]} rotation={[0, Math.PI / 2, 0]} material={hallBronze}>
          <torusGeometry args={[0.035, 0.012, 6, 12, Math.PI]} />
        </mesh>
      ))}
    </group>
  )
}

/** Five-fruit tray (mam ngu qua): pomelo on top, bananas, oranges, mangoes and a dragon fruit on a gilt plate. */
export function FruitTray(props: G) {
  const fruit = useMemo(() => {
    const f = (name: PaletteName) => painted(geo.sphere, name)
    const banana = painted(new THREE.TorusGeometry(0.1, 0.018, 5, 10, 1.2), 'banana')
    return { pomelo: f('pomelo'), orange: f('orange'), mango: f('mango'), dragon: f('dragonFruit'), banana }
  }, [])
  const ring = Array.from({ length: 6 }, (_, k) => (k / 6) * Math.PI * 2)
  return (
    <group {...props}>
      <mesh geometry={geo.plate} material={hallGold} />
      {/* banana hand at the back */}
      {[-0.03, 0, 0.03].map((y, i) => (
        <mesh key={i} geometry={fruit.banana} position={[0, 0.13 + y * 0.6, -0.05 + i * 0.01]} rotation={[0.25, 0, 1.0 + i * 0.12]} material={hallArt} />
      ))}
      {ring.map((a, k) => (
        <mesh key={k} geometry={k % 3 === 2 ? fruit.mango : fruit.orange} position={[Math.sin(a) * 0.1, 0.13, Math.cos(a) * 0.1]} scale={k % 3 === 2 ? [0.045, 0.035, 0.03] : 0.036} material={hallArt} />
      ))}
      <mesh geometry={fruit.dragon} position={[0.03, 0.18, 0.05]} scale={[0.04, 0.05, 0.04]} material={hallArt} />
      <mesh geometry={fruit.pomelo} position={[0, 0.215, -0.01]} scale={0.068} material={hallArt} />
    </group>
  )
}

/** Small ceramic cup of clear water. */
export function WaterCup(props: G) {
  const parts = useMemo(() => ({ cup: painted(geo.cup, 'ceramic'), water: painted(geo.water, 'water') }), [])
  return (
    <group {...props}>
      <mesh geometry={parts.cup} material={hallArt} />
      <mesh geometry={parts.water} position={[0, 0.042, 0]} material={hallArt} />
    </group>
  )
}

/** Small bronze oil lamp (den dau) on a stem; its flame is at OIL_LAMP_FLAME above the base. */
export function OilLamp(props: G) {
  return (
    <group {...props}>
      <mesh geometry={geo.oilLamp} material={hallBronze} />
    </group>
  )
}
export const OIL_LAMP_FLAME = 0.15
