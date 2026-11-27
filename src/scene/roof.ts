import * as THREE from 'three'

export interface RoofOptions {
  width: number // theo trục X (tính cả phần mái chìa)
  depth: number // theo trục Z
  height: number
  /** độ cong vút ở 4 góc (đao) */
  lift?: number
  /** tỉ lệ chiều dài bờ nóc */
  ridge?: number
  segments?: number
}

/**
 * Mái chùa Việt kiểu "tàu đao lá mái": mái võng lõm, bốn góc đao cong vút lên.
 * Dựng bằng cách nội suy từ đường viền mép mái (hình chữ nhật) về đường bờ nóc.
 */
export function createRoofGeometry({ width, depth, height, lift = 0.8, ridge = 0.32, segments = 14 }: RoofOptions) {
  const a = width / 2
  const b = depth / 2
  const ra = Math.max(0, a - b) + width * ridge * 0.25
  const cornerR = Math.min(a, b) * 0.9

  // các điểm trên chu vi mép mái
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
      // góc đao vươn ra thêm một chút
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
  return { geometry: g, ridgeHalf: ra, eaveHalf: [a, b] as const, corners: corners.map(([x, z]) => [x * 1.08, lift, z * 1.08] as const) }
}
