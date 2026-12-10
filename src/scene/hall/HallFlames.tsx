// Every candle, oil-lamp and incense-tip flame in the main hall: one instanced mesh (one draw call),
// flickering by scaling each instance a little every frame.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { flameMaterial } from './hallMaterials'
import { lathe } from './lathe'

/** A flame: hall-local position and size. */
export type FlameSpot = [x: number, y: number, z: number, size: number]


const flameGeom = lathe([[0.001, 0], [0.012, 0.008], [0.017, 0.022], [0.014, 0.04], [0.007, 0.058], [0.001, 0.075]], 8).translate(0, -0.02, 0)

export function HallFlames({ spots }: { spots: FlameSpot[] }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(flameGeom, flameMaterial, spots.length)
    m.frustumCulled = false
    return m
  }, [spots])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    spots.forEach(([x, y, z, size], i) => {
      const f = 1 + Math.sin(t * 13 + i * 2.1) * 0.12 + Math.sin(t * 7.3 + i) * 0.08
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p.set(x, y, z), tmp.q, tmp.s.set(size, size * f, size)))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  useEffect(() => () => mesh.dispose(), [mesh])
  return <primitive object={mesh} />
}

