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
const EYE = new THREE.MeshBasicMaterial({ color: '#3a2a20' })

function robeGeometry(sitting: boolean) {
  const pts = sitting
    ? [[0, 0.2], [0.26, 0.2], [0.27, 0.45], [0.23, 0.75], [0.2, 0.9], [0.12, 0.98], [0, 1]]
    : [[0, 0.04], [0.3, 0.04], [0.28, 0.45], [0.25, 0.85], [0.23, 1.2], [0.2, 1.36], [0.11, 1.45], [0, 1.47]]
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 20)
}

// Geometries shared by every figure (NPCs, the player and the visitors seen online); never disposed.
const G = {
  robe: robeGeometry(false),
  robeSitting: robeGeometry(true),
  legs: new THREE.SphereGeometry(1, 16, 10),
  kasaya: new THREE.CylinderGeometry(0.262, 0.29, 0.22, 20, 1, true),
  foot: new THREE.BoxGeometry(0.1, 0.07, 0.2),
  neck: new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10),
  head: new THREE.SphereGeometry(0.13, 20, 16),
  ear: new THREE.SphereGeometry(0.045, 8, 8),
  eye: new THREE.TorusGeometry(0.018, 0.005, 4, 8, Math.PI),
  hair: new THREE.SphereGeometry(0.13, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
  bun: new THREE.SphereGeometry(0.05, 10, 8),
  tuft: new THREE.SphereGeometry(0.035, 8, 6),
  sleeve: new THREE.CylinderGeometry(0.06, 0.1, 0.55, 10),
  hand: new THREE.SphereGeometry(0.045, 10, 8),
  bead: new THREE.SphereGeometry(0.018, 6, 5),
}

interface Props {
  kind: MonkKind
  sitting?: boolean
  rig: MonkRig
  children?: React.ReactNode
  /** robe material instead of the kind's own (visitors seen online wear different colours) */
  robe?: THREE.Material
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
  { kind, sitting = false, rig, robe, children, rightHand, leftHand, ...rest },
  ref,
) {
  const robeMat = robe ?? ROBE[kind]
  const shoulderY = sitting ? 0.92 : 1.38
  const headY = sitting ? 1.14 : 1.6
  return (
    <group ref={ref} {...rest}>
      <group ref={(g) => { rig.body = g }}>
        <mesh geometry={sitting ? G.robeSitting : G.robe} material={robeMat} castShadow />
        {sitting && (
          // crossed legs under the robe
          <mesh position={[0, 0.13, 0.12]} scale={[0.42, 0.14, 0.3]} geometry={G.legs} material={robeMat} castShadow />
        )}
        {kind === 'abbot' && !sitting && (
          // kasaya draped diagonally over the left shoulder
          <mesh position={[0.02, 1.0, 0]} rotation={[0, 0, 0.55]} geometry={G.kasaya} material={KASAYA} castShadow />
        )}
        {!sitting && (
          <>
            <mesh ref={(m) => { rig.footL = m }} position={[-0.1, 0.04, 0.12]} geometry={G.foot} material={SHOE} />
            <mesh ref={(m) => { rig.footR = m }} position={[0.1, 0.04, 0.12]} geometry={G.foot} material={SHOE} />
          </>
        )}
        <group ref={(g) => { rig.head = g }} position={[0, headY, 0]}>
          <mesh position={[0, -0.1, 0]} geometry={G.neck} material={SKIN} />
          <mesh scale={[1, 1.08, 1]} geometry={G.head} material={SKIN} castShadow />
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.128, -0.01, 0]} scale={[0.4, 1, 0.6]} geometry={G.ear} material={SKIN} />
          ))}
          {/* closed, smiling eyes */}
          {[-1, 1].map((s) => (
            <mesh key={`e${s}`} position={[s * 0.045, 0.01, 0.122]} rotation={[0, 0, Math.PI / 2]} geometry={G.eye} material={EYE} />
          ))}
          {kind === 'visitor' && (
            // hair: a cap over the top and back of the head, with a small bun
            <>
              <mesh position={[0, 0.012, -0.01]} rotation={[-0.35, 0, 0]} scale={[1.06, 1.1, 1.08]} geometry={G.hair} material={TUFT} />
              <mesh position={[0, 0.04, -0.14]} geometry={G.bun} material={TUFT} />
            </>
          )}
          {kind === 'novice' && (
            <mesh position={[0, 0.12, 0.06]} scale={[1, 0.6, 1]} geometry={G.tuft} material={TUFT} />
          )}
        </group>
        {[-1, 1].map((s) => (
          <group key={s} ref={(g) => { if (s < 0) rig.armL = g; else rig.armR = g }} position={[s * 0.22, shoulderY, 0]}>
            {/* wide sleeve hanging from the shoulder pivot */}
            <mesh position={[0, -0.26, 0]} geometry={G.sleeve} material={robeMat} castShadow />
            <mesh position={[0, -0.56, 0]} geometry={G.hand} material={SKIN} />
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
        <mesh key={i} position={p} geometry={G.bead} material={BEADS} />
      ))}
    </>
  )
}
