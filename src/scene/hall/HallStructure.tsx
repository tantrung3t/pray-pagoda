// The main hall's timber structure and fixed decoration: coffered ceiling, beams, the four interior
// columns, and the lacquer panels and round windows on the side walls. Everything is static and placed in the hall floor's local coordinates, inside
// MainHall, so StaticMerge bakes it into the hall's per-material batches.
import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeElements } from '@react-three/fiber'
import { M } from '../materials'
import { Column } from '../Architecture'
import { HALL_CEILING, HALL_COLUMN_R, HALL_COLUMNS, local } from '../../lib/hallLayout'
import { hallArt, hallGold } from './hallMaterials'
import { PANELS, toRegion, type Region } from './hallAtlas'

/** Interior faces of the walls, in hall-local coordinates. */
export const IN = { x: 7.2, back: -5.2, front: 3.85 }
const H = HALL_CEILING

function Ceiling() {
  const depth = IN.front - IN.back
  const midZ = (IN.front + IN.back) / 2
  const ribXs = Array.from({ length: 11 }, (_, k) => (k - 5) * 1.35).filter((x) => Math.abs(Math.abs(x) - 2.7) > 0.1)
  const ribZs = Array.from({ length: 9 }, (_, k) => IN.back + 0.5 + k * 1.0)
  const rosette = useMemo(() => new THREE.CircleGeometry(0.08, 10).rotateX(Math.PI / 2), [])
  const spots: [number, number][] = []
  for (let i = 0; i < 10; i++) for (let k = 0; k < 8; k++) spots.push([-6.075 + i * 1.35, IN.back + 1.0 + k * 1.0])
  return (
    <group>
      {/* board ceiling, flush with the wall tops so no sky shows at the corners */}
      <mesh position={[0, H - 0.005, midZ]} rotation={[Math.PI / 2, 0, 0]} material={M.wood} receiveShadow>
        <planeGeometry args={[IN.x * 2 + 0.3, depth + 0.3]} />
      </mesh>
      {/* coffer ribs and a small gilt rosette in each coffer */}
      {ribXs.map((x) => (
        <mesh key={`x${x}`} position={[x, H - 0.035, midZ]} material={M.darkWood}>
          <boxGeometry args={[0.07, 0.06, depth]} />
        </mesh>
      ))}
      {ribZs.map((z) => (
        <mesh key={`z${z}`} position={[0, H - 0.035, z]} material={M.darkWood}>
          <boxGeometry args={[IN.x * 2, 0.06, 0.07]} />
        </mesh>
      ))}
      {spots.map(([x, z]) => (
        <mesh key={`r${x},${z}`} geometry={rosette} position={[x, H - 0.012, z]} material={hallGold} />
      ))}
      {/* cornice along the top of the walls */}
      {[IN.back + 0.05, IN.front - 0.05].map((z) => (
        <mesh key={`c${z}`} position={[0, H - 0.1, z]} material={M.darkWood}>
          <boxGeometry args={[IN.x * 2, 0.2, 0.1]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`cs${s}`} position={[s * (IN.x - 0.05), H - 0.1, midZ]} material={M.darkWood}>
          <boxGeometry args={[0.1, 0.2, depth]} />
        </mesh>
      ))}
    </group>
  )
}

/** Columns, the two cross beams on their heads and the two lengthwise beams over the aisle. */
function Frame() {
  const cols = HALL_COLUMNS.map(([x, z]) => local(x, z))
  const crossZs = [...new Set(cols.map(([, z]) => z))]
  const midZ = (IN.front + IN.back) / 2
  return (
    <group>
      {cols.map(([x, z]) => (
        <group key={`${x},${z}`}>
          <Column position={[x, 0, z]} height={H - 0.2} radius={HALL_COLUMN_R} />
          {/* gilt bands at the foot and the head of the column */}
          {[0.32, H - 0.55].map((y) => (
            <mesh key={y} position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]} material={hallGold}>
              <torusGeometry args={[HALL_COLUMN_R + 0.005, 0.022, 6, 20]} />
            </mesh>
          ))}
          {/* bracket (dau du) under the beams */}
          <mesh position={[x, H - 0.42, z]} material={M.lacquer}>
            <boxGeometry args={[0.46, 0.12, 0.46]} />
          </mesh>
        </group>
      ))}
      {crossZs.map((z) => (
        <mesh key={`b${z}`} position={[0, H - 0.17, z]} material={M.lacquer} receiveShadow>
          <boxGeometry args={[IN.x * 2, 0.34, 0.26]} />
        </mesh>
      ))}
      {[-2.7, 2.7].map((x) => (
        <mesh key={`l${x}`} position={[x, H - 0.15, midZ]} material={M.lacquer}>
          <boxGeometry args={[0.24, 0.3, IN.front - IN.back]} />
        </mesh>
      ))}
    </group>
  )
}

/** A flat board with an atlas region on its front face (+z) and a lacquer back. */
function AtlasBoard({ region, w, h, depth = 0.05, ...props }: { region: Region; w: number; h: number; depth?: number } & ThreeElements['group']) {
  const face = useMemo(() => toRegion(new THREE.PlaneGeometry(w, h), region), [region, w, h])
  return (
    <group {...props}>
      <mesh position={[0, 0, -depth / 2]} material={M.lacquer}>
        <boxGeometry args={[w + 0.06, h + 0.06, depth]} />
      </mesh>
      <mesh geometry={face} position={[0, 0, 0.002]} material={hallArt} />
    </group>
  )
}

/** Round lattice window on the inside of a side wall (the outside has its own). */
function InnerWindow({ r = 0.42 }: { r?: number }) {
  return (
    <group>
      <mesh material={M.lacquer}>
        <torusGeometry args={[r, 0.06, 8, 32]} />
      </mesh>
      <mesh position={[0, 0, -0.04]} material={M.darkWood}>
        <circleGeometry args={[r, 32]} />
      </mesh>
      {[-2, -1, 0, 1, 2].map((i) => {
        const half = Math.sqrt(Math.max(0, r * r - ((i * r) / 3) ** 2))
        return (
          <group key={i}>
            <mesh position={[(i * r) / 3, 0, 0]} material={M.lacquer}>
              <boxGeometry args={[0.03, half * 2, 0.04]} />
            </mesh>
            <mesh position={[0, (i * r) / 3, 0]} material={M.lacquer}>
              <boxGeometry args={[half * 2, 0.03, 0.04]} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/** Side walls: a dark wooden dado, round windows (where the outer ones are) and lacquer paintings between them. */
function SideWalls() {
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * IN.x, 0, 0]} rotation={[0, -s * (Math.PI / 2), 0]}>
          {/* local +z points into the hall, local +x along the wall */}
          <mesh position={[0, 0.45, 0.015]} material={M.wood} receiveShadow>
            <boxGeometry args={[IN.front - IN.back, 0.9, 0.03]} />
          </mesh>
          {[-3.35, -0.75, 1.85].map((z) => (
            <group key={z} position={[s * z, 2.3, 0.04]}>
              <InnerWindow />
            </group>
          ))}
          {[
            [-2.05, PANELS[s < 0 ? 1 : 0]],
            [0.55, PANELS[s < 0 ? 0 : 1]],
          ].map(([z, reg]) => (
            <AtlasBoard key={z as number} region={reg as (typeof PANELS)[number]} w={1.1} h={1.76} depth={0.04} position={[s * (z as number), 2.15, 0.045]} />
          ))}
        </group>
      ))}
      {/* the dado continues along the back wall */}
      <mesh position={[0, 0.45, IN.back + 0.015]} material={M.wood} receiveShadow>
        <boxGeometry args={[IN.x * 2, 0.9, 0.03]} />
      </mesh>
    </group>
  )
}

export function HallStructure() {
  return (
    <group>
      <Ceiling />
      <Frame />
      <SideWalls />
    </group>
  )
}
