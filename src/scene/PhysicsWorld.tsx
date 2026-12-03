// Rapier colliders for the pagoda grounds (built from lib/colliders.ts).
import { useMemo } from 'react'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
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

export function PhysicsWorld() {
  return (
    <>
      {/* the walking monks have no colliders: a kinematic body moving into the visitor's character
          controller shoves the visitor. Player.tsx keeps the visitor out of them and the monks step
          around the visitor (npc/Npcs.tsx), so nobody pushes anybody. */}
      <Statics />
    </>
  )
}
