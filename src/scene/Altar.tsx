import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { world } from '../lib/world'

function LotusThrone({ radius = 0.9 }: { radius?: number }) {
  const petals = useMemo(() => {
    const out: { pos: [number, number, number]; rot: [number, number, number]; s: number }[] = []
    for (const [ring, n, tilt, y, s] of [
      [radius, 16, 0.9, 0.12, 1],
      [radius * 0.82, 14, 0.55, 0.3, 0.9],
    ] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (ring === radius ? 0 : Math.PI / n)
        out.push({ pos: [Math.cos(a) * ring, y, Math.sin(a) * ring], rot: [0, -a + Math.PI / 2, tilt], s })
      }
    }
    return out
  }, [radius])
  return (
    <group>
      <mesh position={[0, 0.2, 0]} material={M.gold}>
        <cylinderGeometry args={[radius * 0.95, radius * 0.75, 0.4, 24]} />
      </mesh>
      {petals.map((p, i) => (
        <mesh key={i} position={p.pos} rotation={p.rot} scale={[0.16 * p.s, 0.38 * p.s, 0.06]} material={M.gold}>
          <sphereGeometry args={[1, 10, 8]} />
        </mesh>
      ))}
    </group>
  )
}

/** Seated Buddha in lotus position (simplified gilded shapes). */
function Buddha() {
  const halo = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb84a', emissiveIntensity: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }), [])
  useFrame(({ clock }) => {
    halo.emissiveIntensity = 0.5 + world.night * 0.9 + Math.sin(clock.elapsedTime * 0.7) * 0.08
  })
  return (
    <group>
      <LotusThrone />
      <group position={[0, 0.42, 0]}>
        {/* crossed legs */}
        <mesh position={[0, 0.2, 0.05]} scale={[0.95, 0.28, 0.6]} material={M.gold} castShadow>
          <sphereGeometry args={[1, 24, 16]} />
        </mesh>
        {/* body */}
        <mesh position={[0, 0.85, -0.05]} scale={[0.52, 0.72, 0.38]} material={M.gold} castShadow>
          <sphereGeometry args={[1, 24, 16]} />
        </mesh>
        {/* hands in meditation mudra */}
        <mesh position={[0, 0.45, 0.32]} scale={[0.32, 0.1, 0.18]} material={M.gold}>
          <sphereGeometry args={[1, 16, 10]} />
        </mesh>
        {/* head */}
        <mesh position={[0, 1.78, 0]} scale={[0.27, 0.32, 0.27]} material={M.gold} castShadow>
          <sphereGeometry args={[1, 24, 16]} />
        </mesh>
        <mesh position={[0, 2.12, -0.02]} material={M.gold}>
          <sphereGeometry args={[0.13, 14, 10]} />
        </mesh>
        {/* long ears */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.27, 1.72, 0]} scale={[0.04, 0.17, 0.07]} material={M.gold}>
            <sphereGeometry args={[1, 8, 8]} />
          </mesh>
        ))}
        {/* halo */}
        <mesh position={[0, 1.75, -0.45]} material={halo}>
          <ringGeometry args={[0.42, 0.62, 48]} />
        </mesh>
        <mesh position={[0, 1.05, -0.5]} scale={[1, 1.3, 1]} material={halo}>
          <ringGeometry args={[0.85, 0.95, 48]} />
        </mesh>
      </group>
    </group>
  )
}

function Candle({ position }: { position: [number, number, number] }) {
  const flame = useRef<THREE.Mesh>(null)
  const seed = useMemo(() => Math.random() * 100, [])
  useFrame(({ clock }) => {
    if (!flame.current) return
    const t = clock.elapsedTime + seed
    flame.current.scale.set(1, 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3) * 0.08, 1)
  })
  return (
    <group position={position}>
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.045, 0.05, 0.3, 10]} />
        <meshStandardMaterial color="#c8332a" />
      </mesh>
      <mesh ref={flame} position={[0, 0.36, 0]}>
        <coneGeometry args={[0.025, 0.1, 8]} />
        <meshBasicMaterial color={[4, 2.2, 0.8]} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Altar inside the main hall, in the hall floor's local coordinates. */
export function Altar({ position }: { position: [number, number, number] }) {
  const light = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    if (light.current) light.current.intensity = 9 + Math.sin(clock.elapsedTime * 9) * 0.6 + world.night * 6
  })
  return (
    <group position={position}>
      {/* altar base */}
      <mesh position={[0, 0.55, -0.3]} material={M.lacquer} castShadow receiveShadow>
        <boxGeometry args={[3.4, 1.1, 2.2]} />
      </mesh>
      <mesh position={[0, 1.12, -0.3]} material={M.gold}>
        <boxGeometry args={[3.5, 0.06, 2.3]} />
      </mesh>
      <group position={[0, 1.15, -0.5]}>
        <Buddha />
      </group>
      {/* offering table in front */}
      <group position={[0, 0, 1.6]}>
        <mesh position={[0, 0.45, 0]} material={M.lacquer} castShadow>
          <boxGeometry args={[2.6, 0.9, 0.8]} />
        </mesh>
        <mesh position={[0, 0.92, 0]} material={M.gold}>
          <boxGeometry args={[2.7, 0.05, 0.9]} />
        </mesh>
        <Candle position={[-1, 0.95, 0]} />
        <Candle position={[1, 0.95, 0]} />
        {/* small incense bowl */}
        <mesh position={[0, 1.05, 0]} material={M.bronze}>
          <cylinderGeometry args={[0.16, 0.12, 0.2, 16]} />
        </mesh>
        {/* five-fruit trays */}
        {[-0.55, 0.55].map((x) => (
          <group key={x} position={[x, 0.95, 0.05]}>
            <mesh material={M.gold}>
              <cylinderGeometry args={[0.22, 0.12, 0.08, 16]} />
            </mesh>
            {[[0, 0.11, 0, '#e9a21f'], [0.09, 0.1, 0.05, '#7cb342'], [-0.09, 0.1, 0.04, '#d84315'], [0, 0.1, -0.09, '#fdd835'], [0, 0.2, 0, '#8bc34a']].map(([px, py, pz, c], i) => (
              <mesh key={i} position={[px as number, py as number, pz as number]}>
                <sphereGeometry args={[0.07, 10, 8]} />
                <meshStandardMaterial color={c as string} roughness={0.5} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <pointLight ref={light} position={[0, 2.2, 2.4]} color="#ffb060" distance={9} decay={1.6} />
    </group>
  )
}
