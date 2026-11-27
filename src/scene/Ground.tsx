import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { M } from './materials'
import { POND } from './LotusPond'
import { riverHolePath } from './River'
import { DOCK } from '../lib/river'
import { useStore } from '../store'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export function Ground() {
  const walk = useStore((s) => s.walk)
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
    // UVs in meters so the grass texture tiles evenly
    const uv = g.attributes.uv as THREE.BufferAttribute
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 5, pos.getZ(i) / 5)
    return g
  }, [])
  const paving = useMemo(() => {
    const m = M.stone.clone()
    m.map = M.stone.map!.clone()
    m.map.repeat.set(4, 8)
    m.map.needsUpdate = true
    return m
  }, [])
  const path = useMemo(() => {
    const m = M.stone.clone()
    m.map = M.stone.map!.clone()
    m.map.repeat.set(1.5, 6)
    m.map.needsUpdate = true
    return m
  }, [])

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return // user is dragging the camera
    e.stopPropagation()
    const p = e.point
    const inside = p.z < 17
    walk([inside ? clamp(p.x, -18.5, 18.5) : clamp(p.x, -40, 40), 0, inside ? clamp(p.z, -21, 16) : clamp(p.z, 17.5, DOCK.z + 1.5)])
  }

  return (
    <group>
      {/* grass, with a hole cut out for the pond */}
      <mesh geometry={geom} receiveShadow onClick={onClick}>
        <meshStandardMaterial map={M.grass.map!} roughness={1} />
      </mesh>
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
