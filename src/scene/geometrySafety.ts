// Checks and repairs vertex normals. computeVertexNormals() leaves a zero normal on a vertex whose
// triangles are all degenerate (tapered tubes ending in a point, collapsed hip lines), and normalising
// a zero vector in a shader gives NaN, which some GPUs show as white or black pixels.
import * as THREE from 'three'

const a = new THREE.Vector3()
const b = new THREE.Vector3()
const c = new THREE.Vector3()
const n = new THREE.Vector3()

const valid = (x: number, y: number, z: number) => Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && x * x + y * y + z * z > 1e-12

/**
 * Replaces every zero-length or non-finite normal with the normal of one of its triangles (or
 * straight up when that triangle is degenerate too) and renormalises the rest. Returns how many
 * normals were repaired.
 */
export function sanitizeNormals(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position as THREE.BufferAttribute | undefined
  const nor = geo.attributes.normal as THREE.BufferAttribute | undefined
  if (!pos || !nor) return 0
  // the first triangle that uses each vertex
  const index = geo.index
  const triCount = index ? index.count / 3 : pos.count / 3
  const vertexOf = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k)
  let firstTri: Int32Array | null = null
  let repaired = 0
  for (let i = 0; i < nor.count; i++) {
    const x = nor.getX(i), y = nor.getY(i), z = nor.getZ(i)
    if (valid(x, y, z)) {
      const l = Math.hypot(x, y, z)
      if (Math.abs(l - 1) > 1e-3) nor.setXYZ(i, x / l, y / l, z / l)
      continue
    }
    if (!firstTri) {
      firstTri = new Int32Array(pos.count).fill(-1)
      for (let t = 0; t < triCount; t++) for (let k = 0; k < 3; k++) {
        const v = vertexOf(t, k)
        if (firstTri[v] < 0) firstTri[v] = t
      }
    }
    n.set(0, 1, 0)
    const t = firstTri[i]
    if (t >= 0) {
      a.fromBufferAttribute(pos, vertexOf(t, 0))
      b.fromBufferAttribute(pos, vertexOf(t, 1))
      c.fromBufferAttribute(pos, vertexOf(t, 2))
      b.sub(a)
      c.sub(a)
      b.cross(c)
      if (valid(b.x, b.y, b.z)) n.copy(b).normalize()
    }
    nor.setXYZ(i, n.x, n.y, n.z)
    repaired++
  }
  if (repaired) nor.needsUpdate = true
  return repaired
}

export interface GeometryIssue {
  mesh: string
  vertices: number
  badNormals: number
  badPositions: number
  badUvs: number
}

/** Development aid: lists every mesh whose geometry has invalid normals, positions or UVs. */
export function scanScene(root: THREE.Object3D): GeometryIssue[] {
  const out: GeometryIssue[] = []
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.geometry) return
    const g = m.geometry
    const pos = g.attributes.position
    const nor = g.attributes.normal
    const uv = g.attributes.uv
    let badN = 0, badP = 0, badU = 0
    if (pos) for (let i = 0; i < pos.count; i++) if (![pos.getX(i), pos.getY(i), pos.getZ(i)].every(Number.isFinite)) badP++
    if (nor) for (let i = 0; i < nor.count; i++) if (!valid(nor.getX(i), nor.getY(i), nor.getZ(i))) badN++
    if (uv) for (let i = 0; i < uv.count; i++) if (!Number.isFinite(uv.getX(i)) || !Number.isFinite(uv.getY(i))) badU++
    if (badN || badP || badU) {
      const path: string[] = []
      for (let p: THREE.Object3D | null = m; p && path.length < 4; p = p.parent) path.push(p.name || p.type)
      out.push({ mesh: path.join(' < '), vertices: pos?.count ?? 0, badNormals: badN, badPositions: badP, badUvs: badU })
    }
  })
  return out
}
