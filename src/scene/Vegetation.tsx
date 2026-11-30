// Photo-scanned CC0 vegetation and rocks from Poly Haven (see public/models/CREDITS.md).
import { useMemo } from 'react'
import { useGLTF, Clone, Detailed } from '@react-three/drei'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { ktx2Loader } from './pbr'

const url = (name: string) => `${import.meta.env.BASE_URL}models/${name}.glb`
export const MODELS = ['jacaranda_tree', 'jacaranda_tree_lod1', 'shrub_03', 'shrub_04', 'fern_02', 'boulder_01', 'rock_moss_set_01'] as const
export type ModelName = (typeof MODELS)[number]

const prepared = new WeakSet<THREE.Object3D>()

/** Loads a model once and tunes its materials for the scene (alpha-tested foliage, shadows). */
function useModel(name: ModelName) {
  const gl = useThree((s) => s.gl)
  // textures inside the models are KTX2: hand the glTF loader the shared, GPU-aware KTX2 loader
  const { scene } = useGLTF(url(name), false, true, (l) => l.setKTX2Loader(ktx2Loader(gl) as unknown as Parameters<typeof l.setKTX2Loader>[0]))
  if (!prepared.has(scene)) {
    prepared.add(scene)
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      for (const mat of mats as THREE.MeshStandardMaterial[]) {
        if (mat.transparent || mat.alphaTest > 0 || /leaves|shrub|fern/i.test(mat.name)) {
          // alpha-tested cut-outs sort correctly and cast leaf-shaped shadows
          mat.transparent = false
          mat.alphaTest = 0.45
          mat.depthWrite = true
          mat.side = THREE.DoubleSide
          // thin leaves let light through; brighten them so backlit canopies are not black
          mat.color.multiplyScalar(1.35)
          mat.envMapIntensity = 1.8
        }
      }
    })
  }
  return scene
}

type Placement = { position: [number, number, number]; scale?: number; rotation?: number }

export function Model({ name, position, scale = 1, rotation = 0, shadows = true }: { name: ModelName; shadows?: boolean } & Placement) {
  const scene = useModel(name)
  return <Clone object={scene} position={position} scale={scale} rotation={[0, rotation, 0]} castShadow={shadows} receiveShadow />
}

/** A large tree; `size` is roughly its height in metres. */
export function RealTree({ position, size = 9, seed = 1, shadows = true }: { position: [number, number, number]; size?: number; seed?: number; shadows?: boolean }) {
  const scale = size / 19.3
  // full detail up close, a lighter version (fewer leaf cards and branches) further away
  return (
    <group userData={{ dynamic: true }}>
      <Detailed distances={[0, 30]} position={position}>
        <Model name="jacaranda_tree" position={[0, 0, 0]} scale={scale} rotation={seed * 2.39} shadows={shadows} />
        <Model name="jacaranda_tree_lod1" position={[0, 0, 0]} scale={scale} rotation={seed * 2.39} shadows={shadows} />
      </Detailed>
    </group>
  )
}

function rand(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/** Shrubs and ferns planted along the walls, around the pond and under the trees. */
export function Undergrowth({ items }: { items: { name: ModelName; x: number; z: number; s: number }[] }) {
  const placed = useMemo(() => {
    const r = rand(99)
    return items.map((it) => ({ ...it, rot: r() * Math.PI * 2, s: it.s * (0.8 + r() * 0.4) }))
  }, [items])
  return (
    <>
      {placed.map((p, i) => (
        <Model key={i} name={p.name} position={[p.x, 0, p.z]} scale={p.s} rotation={p.rot} />
      ))}
    </>
  )
}

/** Irregular rock: a displaced icosphere, used for the pond rim and scattered stones. */
export function rockGeometry(seed = 1, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const p = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const r = rand(seed * 7919 + 1)
  const bumps = Array.from({ length: 6 }, () => [new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.12 + r() * 0.2] as const)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    let k = 1
    for (const [d, a] of bumps) k += Math.max(0, v.dot(d)) ** 3 * a
    k += (Math.sin(v.x * 7.1 + seed) * Math.sin(v.y * 6.3) * Math.sin(v.z * 8.7)) * 0.05
    // flatter underside so rocks sit on the ground
    if (v.y < 0) v.y *= 0.6
    v.multiplyScalar(k)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}
