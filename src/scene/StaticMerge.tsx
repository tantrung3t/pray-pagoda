import { useLayoutEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { sanitizeNormals } from './geometrySafety'

/**
 * Batches static geometry to cut draw calls: after its children mount, every plain mesh inside
 * (not instanced, not under a group marked `userData.dynamic`) is baked into one merged mesh per
 * material, and the originals are hidden. Hidden originals still receive pointer events, so
 * click handlers keep working. Only wrap content that does not move or change after mounting.
 */
export function StaticMerge({ children }: { children: ReactNode }) {
  const root = useRef<THREE.Group>(null)
  const merged = useRef<THREE.Group>(null)

  useLayoutEffect(() => {
    const g = root.current
    const out = merged.current
    if (!g || !out) return
    g.updateWorldMatrix(true, true)
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert()
    const buckets = new Map<THREE.Material, { geoms: THREE.BufferGeometry[]; cast: boolean; receive: boolean; meshes: THREE.Mesh[] }>()

    const visit = (o: THREE.Object3D) => {
      if (o.userData.dynamic) return
      const m = o as THREE.Mesh
      if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && m.visible) {
        const src = m.geometry
        if (src.attributes.position) {
          let geo = src.index ? src.toNonIndexed() : src.clone()
          // keep a uniform attribute layout so all geometries can be merged
          for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name)
          if (!geo.attributes.normal) geo.computeVertexNormals()
          if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((geo.attributes.position.count) * 2), 2))
          geo.morphAttributes = {}
          geo.clearGroups()
          geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))
          let b = buckets.get(m.material)
          if (!b) buckets.set(m.material, (b = { geoms: [], cast: false, receive: false, meshes: [] }))
          b.geoms.push(geo)
          b.cast ||= m.castShadow
          b.receive ||= m.receiveShadow
          b.meshes.push(m)
          geo = null as unknown as THREE.BufferGeometry
        }
      }
      for (const c of o.children) visit(c)
    }
    visit(g)

    const created: THREE.Mesh[] = []
    for (const [mat, b] of buckets) {
      if (b.geoms.length < 2) continue
      const geo = mergeGeometries(b.geoms, false)
      b.geoms.forEach((x) => x.dispose())
      if (!geo) continue
      // a zero or NaN normal from any source geometry would shade as NaN
      sanitizeNormals(geo)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = b.cast
      mesh.receiveShadow = b.receive
      out.add(mesh)
      created.push(mesh)
      for (const m of b.meshes) m.visible = false
    }
    return () => {
      for (const mesh of created) {
        out.remove(mesh)
        mesh.geometry.dispose()
      }
      for (const b of buckets.values()) for (const m of b.meshes) m.visible = true
    }
  }, [])

  return (
    <>
      <group ref={root}>{children}</group>
      <group ref={merged} />
    </>
  )
}
