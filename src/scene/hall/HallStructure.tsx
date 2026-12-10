// The main hall's timber structure and fixed decoration: coffered ceiling, beams, the four interior
// columns with their couplets, the carved arch (cua vong) before the altar, the horizontal board
// (hoanh phi), the halo and silk drapes behind the statue, and the lacquer panels and round windows on
// the side walls. Everything is static and placed in the hall floor's local coordinates, inside
// MainHall, so StaticMerge bakes it into the hall's per-material batches.
import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeElements } from '@react-three/fiber'
import { M } from '../materials'
import { Column } from '../Architecture'
import { HALL_CEILING, HALL_COLUMN_R, HALL_COLUMNS, local } from '../../lib/hallLayout'
import { hallArt, hallGold } from './hallMaterials'
import { COUPLETS, HOANH_PHI, PANELS, SILK, VALANCE, toRegion, type Region } from './hallAtlas'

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

/** Hoanh phi under the front beam, and the couplets on the four columns. */
function Boards() {
  const [, frontZ] = local(0, HALL_COLUMNS[0][1])
  // couplet boards wrap a little way round the column
  const r = HALL_COLUMN_R + 0.012
  const coupletGeom = useMemo(() => {
    const arc = 0.26 / r
    return COUPLETS.map((reg) => toRegion(new THREE.CylinderGeometry(r, r, 1.82, 10, 1, true, -arc / 2, arc), reg))
  }, [r])
  const backing = useMemo(() => new THREE.CylinderGeometry(r - 0.006, r - 0.006, 1.9, 10, 1, true, -0.3 / r / 2 - 0.05, 0.3 / r + 0.1), [r])
  // [column index, couplet index]: the upper line of each pair on the right-hand column (+x) as seen from the door
  const placement: [number, number][] = [
    [1, 0],
    [0, 1],
    [3, 2],
    [2, 3],
  ]
  return (
    <group>
      <AtlasBoard region={HOANH_PHI} w={2.2} h={0.55} position={[0, H - 0.72, frontZ + 0.16]} rotation={[-0.06, 0, 0]} />
      {/* gilt hangers between the board and the beam */}
      {[-0.8, 0.8].map((x) => (
        <mesh key={x} position={[x, H - 0.4, frontZ + 0.15]} material={hallGold}>
          <boxGeometry args={[0.05, 0.12, 0.05]} />
        </mesh>
      ))}
      {placement.map(([ci, k]) => {
        const [x, z] = local(...HALL_COLUMNS[ci])
        return (
          <group key={ci} position={[x, 2.2, z]}>
            <mesh geometry={backing} material={M.lacquer} />
            <mesh geometry={coupletGeom[k]} material={hallArt} />
          </group>
        )
      })}
    </group>
  )
}

/** Outline of the arch's lower edge: a rising curve with cusps (the lobed edge of a cua vong). */
function archInner(x: number, half: number) {
  const base = 2.86 + 0.66 * Math.sqrt(Math.max(0, 1 - (x / half) ** 2))
  return base - 0.075 * (1 - Math.abs(Math.sin((Math.PI * x) / 0.5)))
}

/** Carved, lacquered and gilded arch (cua vong) between the back columns, framing the altar. */
function Arch() {
  const [, z] = local(0, HALL_COLUMNS[2][1])
  const half = 2.56
  const top = H - 0.33
  const { body, band } = useMemo(() => {
    const N = 96
    const inner: [number, number][] = []
    for (let i = 0; i <= N; i++) {
      const x = half - (2 * half * i) / N
      inner.push([x, archInner(x, half)])
    }
    const s = new THREE.Shape()
    s.moveTo(-half, top)
    s.lineTo(half, top)
    for (const [x, y] of inner) s.lineTo(x, y)
    s.closePath()
    const body = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false })
    body.translate(0, 0, -0.03)
    // gilt band along the lobed edge
    const b = new THREE.Shape()
    b.moveTo(inner[0][0], inner[0][1])
    for (const [x, y] of inner) b.lineTo(x, y)
    for (let i = inner.length - 1; i >= 0; i--) b.lineTo(inner[i][0], inner[i][1] + 0.07)
    b.closePath()
    const band = new THREE.ExtrudeGeometry(b, { depth: 0.076, bevelEnabled: false })
    band.translate(0, 0, -0.038)
    return { body, band }
  }, [half, top])
  // a cloud scroll: a gilt tendril curling inwards
  const curl = useMemo(() => {
    const pts = Array.from({ length: 24 }, (_, i) => {
      const t = i / 23
      const r = 0.1 * (1 - t * 0.75)
      const a = t * Math.PI * 2.4
      return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.8, 0)
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.015, 5)
  }, [])
  const scrolls = [-2.05, -1.45, -0.8, 0.8, 1.45, 2.05].map((x) => [x, (archInner(x, half) + 0.07 + top) / 2] as const)
  return (
    <group position={[0, 0, z]}>
      <mesh geometry={body} material={M.lacquer} />
      <mesh geometry={band} material={hallGold} />
      {/* gilt top rail */}
      <mesh position={[0, top - 0.03, 0]} material={hallGold}>
        <boxGeometry args={[half * 2, 0.06, 0.08]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0, side * 0.034]} rotation={[0, side < 0 ? Math.PI : 0, 0]}>
          {/* cloud curls */}
          {scrolls.map(([x, y], i) => (
            <mesh key={i} geometry={curl} position={[x, y, 0]} rotation={[0, x < 0 ? Math.PI : 0, i * 0.7]} material={hallGold} />
          ))}
          {/* dharma wheel at the crown */}
          <group position={[0, (archInner(0, half) + 0.07 + top) / 2, 0]}>
            <mesh material={hallGold}>
              <torusGeometry args={[0.11, 0.018, 6, 24]} />
            </mesh>
            <mesh material={hallGold}>
              <cylinderGeometry args={[0.035, 0.035, 0.02, 12]} />
            </mesh>
            {Array.from({ length: 8 }, (_, k) => (
              <mesh key={k} rotation={[0, 0, (k * Math.PI) / 4]} position={[-Math.sin((k * Math.PI) / 4) * 0.055, Math.cos((k * Math.PI) / 4) * 0.055, 0]} material={hallGold}>
                <boxGeometry args={[0.014, 0.08, 0.012]} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </group>
  )
}

/** Gold halo on a lacquer backdrop behind the statue, framed by red silk drapes under a valance. */
function Backdrop() {
  const z = IN.back
  const cy = 3.5
  const rays = Array.from({ length: 36 }, (_, i) => i)
  const ray = useMemo(() => new THREE.BoxGeometry(0.022, 1, 0.01), [])
  // one drape per side (built mirrored rather than scaled by -1, which would turn its faces inside out)
  const drapes = useMemo(
    () =>
      [-1, 1].map((side) => {
        const w = 1.15
        const h = 3.2
        const g = toRegion(new THREE.PlaneGeometry(w, h, 24, 16), SILK)
        const p = g.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i)
          const y = p.getY(i)
          const u = x / w + 0.5
          // gathered towards the outer edge by a tie-back a little below the middle
          const pinch = 0.55 * Math.exp(-(((y + 0.25) / 0.55) ** 2))
          const nx = (x - (side * w) / 2) * (1 - pinch) + (side * w) / 2
          p.setXYZ(i, nx, y, Math.sin(u * Math.PI * 8) * 0.035 * (1 + pinch) + 0.04)
        }
        g.computeVertexNormals()
        return g
      }),
    [],
  )
  const valance = useMemo(() => {
    const g = toRegion(new THREE.PlaneGeometry(1.6, 0.3, 16, 1), VALANCE)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(Math.sin((p.getX(i) / 1.6) * Math.PI * 4)) * 0.04)
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <group position={[0, 0, z]}>
      {/* red-black lacquer backdrop */}
      <mesh position={[0, 2.65, 0.02]} material={M.lacquer}>
        <boxGeometry args={[2.3, 3.0, 0.04]} />
      </mesh>
      {/* head halo: two rings and alternating rays */}
      <group position={[0, cy, 0.06]}>
        <mesh material={hallGold}>
          <torusGeometry args={[0.36, 0.03, 8, 48]} />
        </mesh>
        <mesh material={hallGold}>
          <torusGeometry args={[0.27, 0.015, 6, 40]} />
        </mesh>
        {rays.map((i) => {
          const a = (i / rays.length) * Math.PI * 2
          const len = i % 2 ? 0.14 : 0.24
          const r = 0.4 + len / 2
          return <mesh key={i} geometry={ray} position={[Math.sin(a) * r, Math.cos(a) * r, 0]} rotation={[0, 0, -a]} scale={[1, len, 1]} material={hallGold} />
        })}
      </group>
      {/* body mandorla: a thin gilt oval */}
      <mesh position={[0, 2.35, 0.05]} scale={[1, 1.25, 1]} material={hallGold}>
        <torusGeometry args={[0.95, 0.022, 6, 64]} />
      </mesh>
      {/* drapes, tied back to the sides with gilt bands */}
      {[-1, 1].map((s, i) => (
        <group key={s} position={[s * 1.72, 2.55, 0]}>
          <mesh geometry={drapes[i]} material={hallArt} />
          <mesh position={[s * 0.36, -0.25, 0.08]} rotation={[0, 0, Math.PI / 2]} scale={[1.6, 1, 0.6]} material={hallGold}>
            <torusGeometry args={[0.05, 0.02, 6, 12]} />
          </mesh>
        </group>
      ))}
      {[-1.6, 0, 1.6].map((x) => (
        <mesh key={x} geometry={valance} position={[x, H - 0.33, 0.1]} material={hallArt} />
      ))}
      <mesh position={[0, H - 0.17, 0.08]} material={hallGold}>
        <boxGeometry args={[4.9, 0.05, 0.06]} />
      </mesh>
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
      <Boards />
      <Arch />
      <Backdrop />
      <SideWalls />
    </group>
  )
}
