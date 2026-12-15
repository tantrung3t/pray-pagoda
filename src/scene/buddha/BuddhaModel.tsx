import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame, useThree, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { studioEnvironment } from './studioEnv'
import { assetUrl } from '../../lib/assetUrl'
import { world } from '../../lib/world'
import { useStore } from '../../store'

const URL = assetUrl('models/buddha.glb')
useGLTF.preload(URL)

/**
 * A bronze statue model (user-supplied, meshopt-compressed GLB). Scaled so that it is `height` metres
 * tall, centred on x/z and standing on y = 0. Its materials are cloned and given the small studio
 * environment, so the patinated bronze has something to reflect even indoors. `nightDim` turns that
 * reflection down at night by the given fraction, like the hall's gilding (HallEnv), since the studio
 * environment does not darken with the sky; the dark patina keeps more of it than the bright gold
 * does, or it would turn into a black silhouette by candlelight.
 */
export function StatueModel({ url, height, nightDim = 0, ...props }: { url: string; height: number; nightDim?: number } & ThreeElements['group']) {
  const { scene } = useGLTF(url)
  const gl = useThree((s) => s.gl)
  const { object, scale, offset, materials } = useMemo(() => {
    const object = scene.clone(true)
    const box = new THREE.Box3().setFromObject(object)
    const size = box.getSize(new THREE.Vector3())
    const env = studioEnvironment(gl)
    const materials: THREE.MeshStandardMaterial[] = []
    object.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = true
      m.receiveShadow = true
      const mat = (m.material as THREE.MeshStandardMaterial).clone()
      mat.envMap = env
      mat.envMapIntensity = 0.8
      m.material = mat
      materials.push(mat)
    })
    const scale = height / size.y
    const center = box.getCenter(new THREE.Vector3())
    return { object, scale, offset: new THREE.Vector3(-center.x, -box.min.y, -center.z), materials }
  }, [scene, gl, height])
  // the clones are this statue's own (e.g. replaced when the quality setting swaps the Quan Am model);
  // their textures belong to the cached glTF and stay
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  useFrame(() => {
    if (!nightDim) return
    const k = 0.8 * (1 - world.night * nightDim)
    for (const m of materials) m.envMapIntensity = k
  })
  return (
    // dynamic: kept out of StaticMerge, which would drop the vertex colours
    <group {...props} userData={{ dynamic: true }}>
      <group scale={scale}>
        <primitive object={object} position={offset} />
      </group>
    </group>
  )
}

/** The bronze Buddha statue on the main altar (the project owner's model). */
export function BuddhaModel({ height = 1.8, ...props }: { height?: number } & ThreeElements['group']) {
  return <StatueModel url={URL} height={height} {...props} />
}

const QUAN_AM = assetUrl('models/quan_am.glb')
const QUAN_AM_LITE = assetUrl('models/quan_am_lod1.glb')

/**
 * The bronze Quan Am (Avalokitesvara) statue of the left side altar, standing on y = 0. Phones
 * (medium and low quality) load a copy simplified to half the triangles, which is also half the download.
 */
export function QuanAmModel({ height = 1.3, ...props }: { height?: number } & ThreeElements['group']) {
  const lite = useStore((s) => s.quality) !== 'high'
  return <StatueModel url={lite ? QUAN_AM_LITE : QUAN_AM} height={height} nightDim={0.45} {...props} />
}
