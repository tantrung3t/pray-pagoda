// Photo-scanned CC0 vegetation and rocks from Poly Haven (see public/models/CREDITS.md).
import { useEffect, useMemo, useRef } from 'react'
import { useGLTF, Clone, Detailed } from '@react-three/drei'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { ktx2Loader } from './pbr'
import { assetUrl } from '../lib/assetUrl'
import { useStore } from '../store'
import { QUALITY } from '../lib/quality'

const url = (name: string) => assetUrl(`models/${name}.glb`)
export const MODELS = ['jacaranda_tree', 'jacaranda_tree_lod1', 'jacaranda_tree_lod2', 'shrub_03', 'shrub_04', 'fern_02', 'boulder_01', 'rock_moss_set_01'] as const
export type ModelName = (typeof MODELS)[number]

/**
 * The tree's lighter LODs carry no textures of their own (see public/models/CREDITS.md): they share
 * the full-detail model's materials, so every LOD shows the same full-resolution leaf atlas and the
 * GPU holds one set of textures and shader programs for all of them.
 */
const SHARES_MATERIALS: Partial<Record<ModelName, ModelName>> = { jacaranda_tree_lod1: 'jacaranda_tree', jacaranda_tree_lod2: 'jacaranda_tree' }

const prepared = new WeakSet<THREE.Object3D>()

/** Loads a model once and tunes its materials for the scene (alpha-tested foliage, shadows). */
function useModel(name: ModelName): THREE.Object3D {
  const gl = useThree((s) => s.gl)
  // the model whose materials this one shares is loaded (and prepared) first; the condition is
  // constant for a component instance (its model name never changes), so the hook order is stable
  const base = SHARES_MATERIALS[name]
  const baseScene = base ? useModel(base) : null
  // textures inside the models are KTX2: hand the glTF loader the shared, GPU-aware KTX2 loader
  const { scene } = useGLTF(url(name), false, true, (l) => l.setKTX2Loader(ktx2Loader(gl) as unknown as Parameters<typeof l.setKTX2Loader>[0]))
  if (!prepared.has(scene)) {
    prepared.add(scene)
    const shared = new Map<string, THREE.Material>()
    baseScene?.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && !Array.isArray(m.material)) shared.set(m.material.name, m.material)
    })
    // anisotropic filtering keeps leaf cards seen at a slant from blurring into a smear
    const anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy())
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      if (baseScene && !Array.isArray(m.material)) {
        const own = m.material
        const mat = shared.get(own.name)
        if (mat) {
          m.material = mat
          own.dispose()
          return
        }
      }
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      for (const mat of mats as THREE.MeshStandardMaterial[]) {
        if (mat.transparent || mat.alphaTest > 0 || /leaves|shrub|fern/i.test(mat.name)) {
          // alpha-tested cut-outs sort correctly and cast leaf-shaped shadows. (Alpha to coverage
          // would soften their edges, but the scene renders into a single-sampled target: SMAA
          // anti-aliases the cut-out edges instead.)
          mat.transparent = false
          mat.alphaTest = 0.45
          mat.depthWrite = true
          mat.side = THREE.DoubleSide
          // thin leaves let light through; brighten them slightly so backlit canopies are not black
          mat.color.multiplyScalar(1.15)
          if (mat.map) {
            mat.map.anisotropy = anisotropy
            mat.map.needsUpdate = true
          }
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
  // full detail up close, lighter versions further away (distances depend on the quality preset)
  const [near, far] = QUALITY[useStore((s) => s.quality)].treeLod
  return (
    <group userData={{ dynamic: true }}>
      <Detailed distances={[0, near, far]} hysteresis={0.05} position={position}>
        <Model name="jacaranda_tree" position={[0, 0, 0]} scale={scale} rotation={seed * 2.39} shadows={shadows} />
        <Model name="jacaranda_tree_lod1" position={[0, 0, 0]} scale={scale} rotation={seed * 2.39} shadows={shadows} />
        <Model name="jacaranda_tree_lod2" position={[0, 0, 0]} scale={scale} rotation={seed * 2.39} shadows={shadows} />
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

/** The meshes of a loaded model with their transforms relative to the model's root. */
function modelParts(scene: THREE.Object3D) {
  scene.updateMatrixWorld(true)
  const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert()
  const parts: { geometry: THREE.BufferGeometry; material: THREE.Material; local: THREE.Matrix4 }[] = []
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && !Array.isArray(m.material)) parts.push({ geometry: m.geometry, material: m.material, local: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld) })
  })
  return parts
}

const placement = (x: number, z: number, rot: number, s: number) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(s, s, s))

/** Instanced copies of every mesh of a model, one batch per group of placements. */
function Instances({ name, matrices, shadows }: { name: ModelName; matrices: THREE.Matrix4[]; shadows: boolean }) {
  const scene = useModel(name)
  const meshes = useMemo(
    () =>
      modelParts(scene).map((p) => {
        const im = new THREE.InstancedMesh(p.geometry, p.material, matrices.length)
        const m = new THREE.Matrix4()
        matrices.forEach((base, i) => im.setMatrixAt(i, m.multiplyMatrices(base, p.local)))
        im.instanceMatrix.needsUpdate = true
        // frustum culling tests the bounds of all instances together
        im.computeBoundingSphere()
        im.receiveShadow = true
        return im
      }),
    [scene, matrices],
  )
  useEffect(() => () => meshes.forEach((m) => m.dispose()), [meshes])
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} castShadow={shadows} />
      ))}
    </>
  )
}

/**
 * Shrubs and ferns planted along the walls, around the pond and under the trees. Drawn instanced:
 * one draw call per model and area of the courtyard (instead of one per plant), while each area can
 * still be culled when it is out of view.
 */
export function Undergrowth({ items }: { items: { name: ModelName; x: number; z: number; s: number }[] }) {
  const batches = useMemo(() => {
    const r = rand(99)
    const out = new Map<string, { name: ModelName; matrices: THREE.Matrix4[] }>()
    for (const it of items) {
      const rot = r() * Math.PI * 2
      const s = it.s * (0.8 + r() * 0.4)
      // areas of 12 x 12 m
      const key = `${it.name}:${Math.floor(it.x / 12)}:${Math.floor(it.z / 12)}`
      let b = out.get(key)
      if (!b) out.set(key, (b = { name: it.name, matrices: [] }))
      b.matrices.push(placement(it.x, it.z, rot, s))
    }
    return [...out.entries()]
  }, [items])
  // on medium and low quality the undergrowth casts no shadow (it is most of the shadow pass's triangles)
  const shadows = QUALITY[useStore((s) => s.quality)].undergrowthShadows
  return (
    <>
      {batches.map(([key, b]) => (
        <Instances key={key} name={b.name} matrices={b.matrices} shadows={shadows} />
      ))}
    </>
  )
}

const LOD_MODELS = ['jacaranda_tree', 'jacaranda_tree_lod1', 'jacaranda_tree_lod2'] as const
/** the model's height in its own units (RealTree scales it to `size`) */
const TREE_HEIGHT = 19.3

/**
 * Trees that cast no shadow (outside the walls and along the river), drawn instanced: for each LOD,
 * one draw call per material for all of them. Every frame each tree is tested against the view
 * frustum and given its LOD from the camera distance, like RealTree's, so the GPU only processes the
 * trees in view at the detail their distance needs.
 */
export function TreeGrove({ trees }: { trees: { position: [number, number, number]; size: number; seed: number }[] }) {
  const lod0 = useModel('jacaranda_tree')
  const lod1 = useModel('jacaranda_tree_lod1')
  const lod2 = useModel('jacaranda_tree_lod2')
  const [near, far] = QUALITY[useStore((s) => s.quality)].treeLod
  const data = useMemo(() => {
    const levels = [lod0, lod1, lod2].map((scene) =>
      modelParts(scene).map((p) => {
        const im = new THREE.InstancedMesh(p.geometry, p.material, trees.length)
        im.count = 0
        // culled per tree below
        im.frustumCulled = false
        im.receiveShadow = true
        return { im, local: p.local }
      }),
    )
    const box = new THREE.Box3().setFromObject(lod0)
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    const placed = trees.map((t) => {
      const scale = t.size / TREE_HEIGHT
      const base = placement(t.position[0], t.position[2], t.seed * 2.39, scale)
      base.setPosition(t.position[0], t.position[1], t.position[2])
      return { base, sphere: sphere.clone().applyMatrix4(base), pos: new THREE.Vector3(...t.position), level: -1 }
    })
    return { levels, placed }
  }, [lod0, lod1, lod2, trees])
  useEffect(() => () => data.levels.flat().forEach((l) => l.im.dispose()), [data])
  const tmp = useMemo(() => ({ frustum: new THREE.Frustum(), pv: new THREE.Matrix4(), m: new THREE.Matrix4() }), [])
  useFrame(({ camera }) => {
    tmp.frustum.setFromProjectionMatrix(tmp.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const counts = [0, 0, 0]
    for (const t of data.placed) {
      if (!tmp.frustum.intersectsSphere(t.sphere)) continue
      const d = t.pos.distanceTo(camera.position)
      // 5% hysteresis (as RealTree's LOD) so a tree on a boundary does not flicker between models
      const h = (lvl: number, dist: number) => (t.level === lvl ? dist * 0.95 : dist)
      let lvl = 0
      if (d >= h(1, near)) lvl = 1
      if (d >= h(2, far)) lvl = 2
      t.level = lvl
      for (const part of data.levels[lvl]) part.im.setMatrixAt(counts[lvl], tmp.m.multiplyMatrices(t.base, part.local))
      counts[lvl]++
    }
    data.levels.forEach((parts, lvl) => {
      for (const part of parts) {
        part.im.count = counts[lvl]
        part.im.visible = counts[lvl] > 0
        part.im.instanceMatrix.needsUpdate = true
      }
    })
  })
  return (
    <>
      {data.levels.flat().map((l, i) => (
        <primitive key={i} object={l.im} />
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
