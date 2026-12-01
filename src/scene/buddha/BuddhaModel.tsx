import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { useThree, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { assetUrl } from '../../lib/assetUrl'

const URL = assetUrl('models/buddha.glb')
useGLTF.preload(URL)

/**
 * The bronze Buddha statue (user-supplied model). Scaled so that it is `height` metres tall,
 * centred on x/z and standing on y = 0.
 */
export function BuddhaModel({ height = 1.8, ...props }: { height?: number } & ThreeElements['group']) {
  const { scene } = useGLTF(URL)
  const gl = useThree((s) => s.gl)
  const { object, scale, offset } = useMemo(() => {
    const object = scene.clone(true)
    const box = new THREE.Box3().setFromObject(object)
    const size = box.getSize(new THREE.Vector3())
    // a small studio environment gives the bronze something to reflect even indoors
    const pm = new THREE.PMREMGenerator(gl)
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture
    pm.dispose()
    object.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = true
      m.receiveShadow = true
      const mat = (m.material as THREE.MeshStandardMaterial).clone()
      mat.envMap = env
      mat.envMapIntensity = 0.8
      m.material = mat
    })
    const scale = height / size.y
    const center = box.getCenter(new THREE.Vector3())
    return { object, scale, offset: new THREE.Vector3(-center.x, -box.min.y, -center.z) }
  }, [scene, gl, height])
  return (
    <group {...props}>
      <group scale={scale}>
        <primitive object={object} position={offset} />
      </group>
    </group>
  )
}
