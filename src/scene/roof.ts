import * as THREE from 'three'
import { sanitizeNormals } from './geometrySafety'

export interface RoofOptions {
  width: number // along X, including the overhang
  depth: number // along Z
  height: number
  /** upward lift of the four corners */
  lift?: number
  /** relative ridge length */
  ridge?: number
  segments?: number
}

/**
 * Vietnamese pagoda roof: concave slopes with sharply upturned corners.
 * Built by interpolating from the rectangular eave outline up to the ridge line.
 */
export function createRoofGeometry({ width, depth, height, lift = 0.8, ridge = 0.32, segments = 14 }: RoofOptions) {
  const a = width / 2
  const b = depth / 2
  const ra = Math.max(0, a - b) + width * ridge * 0.25
  const cornerR = Math.min(a, b) * 0.9

  // points along the eave perimeter
  const corners: [number, number][] = [[-a, -b], [a, -b], [a, b], [-a, b]]
  const perim: { x: number; z: number; corner: number; s: number }[] = []
  let s = 0
  for (let e = 0; e < 4; e++) {
    const [x0, z0] = corners[e]
    const [x1, z1] = corners[(e + 1) % 4]
    const len = Math.hypot(x1 - x0, z1 - z0)
    const n = Math.max(6, Math.round(len * 2.2))
    for (let i = 0; i < n; i++) {
      const t = i / n
      const dist = Math.min(t, 1 - t) * len
      const k = Math.max(0, 1 - dist / cornerR)
      perim.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, corner: k * k * (3 - 2 * k), s: s + t * len })
    }
    s += len
  }
  const [cx, cz] = corners[0]
  perim.push({ x: cx, z: cz, corner: 1, s })

  const cols = perim.length
  const rows = segments + 1
  const pos: number[] = []
  const uv: number[] = []
  for (let r = 0; r < rows; r++) {
    const v = r / segments
    for (const p of perim) {
      const rx = Math.min(ra, Math.max(-ra, p.x))
      const x = p.x + (rx - p.x) * v
      const z = p.z + (0 - p.z) * v
      const y = height * Math.pow(v, 1.7) + lift * p.corner * Math.pow(1 - v, 2.6)
      // corners flare out slightly
      const flare = 1 + 0.08 * p.corner * Math.pow(1 - v, 3)
      pos.push(x * flare, y, z * flare)
      uv.push(p.s * 1.6, v * Math.hypot(b, height) * 2.2)
    }
  }
  const idx: number[] = []
  for (let r = 0; r < segments; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i0 = r * cols + c
      const i1 = i0 + 1
      const i2 = i0 + cols
      const i3 = i2 + 1
      idx.push(i0, i2, i1, i1, i2, i3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // the ridge row collapses onto a line, leaving vertices whose triangles are all degenerate
  sanitizeNormals(g)

  // columns that run exactly through the four corners: the hip lines
  const cornerCols: number[] = []
  perim.forEach((p, i) => {
    if (i < cols - 1 && corners.some(([x, z]) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.z - z) < 1e-6)) cornerCols.push(i)
  })
  const point = (r: number, c: number) => new THREE.Vector3(pos[(r * cols + c) * 3], pos[(r * cols + c) * 3 + 1], pos[(r * cols + c) * 3 + 2])
  return {
    geometry: g,
    ridgeHalf: ra,
    eaveHalf: [a, b] as const,
    corners: corners.map(([x, z]) => [x * 1.08, lift, z * 1.08] as const),
    rows,
    cols,
    cornerCols,
    perimeterLength: s,
    point,
    /** distance along the eave of each column, in metres */
    colS: perim.map((p) => p.s),
  }
}

export type RoofShape = ReturnType<typeof createRoofGeometry>
