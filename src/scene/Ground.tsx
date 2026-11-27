import { useMemo } from 'react'
import * as THREE from 'three'
import { M } from './materials'
import { POND } from './LotusPond'
import { riverHolePath } from './River'
import { DOCK } from '../lib/river'
import { onGroundClick } from './groundClick'

export function Ground() {
  const geom = useMemo(() => {
    const shape = new THREE.Shape()
    const S = 200
    shape.moveTo(-S, -S)
    shape.lineTo(S, -S)
    shape.lineTo(S, S)
    shape.lineTo(-S, S)
    shape.closePath()
    const hole = new THREE.Path()
    hole.absellipse(POND.x, -POND.z, POND.rx, POND.rz, 0, Math.PI * 2, false, 0)
    shape.holes.push(hole, riverHolePath())
    const g = new THREE.ShapeGeometry(shape, 48)
    g.rotateX(-Math.PI / 2)
    return g
  }, [])
  const paving = M.courtyard
  const path = M.path

  const onClick = onGroundClick

  return (
    <group>
      {/* grass, with a hole cut out for the pond */}
      <mesh geometry={geom} material={M.grass} receiveShadow onClick={onClick} />
      {/* paved courtyard */}
      <mesh position={[0, 0.02, 4.5]} rotation={[-Math.PI / 2, 0, 0]} material={paving} receiveShadow onClick={onClick}>
        <planeGeometry args={[13, 23]} />
      </mesh>
      {/* approach path outside the gate */}
      <mesh position={[0, 0.02, (17 + DOCK.z - 2.8) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={path} receiveShadow onClick={onClick}>
        <planeGeometry args={[3.6, DOCK.z - 2.8 - 17]} />
      </mesh>
      {/* paths to the pond and the bell tower */}
      <mesh position={[7.0, 0.015, 3]} rotation={[-Math.PI / 2, 0, 0]} material={path} receiveShadow onClick={onClick}>
        <planeGeometry args={[1.4, 2.2]} />
      </mesh>
      <mesh position={[-9.5, 0.015, 2]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} material={path} receiveShadow onClick={onClick}>
        <planeGeometry args={[2.2, 6.5]} />
      </mesh>
    </group>
  )
}
