import { forwardRef, useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeElements } from '@react-three/fiber'

export type MonkKind = 'novice' | 'abbot' | 'visitor'

/** Handles to the animatable parts of a monk figure. */
export interface MonkRig {
  body: THREE.Group | null
  head: THREE.Group | null
  armL: THREE.Group | null
  armR: THREE.Group | null
  footL: THREE.Mesh | null
  footR: THREE.Mesh | null
}

export const newRig = (): MonkRig => ({ body: null, head: null, armL: null, armR: null, footL: null, footR: null })

const SKIN = new THREE.MeshStandardMaterial({ color: '#e2b48a', roughness: 0.7 })
const SHOE = new THREE.MeshStandardMaterial({ color: '#2b2520', roughness: 0.9 })
const TUFT = new THREE.MeshStandardMaterial({ color: '#1d1a18', roughness: 1 })
const ROBE: Record<MonkKind, THREE.MeshStandardMaterial> = {
  novice: new THREE.MeshStandardMaterial({ color: '#8d7b66', roughness: 0.95 }), // brown-grey robe
  abbot: new THREE.MeshStandardMaterial({ color: '#c58b2a', roughness: 0.85 }), // saffron robe
  visitor: new THREE.MeshStandardMaterial({ color: '#5f7a9c', roughness: 0.9 }), // lay Buddhist's grey-blue robe (ao trang lam)
}
const KASAYA = new THREE.MeshStandardMaterial({ color: '#a8461f', roughness: 0.85 })
const BEADS = new THREE.MeshStandardMaterial({ color: '#4a2a18', roughness: 0.5 })

function robeGeometry(sitting: boolean) {
  const pts = sitting
    ? [[0, 0.2], [0.26, 0.2], [0.27, 0.45], [0.23, 0.75], [0.2, 0.9], [0.12, 0.98], [0, 1]]
    : [[0, 0.04], [0.3, 0.04], [0.28, 0.45], [0.25, 0.85], [0.23, 1.2], [0.2, 1.36], [0.11, 1.45], [0, 1.47]]
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 20)
}

interface Props {
  kind: MonkKind
  sitting?: boolean
  rig: MonkRig
  children?: React.ReactNode
  /** extra objects attached to the right hand (broom, book...) */
  rightHand?: React.ReactNode
  leftHand?: React.ReactNode
}

/**
 * A stylized Vietnamese monk, modelled at adult size (~1.7 m) and scaled by the caller.
 * Novices (chu tieu) have a shaved head with a small front tuft; the abbot wears a kasaya sash
 * and carries prayer beads.
 */
export const Monk = forwardRef<THREE.Group, Props & ThreeElements['group']>(function Monk(
  { kind, sitting = false, rig, children, rightHand, leftHand, ...rest },
  ref,
) {
  const robe = useMemo(() => robeGeometry(sitting), [sitting])
  const shoulderY = sitting ? 0.92 : 1.38
  const headY = sitting ? 1.14 : 1.6
  return (
    <group ref={ref} {...rest}>
      <group ref={(g) => { rig.body = g }}>
        <mesh geometry={robe} material={ROBE[kind]} castShadow />
        {sitting && (
          // crossed legs under the robe
          <mesh position={[0, 0.13, 0.12]} scale={[0.42, 0.14, 0.3]} material={ROBE[kind]} castShadow>
            <sphereGeometry args={[1, 16, 10]} />
          </mesh>
        )}
        {kind === 'abbot' && !sitting && (
          // kasaya draped diagonally over the left shoulder
          <mesh position={[0.02, 1.0, 0]} rotation={[0, 0, 0.55]} scale={[1, 1, 1]} material={KASAYA} castShadow>
            <cylinderGeometry args={[0.262, 0.29, 0.22, 20, 1, true]} />
          </mesh>
        )}
        {!sitting && (
          <>
            <mesh ref={(m) => { rig.footL = m }} position={[-0.1, 0.04, 0.12]} material={SHOE}>
              <boxGeometry args={[0.1, 0.07, 0.2]} />
            </mesh>
            <mesh ref={(m) => { rig.footR = m }} position={[0.1, 0.04, 0.12]} material={SHOE}>
              <boxGeometry args={[0.1, 0.07, 0.2]} />
            </mesh>
          </>
        )}
        <group ref={(g) => { rig.head = g }} position={[0, headY, 0]}>
          <mesh position={[0, -0.1, 0]} material={SKIN}>
            <cylinderGeometry args={[0.05, 0.06, 0.1, 10]} />
          </mesh>
          <mesh scale={[1, 1.08, 1]} material={SKIN} castShadow>
            <sphereGeometry args={[0.13, 20, 16]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.128, -0.01, 0]} scale={[0.4, 1, 0.6]} material={SKIN}>
              <sphereGeometry args={[0.045, 8, 8]} />
            </mesh>
          ))}
          {/* closed, smiling eyes */}
          {[-1, 1].map((s) => (
            <mesh key={`e${s}`} position={[s * 0.045, 0.01, 0.122]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.018, 0.005, 4, 8, Math.PI]} />
              <meshBasicMaterial color="#3a2a20" />
            </mesh>
          ))}
          {kind === 'visitor' && (
            // hair: a cap over the top and back of the head, with a small bun
            <>
              <mesh position={[0, 0.012, -0.01]} rotation={[-0.35, 0, 0]} scale={[1.06, 1.1, 1.08]} material={TUFT}>
                <sphereGeometry args={[0.13, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
              </mesh>
              <mesh position={[0, 0.04, -0.14]} material={TUFT}>
                <sphereGeometry args={[0.05, 10, 8]} />
              </mesh>
            </>
          )}
          {kind === 'novice' && (
            <mesh position={[0, 0.12, 0.06]} scale={[1, 0.6, 1]} material={TUFT}>
              <sphereGeometry args={[0.035, 8, 6]} />
            </mesh>
          )}
        </group>
        {[-1, 1].map((s) => (
          <group key={s} ref={(g) => { if (s < 0) rig.armL = g; else rig.armR = g }} position={[s * 0.22, shoulderY, 0]}>
            {/* wide sleeve hanging from the shoulder pivot */}
            <mesh position={[0, -0.26, 0]} material={ROBE[kind]} castShadow>
              <cylinderGeometry args={[0.06, 0.1, 0.55, 10]} />
            </mesh>
            <mesh position={[0, -0.56, 0]} material={SKIN}>
              <sphereGeometry args={[0.045, 10, 8]} />
            </mesh>
            <group position={[0, -0.56, 0]}>{s > 0 ? rightHand : leftHand}</group>
          </group>
        ))}
        {kind === 'abbot' && !sitting && <PrayerBeads />}
        {children}
      </group>
    </group>
  )
})

/** Mala (prayer beads) hanging around the neck. */
function PrayerBeads() {
  const beads = useMemo(() => {
    const out: [number, number, number][] = []
    const n = 26
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      out.push([Math.sin(a) * 0.2, 1.4 - (1 - Math.cos(a)) * 0.13, Math.cos(a) * 0.17 + 0.04])
    }
    return out
  }, [])
  return (
    <>
      {beads.map((p, i) => (
        <mesh key={i} position={p} material={BEADS}>
          <sphereGeometry args={[0.018, 6, 5]} />
        </mesh>
      ))}
    </>
  )
}
