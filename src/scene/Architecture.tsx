import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Roof } from './Roof'
import { M, plaqueTexture } from './materials'
import { world } from '../lib/world'
import { onGroundClick } from './groundClick'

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

/** Red lantern that glows at night. */
export function Lantern({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c42a1c', emissive: '#ff3412', emissiveIntensity: 0.2, roughness: 0.6 }), [])
  const seed = useMemo(() => Math.random() * 10, [])
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    mat.emissiveIntensity = 0.15 + world.night * (1.5 + Math.sin(clock.elapsedTime * 3 + seed) * 0.1)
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

/** Wall with door openings. openings: [center x, width] */
function WallWithDoors({ width, height, z, openings, doorHeight }: { width: number; height: number; z: number; openings: [number, number][]; doorHeight: number }) {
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
      {pieces.map((p, i) => (
        <mesh key={i} position={[p.x, height / 2, 0]} material={M.wall} castShadow receiveShadow>
          <boxGeometry args={[p.w, height, 0.3]} />
        </mesh>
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
          {/* door leaves, half open inwards */}
          {[-1, 1].map((s) => (
            <mesh key={`d${s}`} position={[cx + s * (w / 2 - 0.05), doorHeight / 2, -w / 4]} rotation={[0, s * 1.35, 0]} material={M.lacquer}>
              <boxGeometry args={[w / 2, doorHeight - 0.05, 0.06]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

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
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={onGroundClick}>
          <planeGeometry args={[W, D]} />
          <meshStandardMaterial color="#7a3a26" roughness={0.6} />
        </mesh>
        {/* back and side walls */}
        <mesh position={[0, wallH / 2, -D / 2 + 0.15]} material={M.wall} castShadow receiveShadow>
          <boxGeometry args={[W - 1, wallH, 0.3]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * (W / 2 - 0.65), wallH / 2, -0.75]} material={M.wall} castShadow receiveShadow>
            <boxGeometry args={[0.3, wallH, D - 1.5]} />
          </mesh>
        ))}
        <WallWithDoors width={W - 1} height={wallH} z={D / 2 - 1.5} doorHeight={3} openings={[[-4.05, 1.7], [0, 2.4], [4.05, 1.7]]} />
        {/* veranda columns */}
        {colXs.map((x) => (
          <Column key={x} position={[x, 0, D / 2 - 0.3]} height={wallH} />
        ))}
        {/* cross beam */}
        <mesh position={[0, wallH + 0.15, D / 2 - 0.3]} material={M.darkWood} castShadow>
          <boxGeometry args={[W - 1.6, 0.3, 0.3]} />
        </mesh>
        {/* parallel sentence boards on the central columns */}
        {[-1.35, 1.35].map((x) => (
          <mesh key={x} position={[x, 2.3, D / 2 - 0.12]}>
            <planeGeometry args={[0.22, 2.6]} />
            <meshStandardMaterial color="#d2a645" metalness={0.6} roughness={0.4} />
          </mesh>
        ))}
        <Plaque text="ĐẠI HÙNG BẢO ĐIỆN" position={[0, 3.6, D / 2 - 1.32]} width={2.8} height={0.55} />
        {/* lower roof */}
        <group position={[0, wallH + 0.3, 0]}>
          <Roof width={W + 3.4} depth={D + 2.8} height={2.4} lift={1.1} ornaments={false} />
        </group>
        {/* clerestory band between the two roofs */}
        <mesh position={[0, wallH + 2.1, 0]} material={M.wall} castShadow>
          <boxGeometry args={[W - 4.5, 2.0, D - 5]} />
        </mesh>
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
          <mesh position={[0, 4.75, 0]} material={M.tileSolid} castShadow>
            <boxGeometry args={[1.0, 0.3, 1.0]} />
          </mesh>
          <mesh position={[0, 5.15, 0]} material={M.gold}>
            <sphereGeometry args={[0.28, 12, 8]} />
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
      {segs.map(([x, z, len, r], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, r, 0]}>
          <mesh position={[0, H / 2, 0]} material={M.wall} castShadow receiveShadow>
            <boxGeometry args={[len, H, 0.4]} />
          </mesh>
          <mesh position={[0, H + 0.08, 0]} material={M.tileSolid} castShadow>
            <boxGeometry args={[len + 0.2, 0.16, 0.75]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
