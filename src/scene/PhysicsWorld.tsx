// Rapier colliders for the pagoda grounds (built from lib/colliders.ts) and for the walking monks.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, CapsuleCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { dynamicObstacles } from '../lib/navigation'
import { floorShapes, obstacleShapes, type Shape } from '../lib/colliders'

function ShapeCollider({ s }: { s: Shape }) {
  return s.kind === 'box' ? (
    <CuboidCollider args={[s.hx, s.hy, s.hz]} position={[s.x, s.y, s.z]} rotation={[0, s.rotY ?? 0, 0]} />
  ) : (
    <CylinderCollider args={[s.hh, s.r]} position={[s.x, s.y, s.z]} />
  )
}

function Statics() {
  const shapes = useMemo(() => [...floorShapes(), ...obstacleShapes()], [])
  return (
    <RigidBody type="fixed" colliders={false}>
      {/* ground (thick, so a slow frame cannot push anything through it) */}
      <CuboidCollider args={[80, 5, 80]} position={[0, -5, 20]} />
      {shapes.map((s, i) => (
        <ShapeCollider key={i} s={s} />
      ))}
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
