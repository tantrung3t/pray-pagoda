import { useMemo } from 'react'
import * as THREE from 'three'
import { createRoofGeometry, type RoofOptions } from './roof'
import { M } from './materials'

/** Curled eave tip (simplified dragon / bodhi-leaf ornament). */
function DaoTip({ position, rotationY }: { position: readonly [number, number, number]; rotationY: number }) {
  return (
    <group position={position as [number, number, number]} rotation={[0, rotationY, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0.18, 0]} castShadow material={M.tileSolid}>
        <torusGeometry args={[0.2, 0.06, 6, 12, Math.PI * 1.2]} />
      </mesh>
    </group>
  )
}

export function Roof({ ornaments = true, ...opts }: RoofOptions & { ornaments?: boolean }) {
  const { geometry, ridgeHalf, corners } = useMemo(() => createRoofGeometry(opts), [opts.width, opts.depth, opts.height, opts.lift, opts.ridge])
  const h = opts.height
  return (
    <group>
      <mesh geometry={geometry} material={M.tile} castShadow receiveShadow />
      {/* ridge */}
      <mesh position={[0, h + 0.12, 0]} castShadow material={M.tileSolid}>
        <boxGeometry args={[ridgeHalf * 2 + 0.4, 0.3, 0.3]} />
      </mesh>
      {ornaments && (
        <>
          {/* "two dragons facing the moon" (simplified): moon pearl in the middle, curled ridge ends */}
          <mesh position={[0, h + 0.55, 0]} material={M.gold} castShadow>
            <sphereGeometry args={[0.22, 16, 12]} />
          </mesh>
          <mesh position={[0, h + 0.3, 0]} material={M.tileSolid}>
            <cylinderGeometry args={[0.06, 0.1, 0.25, 8]} />
          </mesh>
          {[-1, 1].map((sgn) => (
            <mesh key={sgn} position={[sgn * (ridgeHalf + 0.15), h + 0.4, 0]} rotation={[Math.PI / 2, 0, sgn > 0 ? 0 : Math.PI]} material={M.tileSolid} castShadow>
              <torusGeometry args={[0.28, 0.09, 6, 14, Math.PI * 1.3]} />
            </mesh>
          ))}
          {corners.map((c, i) => (
            <DaoTip key={i} position={c} rotationY={Math.atan2(c[0], c[2]) + Math.PI / 2} />
          ))}
        </>
      )}
    </group>
  )
}

export const EAVE_FASCIA = new THREE.MeshStandardMaterial({ color: '#3b2315' })
