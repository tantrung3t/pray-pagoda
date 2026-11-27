import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { BuddhaStatue, VARIANTS, type StatueVariant } from './buddha/BuddhaStatue'

/** Statue shown on the altar; `?statue=` overrides it for previews. */
function statueVariant(): StatueVariant {
  const q = new URLSearchParams(location.search).get('statue')
  return q && q in VARIANTS ? (q as StatueVariant) : 'stone'
}
import { world } from '../lib/world'

function Candle({ position }: { position: [number, number, number] }) {
  const flame = useRef<THREE.Mesh>(null)
  const seed = useMemo(() => Math.random() * 100, [])
  useFrame(({ clock }) => {
    if (!flame.current) return
    const t = clock.elapsedTime + seed
    flame.current.scale.set(1, 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3) * 0.08, 1)
  })
  return (
    <group position={position} userData={{ dynamic: true }}>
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
      <BuddhaStatue variant={statueVariant()} position={[0, 1.15 + 0.85 * 0.8, -0.55]} scale={0.8} />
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
