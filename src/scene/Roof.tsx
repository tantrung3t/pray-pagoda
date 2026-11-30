import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createRoofGeometry, type RoofOptions, type RoofShape } from './roof'
import { M } from './materials'
import { sanitizeNormals } from './geometrySafety'

const THICK = 0.16 // roof thickness at the eaves
const UP = new THREE.Vector3(0, 1, 0)

/** Non-indexed copy with only position, normal and an (unused) uv, so geometries can be merged. */
function prep(g: THREE.BufferGeometry) {
  const out = g.index ? g.toNonIndexed() : g
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal'].includes(name)) out.deleteAttribute(name)
  if (!out.attributes.normal) out.computeVertexNormals()
  sanitizeNormals(out)
  out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2))
  return out
}

const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map(prep))

/** Tube along a curve whose radius tapers from r0 to r1. */
function taperedTube(points: THREE.Vector3[], r0: number, r1: number, radial = 6, segs = 32) {
  const curve = new THREE.CatmullRomCurve3(points)
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false)
  const p = g.attributes.position as THREE.BufferAttribute
  const ring = radial + 1
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const c = curve.getPointAt(t)
    const r = r0 + (r1 - r0) * t
    for (let j = 0; j < ring; j++) {
      const k = i * ring + j
      p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r)
    }
  }
  g.computeVertexNormals()
  return g
}

/** Underside boards, the fascia along the eaves and the rafters beneath. */
function undersideGeometry(shape: RoofShape) {
  const { rows, cols, point } = shape
  // underside sheet: the roof surface lowered by the thickness, faces flipped
  const pos: number[] = []
  const idx: number[] = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const q = point(r, c)
    pos.push(q.x, q.y - THICK * (1 - (r / (rows - 1)) * 0.6), q.z)
  }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    const i0 = r * cols + c, i1 = i0 + 1, i2 = i0 + cols, i3 = i2 + 1
    idx.push(i0, i1, i2, i1, i3, i2)
  }
  const sheet = new THREE.BufferGeometry()
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  sheet.setIndex(idx)
  // fascia: a vertical band closing the gap between top and underside along the eave
  const fp: number[] = []
  const fi: number[] = []
  for (let c = 0; c < cols; c++) {
    const q = point(0, c)
    fp.push(q.x, q.y + 0.02, q.z, q.x, q.y - THICK - 0.02, q.z)
    if (c > 0) {
      const k = (c - 1) * 2
      fi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const fascia = new THREE.BufferGeometry()
  fascia.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3))
  fascia.setIndex(fi)
  // rafters: thin bars under the eaves, following the curve for the first third of the slope
  const rafters: THREE.BufferGeometry[] = []
  const reach = Math.max(2, Math.round((rows - 1) * 0.4))
  for (let c = 0; c < cols - 1; c += 2) {
    const pts = Array.from({ length: reach }, (_, r) => {
      const q = point(r, c)
      return new THREE.Vector3(q.x, q.y - THICK * (1 - (r / (rows - 1)) * 0.6) - 0.035, q.z)
    })
    rafters.push(taperedTube(pts, 0.035, 0.035, 4, 8))
  }
  sheet.computeVertexNormals()
  fascia.computeVertexNormals()
  return { wood: merge([sheet, ...rafters]), fascia: prep(fascia) }
}

/** Rows of round "ong" tiles running down the slope, with their end caps along the eave. */
function tileRibsGeometry(shape: RoofShape, spacing = 0.34) {
  const { rows, cols, point, colS } = shape
  const parts: THREE.BufferGeometry[] = []
  let next = 0
  const skip = new Set(shape.cornerCols)
  for (let c = 0; c < cols - 1; c++) {
    if (colS[c] < next || skip.has(c)) continue
    next = colS[c] + spacing
    const pts: THREE.Vector3[] = []
    for (let r = 0; r < rows - 1; r++) {
      const q = point(r, c)
      // lift the rib onto the surface along the local normal (approximately up)
      pts.push(q.add(new THREE.Vector3(0, 0.045, 0)))
    }
    if (pts.length < 2) continue
    parts.push(taperedTube(pts, 0.05, 0.045, 5, rows * 2))
    // round end cap ("dau ngoi") at the eave
    const cap = new THREE.CylinderGeometry(0.065, 0.065, 0.05, 10)
    const dir = point(1, c).sub(point(0, c)).normalize()
    cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir))
    cap.translate(pts[0].x, pts[0].y, pts[0].z)
    parts.push(cap)
  }
  return parts.length ? merge(parts) : null
}

/** Hip ridges running from the ridge down to each corner, ending in a sweeping upturned "dao". */
function hipsGeometry(shape: RoofShape, lift: number) {
  const { rows, point, cornerCols } = shape
  const parts: THREE.BufferGeometry[] = []
  for (const c of cornerCols) {
    const pts: THREE.Vector3[] = []
    for (let r = rows - 1; r >= 0; r--) pts.push(point(r, c).add(new THREE.Vector3(0, 0.08, 0)))
    const tip = pts[pts.length - 1]
    const out = new THREE.Vector3(tip.x, 0, tip.z).normalize()
    const k = 0.35 + lift * 0.4
    // the dao curls up and back like a flame
    pts.push(tip.clone().addScaledVector(out, 0.3 * k).add(new THREE.Vector3(0, 0.22 * k, 0)))
    pts.push(tip.clone().addScaledVector(out, 0.5 * k).add(new THREE.Vector3(0, 0.62 * k, 0)))
    pts.push(tip.clone().addScaledVector(out, 0.36 * k).add(new THREE.Vector3(0, 0.95 * k, 0)))
    pts.push(tip.clone().addScaledVector(out, 0.18 * k).add(new THREE.Vector3(0, 0.88 * k, 0)))
    parts.push(taperedTube(pts, 0.1, 0.03, 7, 48))
  }
  return merge(parts)
}

/** Main ridge with moulded profile, curled ends and "two dragons facing the moon". */
function RidgeOrnaments({ ridgeHalf, h, ornaments }: { ridgeHalf: number; h: number; ornaments: boolean }) {
  const geo = useMemo(() => {
    const L = ridgeHalf * 2 + 0.4
    const parts: THREE.BufferGeometry[] = []
    const base = new THREE.BoxGeometry(L, 0.22, 0.34)
    base.translate(0, h + 0.07, 0)
    parts.push(base)
    const top = new THREE.CylinderGeometry(0.13, 0.13, L, 10)
    top.rotateZ(Math.PI / 2)
    top.translate(0, h + 0.2, 0)
    parts.push(top)
    const band = new THREE.BoxGeometry(L - 0.1, 0.05, 0.38)
    band.translate(0, h + 0.13, 0)
    parts.push(band)
    for (const sx of [-1, 1]) {
      const e = ridgeHalf + 0.15
      // curled ridge ends ("dau kim")
      parts.push(taperedTube([new THREE.Vector3(sx * (e - 0.35), h + 0.22, 0), new THREE.Vector3(sx * e, h + 0.3, 0), new THREE.Vector3(sx * (e + 0.22), h + 0.65, 0), new THREE.Vector3(sx * (e + 0.05), h + 0.95, 0), new THREE.Vector3(sx * (e - 0.12), h + 0.82, 0)], 0.14, 0.05, 8, 40))
      if (ornaments) {
        // dragons: long S-shaped bodies rising towards the moon in the middle
        const d0 = ridgeHalf * 0.85
        parts.push(taperedTube([new THREE.Vector3(sx * d0, h + 0.3, 0), new THREE.Vector3(sx * d0 * 0.7, h + 0.7, 0), new THREE.Vector3(sx * d0 * 0.45, h + 0.4, 0), new THREE.Vector3(sx * d0 * 0.25, h + 0.75, 0), new THREE.Vector3(sx * 0.45, h + 0.7, 0)], 0.035, 0.09, 7, 48))
      }
    }
    if (ornaments) {
      const plinth = new THREE.CylinderGeometry(0.08, 0.14, 0.3, 10)
      plinth.translate(0, h + 0.4, 0)
      parts.push(plinth)
    }
    return merge(parts)
  }, [ridgeHalf, h, ornaments])
  return (
    <>
      <mesh geometry={geo} material={M.tileSolid} castShadow receiveShadow />
      {ornaments && (
        <group position={[0, h + 0.78, 0]}>
          {/* the moon pearl wreathed in flames */}
          <mesh material={M.gold} castShadow>
            <sphereGeometry args={[0.2, 20, 14]} />
          </mesh>
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0]} rotation={[0, 0, a - Math.PI / 2]} material={M.gold}>
                <coneGeometry args={[0.05, 0.16, 6]} />
              </mesh>
            )
          })}
        </group>
      )}
    </>
  )
}

export function Roof({ ornaments = true, ...opts }: RoofOptions & { ornaments?: boolean }) {
  const shape = useMemo(() => createRoofGeometry(opts), [opts.width, opts.depth, opts.height, opts.lift, opts.ridge])
  const lift = opts.lift ?? 0.8
  const extra = useMemo(() => ({ under: undersideGeometry(shape), ribs: tileRibsGeometry(shape), hips: hipsGeometry(shape, lift) }), [shape, lift])
  return (
    <group>
      <mesh geometry={shape.geometry} material={M.tile} castShadow receiveShadow />
      {extra.ribs && <mesh geometry={extra.ribs} material={M.tileSolid} castShadow receiveShadow />}
      <mesh geometry={extra.hips} material={M.tileSolid} castShadow receiveShadow />
      <mesh geometry={extra.under.wood} material={M.wood} receiveShadow />
      <mesh geometry={extra.under.fascia} material={M.lacquer} castShadow />
      <RidgeOrnaments ridgeHalf={shape.ridgeHalf} h={opts.height} ornaments={ornaments} />
    </group>
  )
}
