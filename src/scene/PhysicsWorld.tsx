// Rapier colliders for the pagoda grounds: ground, buildings, obstacles, water edges and NPCs.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { OBSTACLES, PLAY_AREA, dynamicObstacles } from '../lib/navigation'
import { BELL_TOWER, HALL, POND } from '../lib/layout'
import { DOCK, RIVER, riverZ } from '../lib/river'

const WALL_H = 1.5 // half height of invisible walls

/** Invisible wall segments around the lotus pond (ellipse). */
function pondWalls() {
  const out: { x: number; z: number; len: number; rot: number }[] = []
  const n = 28
  const rx = POND.rx + 0.45
  const rz = POND.rz + 0.45
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2
    const a1 = ((i + 1) / n) * Math.PI * 2
    const x0 = POND.x + Math.cos(a0) * rx, z0 = POND.z + Math.sin(a0) * rz
    const x1 = POND.x + Math.cos(a1) * rx, z1 = POND.z + Math.sin(a1) * rz
    out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, len: Math.hypot(x1 - x0, z1 - z0) + 0.05, rot: -Math.atan2(z1 - z0, x1 - x0) })
  }
  return out
}

/** Invisible walls along the river's near bank (with a gap for the landing) and around the landing. */
function riverWalls() {
  const out: { x: number; z: number; len: number; rot: number }[] = []
  const edge = (x: number) => riverZ(x) - RIVER.width / 2 - 0.2
  for (let x = PLAY_AREA.minX; x < PLAY_AREA.maxX; x += 2) {
    const x1 = x + 2
    if (x1 > DOCK.x - 1.3 && x < DOCK.x + 1.3) continue
    const z0 = edge(x), z1 = edge(x1)
    out.push({ x: (x + x1) / 2, z: (z0 + z1) / 2, len: Math.hypot(2, z1 - z0) + 0.05, rot: -Math.atan2(z1 - z0, 2) })
  }
  return out
}

function Statics() {
  const pond = useMemo(pondWalls, [])
  const river = useMemo(riverWalls, [])
  const stepZ0 = HALL.z + HALL.halfD
  return (
    <RigidBody type="fixed" colliders={false}>
      {/* ground */}
      <CuboidCollider args={[80, 5, 80]} position={[0, -5, 20]} />
      {/* main hall platform and its three front steps */}
      <CuboidCollider args={[HALL.halfW, HALL.floorY / 2, HALL.halfD]} position={[HALL.x, HALL.floorY / 2, HALL.z]} />
      {[0, 1, 2].map((i) => {
        const top = 0.27 * (3 - i)
        return <CuboidCollider key={i} args={[2.5, top / 2, 0.2]} position={[HALL.x, top / 2, stepZ0 + 0.2 + 0.4 * i]} />
      })}
      {/* bell tower plinth: too high to step onto */}
      <CuboidCollider args={[2.3, 0.3, 2.3]} position={[BELL_TOWER.x, 0.3, BELL_TOWER.z]} />
      {/* wooden landing on the river, with rails of water around it */}
      <CuboidCollider args={[1.3, 0.13, 2.5]} position={[DOCK.x, 0.13, DOCK.z - 0.5]} />
      {[-1, 1].map((s) => (
        <CuboidCollider key={s} args={[0.1, WALL_H, 2.2]} position={[DOCK.x + s * 1.4, WALL_H, DOCK.z - 0.2]} />
      ))}
      <CuboidCollider args={[1.5, WALL_H, 0.1]} position={[DOCK.x, WALL_H, DOCK.z + 2.05]} />
      {/* trees, columns, statues, rocks, lanterns */}
      {OBSTACLES.circles.map(([x, z, r], i) => (
        <CylinderCollider key={`c${i}`} args={[1.25, r]} position={[x, 1.25, z]} />
      ))}
      {/* walls */}
      {OBSTACLES.boxes.map(([x0, x1, z0, z1], i) => (
        <CuboidCollider key={`b${i}`} args={[(x1 - x0) / 2, 1.5, (z1 - z0) / 2]} position={[(x0 + x1) / 2, 1.5, (z0 + z1) / 2]} />
      ))}
      {/* water edges */}
      {[...pond, ...river].map((w, i) => (
        <CuboidCollider key={`w${i}`} args={[w.len / 2, WALL_H, 0.1]} position={[w.x, WALL_H, w.z]} rotation={[0, w.rot, 0]} />
      ))}
      {/* edges of the play area */}
      <CuboidCollider args={[0.2, WALL_H, 60]} position={[PLAY_AREA.minX, WALL_H, 20]} />
      <CuboidCollider args={[0.2, WALL_H, 60]} position={[PLAY_AREA.maxX, WALL_H, 20]} />
    </RigidBody>
  )
}

/** Kinematic capsules that follow the walking monks. */
function NpcBody({ id }: { id: string }) {
  const body = useRef<RapierRigidBody>(null)
  useFrame(() => {
    const o = dynamicObstacles.get(id)
    if (o && body.current) body.current.setNextKinematicTranslation({ x: o.x, y: 0, z: o.z })
  })
  const start = dynamicObstacles.get(id) ?? { x: 0, z: -100 }
  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[start.x, 0, start.z]}>
      <CapsuleCollider args={[0.45, 0.3]} position={[0, 0.75, 0]} />
    </RigidBody>
  )
}

export function PhysicsWorld() {
  return (
    <>
      <Statics />
      <NpcBody id="abbot" />
      <NpcBody id="sweeper" />
    </>
  )
}
