import { useMemo, useRef } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { Roof } from './Roof'
import { M, plaqueTexture, verticalTexture } from './materials'
import { onGroundClick } from './groundClick'
import { lampLevel, lanternGlowMaterial } from './LampLights'

export function Column({ position, height, radius = 0.17, material = M.lacquer }: { position: [number, number, number]; height: number; radius?: number; material?: THREE.Material }) {
  return (
    <group position={position}>
      {/* stone column base */}
      <mesh position={[0, 0.1, 0]} material={M.stonePlain} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 1.7, radius * 1.9, 0.2, 12]} />
      </mesh>
      <mesh position={[0, height / 2 + 0.2, 0]} material={material} castShadow>
        <cylinderGeometry args={[radius * 0.92, radius, height, 14]} />
      </mesh>
    </group>
  )
}

export function Plaque({ text, position, width = 2.4, height = 0.6 }: { text: string; position: [number, number, number]; width?: number; height?: number }) {
  const tex = useMemo(() => plaqueTexture(text, 512, Math.round((512 * height) / width)), [text, width, height])
  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial map={tex} roughness={0.5} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.15} />
    </mesh>
  )
}

/** Tall lacquered board with gilded characters, hung on a column or pillar. */
export function VerticalBoard({ text, position, height = 2.6, width = 0.3 }: { text: string; position: [number, number, number]; height?: number; width?: number }) {
  const tex = useMemo(() => verticalTexture(text), [text])
  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial map={tex} roughness={0.5} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.12} />
    </mesh>
  )
}

/** Red lantern that glows at night. */
export function Lantern({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c42a1c', emissive: '#ff3412', emissiveIntensity: 0.2, roughness: 0.6 }), [])
  const seed = useMemo(() => Math.random() * 10, [])
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    // lit from dusk; bright enough at night for the bloom to give the paper a soft halo
    mat.emissiveIntensity = 0.15 + Math.min(lampLevel(), 1.5) * (1.9 + Math.sin(clock.elapsedTime * 3 + seed) * 0.12)
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.8 + seed) * 0.04
  })
  return (
    <group position={position} scale={scale} ref={ref} userData={{ dynamic: true }}>
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.5, 4]} />
        <meshBasicMaterial color="#222" />
      </mesh>
      <mesh position={[0, -0.75, 0]} scale={[1, 1.15, 1]} material={mat}>
        <sphereGeometry args={[0.26, 16, 12]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, -0.75 + s * 0.29, 0]} material={M.gold}>
          <cylinderGeometry args={[0.1, 0.1, 0.06, 10]} />
        </mesh>
      ))}
      <mesh position={[0, -1.18, 0]} material={mat}>
        <cylinderGeometry args={[0.015, 0.05, 0.22, 6]} />
      </mesh>
    </group>
  )
}

function Steps({ position, width, count = 3, rise = 0.27, run = 0.4 }: { position: [number, number, number]; width: number; count?: number; rise?: number; run?: number }) {
  return (
    <group position={position}>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i} position={[0, rise * (count - i) - rise / 2, run * i + run / 2]} material={M.stone} castShadow receiveShadow onClick={onGroundClick}>
          <boxGeometry args={[width, rise, run]} />
        </mesh>
      ))}
    </group>
  )
}

/** Lattice door leaf: lacquered frame, carved panel below and a "chan song" grille above. */
function LatticeLeaf({ w, h }: { w: number; h: number }) {
  const bars = Math.max(3, Math.round(w / 0.12))
  const grilleH = h * 0.55
  const panelH = h - grilleH - 0.12
  return (
    <group>
      {/* stiles and rails */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * (w - 0.06)) / 2, h / 2, 0]} material={M.lacquer}>
          <boxGeometry args={[0.06, h, 0.06]} />
        </mesh>
      ))}
      {[0.03, panelH + 0.06, h - 0.03].map((y) => (
        <mesh key={y} position={[0, y, 0]} material={M.lacquer}>
          <boxGeometry args={[w, 0.06, 0.06]} />
        </mesh>
      ))}
      {/* solid lower panel with a gilded inset */}
      <mesh position={[0, (panelH + 0.06) / 2, -0.01]} material={M.lacquer}>
        <boxGeometry args={[w - 0.06, panelH, 0.03]} />
      </mesh>
      <mesh position={[0, (panelH + 0.06) / 2, 0.01]} material={M.gold}>
        <boxGeometry args={[w * 0.6, panelH * 0.55, 0.008]} />
      </mesh>
      {/* vertical grille bars with two cross rails */}
      {Array.from({ length: bars }, (_, i) => (
        <mesh key={i} position={[-w / 2 + ((i + 1) * w) / (bars + 1), panelH + 0.06 + grilleH / 2, 0]} material={M.darkWood}>
          <boxGeometry args={[0.022, grilleH, 0.03]} />
        </mesh>
      ))}
      {[0.33, 0.66].map((k) => (
        <mesh key={k} position={[0, panelH + 0.06 + grilleH * k, 0]} material={M.darkWood}>
          <boxGeometry args={[w - 0.06, 0.022, 0.03]} />
        </mesh>
      ))}
    </group>
  )
}

/** A round opening in a wall: centre (x along the wall, y up from its foot) and radius. */
type Hole = { x: number; y: number; r: number }

const WALL_T = 0.3

/**
 * A wall slab w x h x t, centred on x and z and standing on y = 0, with round openings cut right
 * through it. The extrusion's side faces line each opening, so it gets a plastered reveal across the
 * wall's thickness. The plaster is mapped in world space (triplanar), so it needs no UVs and matches
 * the box walls; the geometry carries only position, normal and uv, so StaticMerge batches it with
 * them.
 */
function holedWallGeometry(w: number, h: number, t: number, holes: Hole[]) {
  const shape = new THREE.Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h).lineTo(-w / 2, h).closePath()
  for (const { x, y, r } of holes) shape.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true))
  // 16 curve segments give 32 points round each opening, matching the frame's torus
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 16 })
  geo.translate(0, 0, -t / 2)
  return geo
}

function HoledWall({ w, h, t = WALL_T, holes, ...props }: { w: number; h: number; t?: number; holes: Hole[] } & ThreeElements['mesh']) {
  // keyed on the values, so an inline holes array does not rebuild the geometry
  const key = JSON.stringify(holes)
  const geo = useMemo(() => holedWallGeometry(w, h, t, holes), [w, h, t, key])
  return <mesh geometry={geo} material={M.wall} castShadow receiveShadow {...props} />
}

/**
 * Round "moon" window (cua so tron) in an opening through a wall facing +z, centred in the wall's
 * thickness: a lacquered ring on each face covers the seam between plaster and reveal, and a single
 * wooden lattice (song cua) sits in the middle of the opening, so the garden shows through it from
 * inside and the hall from outside.
 */
function RoundWindow({ position, r = 0.45, t = WALL_T }: { position: [number, number, number]; r?: number; t?: number }) {
  return (
    <group position={position}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0, (s * t) / 2]} material={M.lacquer}>
          <torusGeometry args={[r, 0.06, 8, 32]} />
        </mesh>
      ))}
      {[-2, -1, 0, 1, 2].map((i) => {
        // the bars run into the reveal, so no sky shows at their ends
        const half = Math.sqrt(Math.max(0, r * r - ((i * r) / 3) ** 2)) + 0.01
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

/** Curved bracket ("bay hien") carrying the eave beam out from a column. */
function EaveBracket({ position, length = 1.1, flip = false }: { position: [number, number, number]; length?: number; flip?: boolean }) {
  return (
    <group position={position} rotation={[0, flip ? Math.PI : 0, 0]}>
      <mesh position={[0, 0, length / 2]} material={M.lacquer} castShadow>
        <boxGeometry args={[0.16, 0.2, length]} />
      </mesh>
      <mesh position={[0, -0.22, 0.22]} rotation={[-0.75, 0, 0]} material={M.darkWood}>
        <boxGeometry args={[0.12, 0.14, 0.6]} />
      </mesh>
      {/* carved scroll at the outer end */}
      <mesh position={[0, -0.08, length]} rotation={[0, Math.PI / 2, 0]} material={M.gold}>
        <torusGeometry args={[0.09, 0.025, 6, 12, Math.PI * 1.5]} />
      </mesh>
    </group>
  )
}

/** Wall with door openings (openings: [center x, width]) and round windows cut through it. */
function WallWithDoors({ width, height, z, openings, doorHeight, windows = [] }: { width: number; height: number; z: number; openings: [number, number][]; doorHeight: number; windows?: Hole[] }) {
  const pieces: { x: number; w: number }[] = []
  let cursor = -width / 2
  for (const [cx, w] of openings) {
    const left = cx - w / 2
    if (left > cursor) pieces.push({ x: (cursor + left) / 2, w: left - cursor })
    cursor = cx + w / 2
  }
  if (cursor < width / 2) pieces.push({ x: (cursor + width / 2) / 2, w: width / 2 - cursor })
  return (
    <group position={[0, 0, z]}>
      {pieces.map((p, i) => {
        const holes = windows.filter((h) => Math.abs(h.x - p.x) < p.w / 2).map((h) => ({ ...h, x: h.x - p.x }))
        return holes.length ? (
          <HoledWall key={i} position={[p.x, 0, 0]} w={p.w} h={height} holes={holes} />
        ) : (
          <mesh key={i} position={[p.x, height / 2, 0]} material={M.wall} castShadow receiveShadow>
            <boxGeometry args={[p.w, height, WALL_T]} />
          </mesh>
        )
      })}
      {windows.map((h) => (
        <RoundWindow key={h.x} position={[h.x, h.y, 0]} r={h.r} />
      ))}
      {openings.map(([cx, w], i) => (
        <group key={i}>
          <mesh position={[cx, doorHeight + (height - doorHeight) / 2, 0]} material={M.wall} castShadow>
            <boxGeometry args={[w, height - doorHeight, 0.3]} />
          </mesh>
          {/* red lacquered door frame */}
          <mesh position={[cx, doorHeight + 0.06, 0]} material={M.lacquer}>
            <boxGeometry args={[w + 0.1, 0.14, 0.36]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[cx + (s * w) / 2, doorHeight / 2, 0]} material={M.lacquer}>
              <boxGeometry args={[0.12, doorHeight, 0.36]} />
            </mesh>
          ))}
          {/* lattice door leaves, half open inwards, hinged at the frame */}
          {[-1, 1].map((s) => (
            <group key={`d${s}`} position={[cx + (s * (w - 0.12)) / 2, 0.02, -0.12]} rotation={[0, s * 1.2, 0]}>
              <group position={[(-s * (w / 2 - 0.06)) / 2, 0, 0]}>
                <LatticeLeaf w={w / 2 - 0.06} h={doorHeight - 0.08} />
              </group>
            </group>
          ))}
          {/* threshold */}
          <mesh position={[cx, 0.06, 0]} material={M.darkWood}>
            <boxGeometry args={[w, 0.12, 0.36]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Round windows in the end bays of the front wall (x along the wall, y above the hall floor). */
const FRONT_WINDOWS: Hole[] = [-6.4, 6.4].map((x) => ({ x, y: 2.2, r: 0.48 }))
/** Round windows along each side wall, from the middle of the wall (z = -0.75 in hall coordinates). */
const SIDE_WINDOWS: Hole[] = [-2.6, 0, 2.6].map((x) => ({ x, y: 2.3, r: 0.42 }))

/** Main hall: two-tier roof, ochre walls, red lacquered columns. */
export function MainHall({ position, children }: { position: [number, number, number]; children?: React.ReactNode }) {
  const W = 16
  const D = 11
  const baseH = 0.8
  const wallH = 4.2
  const colXs = [-6.75, -4.05, -1.35, 1.35, 4.05, 6.75]
  return (
    <group position={position}>
      {/* platform */}
      <mesh position={[0, baseH / 2, 0]} material={M.stone} castShadow receiveShadow onClick={onGroundClick}>
        <boxGeometry args={[W + 2, baseH, D + 2]} />
      </mesh>
      <Steps position={[0, 0, D / 2 + 1]} width={5} count={3} />
      <group position={[0, baseH, 0]}>
        {/* interior floor */}
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} material={M.floor} receiveShadow onClick={onGroundClick}>
          <planeGeometry args={[W, D]} />
        </mesh>
        {/* back and side walls */}
        <mesh position={[0, wallH / 2, -D / 2 + 0.15]} material={M.wall} castShadow receiveShadow>
          <boxGeometry args={[W - 1, wallH, 0.3]} />
        </mesh>
        {/* side walls with their round windows cut through: the slab is built along x, then turned to run along z */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (W / 2 - 0.65), 0, -0.75]} rotation={[0, Math.PI / 2, 0]}>
            <HoledWall w={D - 1.5} h={wallH} holes={SIDE_WINDOWS} />
            {SIDE_WINDOWS.map((h) => (
              <RoundWindow key={h.x} position={[h.x, h.y, 0]} r={h.r} />
            ))}
          </group>
        ))}
        <WallWithDoors width={W - 1} height={wallH} z={D / 2 - 1.5} doorHeight={3} openings={[[-4.05, 1.7], [0, 2.4], [4.05, 1.7]]} windows={FRONT_WINDOWS} />
        {/* stone plinth along the foot of the walls */}
        <mesh position={[0, 0.2, D / 2 - 1.5 + 0.17]} material={M.stonePlain} receiveShadow>
          <boxGeometry args={[W - 1, 0.4, 0.06]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={`p${s}`} position={[s * (W / 2 - 0.47), 0.2, -0.75]} material={M.stonePlain} receiveShadow>
            <boxGeometry args={[0.06, 0.4, D - 1.5]} />
          </mesh>
        ))}
        {/* tie beams from each veranda column back to the wall, with brackets out to the eave purlin */}
        {colXs.map((x) => (
          <group key={`b${x}`}>
            <mesh position={[x, wallH - 0.25, D / 2 - 0.9]} material={M.lacquer} castShadow>
              <boxGeometry args={[0.16, 0.22, 1.3]} />
            </mesh>
            <EaveBracket position={[x, wallH - 0.05, D / 2 - 0.3]} length={1.3} />
          </group>
        ))}
        {/* eave purlin carried on the brackets */}
        <mesh position={[0, wallH + 0.02, D / 2 + 1.0]} material={M.darkWood} castShadow>
          <boxGeometry args={[W + 1, 0.18, 0.18]} />
        </mesh>
        {/* carved, gilded frieze board under the veranda beam */}
        <mesh position={[0, wallH - 0.32, D / 2 - 0.2]} material={M.lacquer}>
          <boxGeometry args={[W - 1.6, 0.36, 0.06]} />
        </mesh>
        {Array.from({ length: 13 }, (_, i) => (
          <mesh key={`f${i}`} position={[-6 + i, wallH - 0.32, D / 2 - 0.16]} rotation={[0, 0, Math.PI / 4]} material={M.gold}>
            <boxGeometry args={[0.16, 0.16, 0.02]} />
          </mesh>
        ))}
        {/* veranda columns */}
        {colXs.map((x) => (
          <Column key={x} position={[x, 0, D / 2 - 0.3]} height={wallH} />
        ))}
        {/* cross beam */}
        <mesh position={[0, wallH + 0.15, D / 2 - 0.3]} material={M.darkWood} castShadow>
          <boxGeometry args={[W - 1.6, 0.3, 0.3]} />
        </mesh>
        {/* parallel sentences (cau doi) on the central columns */}
        <VerticalBoard text="TỪ BI HỶ XẢ" position={[-1.35, 2.3, D / 2 - 0.1]} />
        <VerticalBoard text="PHƯỚC HUỆ SONG TU" position={[1.35, 2.3, D / 2 - 0.1]} />
        <Plaque text="ĐẠI HÙNG BẢO ĐIỆN" position={[0, 3.6, D / 2 - 1.32]} width={2.8} height={0.55} />
        {/* lower roof */}
        <group position={[0, wallH + 0.3, 0]}>
          <Roof width={W + 3.4} depth={D + 2.8} height={2.4} lift={1.1} ornaments={false} />
        </group>
        {/* clerestory between the two roofs: wooden posts with lattice panels */}
        <mesh position={[0, wallH + 2.1, 0]} material={M.wall} castShadow>
          <boxGeometry args={[W - 4.5, 2.0, D - 5]} />
        </mesh>
        {[-1, 1].map((sz) =>
          Array.from({ length: 6 }, (_, i) => {
            const x = -(W - 4.5) / 2 + 0.3 + (i * (W - 5.1)) / 5
            return (
              <mesh key={`${sz}${i}`} position={[x, wallH + 2.1, sz * ((D - 5) / 2 + 0.03)]} material={M.lacquer}>
                <boxGeometry args={[0.16, 2.0, 0.06]} />
              </mesh>
            )
          }),
        )}
        {[-1, 1].map((sz) =>
          Array.from({ length: 5 }, (_, i) => {
            const x = -(W - 4.5) / 2 + 0.3 + ((i + 0.5) * (W - 5.1)) / 5
            return (
              <group key={`l${sz}${i}`} position={[x, wallH + 1.75, sz * ((D - 5) / 2 + 0.04)]} rotation={[0, sz < 0 ? Math.PI : 0, 0]}>
                <LatticeLeaf w={1.6} h={1.0} />
              </group>
            )
          }),
        )}
        {/* upper roof */}
        <group position={[0, wallH + 3.0, 0]}>
          <Roof width={W - 1} depth={D - 2.2} height={2.6} lift={1} />
        </group>
        {/* veranda lanterns */}
        {[-5.4, -2.7, 2.7, 5.4].map((x) => (
          <Lantern key={x} position={[x, wallH + 0.1, D / 2 + 0.3]} />
        ))}
        {children}
      </group>
    </group>
  )
}

/** Three-entrance gate (tam quan). */
export function Gate({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* central entrance */}
      {[-1.6, 1.6].map((x) =>
        [-0.9, 0.9].map((z) => <Column key={`${x}${z}`} position={[x, 0, z]} height={3.6} radius={0.2} />),
      )}
      <mesh position={[0, 3.95, 0]} material={M.darkWood} castShadow>
        <boxGeometry args={[3.8, 0.35, 2.2]} />
      </mesh>
      <Plaque text="AN LẠC TỰ" position={[0, 3.3, 0.95]} width={2.2} height={0.55} />
      {/* tie beams and brackets carrying the gate roof */}
      {[-1.6, 1.6].map((x) => (
        <group key={x}>
          <mesh position={[x, 3.55, 0]} material={M.lacquer} castShadow>
            <boxGeometry args={[0.18, 0.24, 2.1]} />
          </mesh>
          <EaveBracket position={[x, 3.7, 0.9]} length={0.9} />
          <EaveBracket position={[x, 3.7, -0.9]} length={0.9} flip />
        </group>
      ))}
      {/* carved grille between the beam and the plaque */}
      <group position={[0, 3.62, 0.92]}>
        <LatticeLeaf w={3} h={0.3} />
      </group>
      <group position={[0, 4.1, 0]}>
        <Roof width={6.2} depth={4} height={1.7} lift={0.7} />
      </group>
      {/* side entrances */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 4, 0, 0]}>
          <mesh position={[s * 0.85, 1.4, 0]} material={M.wall} castShadow receiveShadow>
            <boxGeometry args={[0.7, 2.8, 1.2]} />
          </mesh>
          <mesh position={[0, 2.6, 0]} material={M.wall} castShadow>
            <boxGeometry args={[2.4, 0.8, 1.2]} />
          </mesh>
          <group position={[0, 3.0, 0]}>
            <Roof width={3.6} depth={2.6} height={1.0} lift={0.45} ornaments={false} />
          </group>
        </group>
      ))}
      {/* gate pillars */}
      {[-1, 1].map((s) => (
        <group key={`t${s}`} position={[s * 6.4, 0, 0.3]}>
          <mesh position={[0, 2.3, 0]} material={M.wall} castShadow>
            <boxGeometry args={[0.8, 4.6, 0.8]} />
          </mesh>
          {/* stone base and the pillar's carved couplet */}
          <mesh position={[0, 0.25, 0]} material={M.stonePlain} castShadow>
            <boxGeometry args={[0.95, 0.5, 0.95]} />
          </mesh>
          <VerticalBoard text={s < 0 ? 'NAM MÔ A DI ĐÀ' : 'PHẬT TẠI TÂM TRUNG'} position={[0, 2.6, 0.41]} height={2.4} />
          {/* stacked lotus finial */}
          <mesh position={[0, 4.98, 0]} material={M.tileSolid}>
            <cylinderGeometry args={[0.32, 0.4, 0.16, 8]} />
          </mesh>
          <mesh position={[0, 4.75, 0]} material={M.tileSolid} castShadow>
            <boxGeometry args={[1.0, 0.3, 1.0]} />
          </mesh>
          <mesh position={[0, 5.3, 0]} material={M.gold}>
            <sphereGeometry args={[0.24, 16, 12]} />
          </mesh>
          <mesh position={[0, 5.58, 0]} material={M.gold}>
            <coneGeometry args={[0.08, 0.3, 10]} />
          </mesh>
          <Lantern position={[s * -0.55, 3.8, 0.5]} scale={0.8} />
        </group>
      ))}
    </group>
  )
}

/** Boundary wall around the grounds. */
export function BoundaryWall() {
  const H = 1.6
  const segs: [number, number, number, number][] = [
    // [x, z, length, rotation]
    [-13.6, 17, 13.2, 0],
    [13.6, 17, 13.2, 0],
    [0, -24, 40.4, 0],
    [-20, -3.5, 41, Math.PI / 2],
    [20, -3.5, 41, Math.PI / 2],
  ]
  return (
    <group>
      {segs.map(([x, z, len, r], i) => {
        const bays = Math.max(1, Math.round(len / 3.4))
        return (
          <group key={i} position={[x, 0, z]} rotation={[0, r, 0]}>
            {/* stone footing, plastered wall and a recessed panel in each bay */}
            <mesh position={[0, 0.18, 0]} material={M.stonePlain} castShadow receiveShadow>
              <boxGeometry args={[len, 0.36, 0.5]} />
            </mesh>
            <mesh position={[0, H / 2, 0]} material={M.wall} castShadow receiveShadow>
              <boxGeometry args={[len, H, 0.4]} />
            </mesh>
            {Array.from({ length: bays }, (_, b) => {
              const bx = -len / 2 + ((b + 0.5) * len) / bays
              return (
                <group key={b}>
                  {[-1, 1].map((sd) => (
                    <mesh key={sd} position={[bx, 0.92, sd * 0.205]} material={M.stonePlain}>
                      <boxGeometry args={[len / bays - 1.0, 0.9, 0.02]} />
                    </mesh>
                  ))}
                </group>
              )
            })}
            {/* pillars between bays, each with a little tiled cap */}
            {Array.from({ length: bays + 1 }, (_, b) => {
              const px = -len / 2 + (b * len) / bays
              return (
                <group key={`p${b}`} position={[px, 0, 0]}>
                  <mesh position={[0, (H + 0.3) / 2, 0]} material={M.wall} castShadow>
                    <boxGeometry args={[0.55, H + 0.3, 0.55]} />
                  </mesh>
                  <mesh position={[0, H + 0.38, 0]} material={M.tileSolid} castShadow>
                    <coneGeometry args={[0.48, 0.3, 4, 1]} />
                  </mesh>
                  <mesh position={[0, H + 0.6, 0]} material={M.tileSolid}>
                    <sphereGeometry args={[0.08, 8, 6]} />
                  </mesh>
                </group>
              )
            })}
            {/* tiled coping: a pitched cap with a ridge */}
            {[-1, 1].map((sd) => (
              <mesh key={`c${sd}`} position={[0, H + 0.08, sd * 0.2]} rotation={[sd * -0.45, 0, 0]} material={M.tileSolid} castShadow>
                <boxGeometry args={[len, 0.06, 0.48]} />
              </mesh>
            ))}
            <mesh position={[0, H + 0.2, 0]} rotation={[0, 0, Math.PI / 2]} material={M.tileSolid}>
              <cylinderGeometry args={[0.07, 0.07, len, 8]} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/** Stone lantern (den da) lining the paths. */
export function StoneLantern({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.08, 0]} material={M.stonePlain} castShadow receiveShadow>
        <boxGeometry args={[0.6, 0.16, 0.6]} />
      </mesh>
      <mesh position={[0, 0.55, 0]} material={M.stonePlain} castShadow>
        <cylinderGeometry args={[0.1, 0.13, 0.8, 8]} />
      </mesh>
      <mesh position={[0, 1.0, 0]} material={M.stonePlain} castShadow>
        <boxGeometry args={[0.46, 0.1, 0.46]} />
      </mesh>
      {[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x * 0.17, 1.17, z * 0.17]} material={M.stonePlain}>
          <boxGeometry args={[0.06, 0.24, 0.06]} />
        </mesh>
      ))}
      <mesh position={[0, 1.17, 0]} material={lanternGlowMaterial}>
        <boxGeometry args={[0.22, 0.18, 0.22]} />
      </mesh>
      <mesh position={[0, 1.38, 0]} material={M.stonePlain} castShadow>
        <coneGeometry args={[0.42, 0.24, 4]} />
      </mesh>
      <mesh position={[0, 1.55, 0]} material={M.stonePlain}>
        <sphereGeometry args={[0.07, 8, 6]} />
      </mesh>
    </group>
  )
}
