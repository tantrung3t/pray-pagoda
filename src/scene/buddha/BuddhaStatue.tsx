import { useMemo } from 'react'
import { useThree, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/*
 * Seated Buddha in meditation, built procedurally after a classical stone statue:
 * the robe (uttarasanga) is draped over the left shoulder, leaving the right shoulder, chest and arm bare;
 * hands rest in the lap in dhyana mudra.
 *
 * Units: the figure sits on y = 0, faces +z and is ~2.1 tall; the statue's right side is -x.
 * The optional lotus throne extends below y = 0 down to y = -0.85.
 */

export type StatueVariant = 'stone' | 'gilded' | 'bronze'

interface Palette {
  skin: THREE.MeshStandardMaterial
  robe: THREE.MeshStandardMaterial
  /** carved detail lines (lips, eyelid slits) */
  line: THREE.MeshStandardMaterial
  curls: 'skin' | 'line'
  throne: THREE.MeshStandardMaterial
  throneBase: THREE.MeshStandardMaterial
  halo: THREE.MeshStandardMaterial
  haloInner: THREE.MeshStandardMaterial
}

export interface VariantSpec {
  label: string
  description: string
  halo: 'none' | 'mandorla' | 'ring'
  palette: () => Palette
}

/**
 * Adds world-space noise to a standard material: mottled stone, uneven gilding or bronze patina.
 * Works on any mesh without UVs.
 */
function withSurface(mat: THREE.MeshStandardMaterial, o: { scale: number; amount: number; speckle: number; tint?: string; tintAmount?: number; roughVar?: number }) {
  const tint = new THREE.Color(o.tint ?? '#ffffff')
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTint = { value: tint }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurfPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurfPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSurfPos;
        uniform vec3 uTint;
        float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float vn(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p *= 2.07; a *= 0.5; } return s; }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 sp = vSurfPos * ${o.scale.toFixed(2)};
        float n = fbm(sp);
        float speck = smoothstep(0.7, 0.78, vn(sp * 28.0)) + smoothstep(0.74, 0.8, vn(sp * 61.0)) * 0.6;
        diffuseColor.rgb *= mix(1.0 - ${o.amount.toFixed(2)}, 1.0 + ${o.amount.toFixed(2)}, n);
        diffuseColor.rgb *= 1.0 - speck * ${o.speckle.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint * diffuseColor.rgb * 1.2, smoothstep(0.55, 0.75, fbm(sp * 0.6 + 7.0)) * ${(o.tintAmount ?? 0).toFixed(2)});`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (fbm(vSurfPos * ${o.scale.toFixed(2)} * 1.7) - 0.5) * ${(o.roughVar ?? 0).toFixed(2)}, 0.05, 1.0);`,
      )
  }
  mat.customProgramCacheKey = () => `surf-${o.scale}-${o.amount}-${o.speckle}-${o.tint}-${o.tintAmount}-${o.roughVar}`
  return mat
}

const std = (color: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })

export const VARIANTS: Record<StatueVariant, VariantSpec> = {
  stone: {
    label: 'Đá cổ',
    description: 'Tạc đá xám nâu phong hoá, giống ảnh mẫu; đặt trên đài sen đá, không hào quang.',
    halo: 'none',
    palette: () => {
      const stone = withSurface(std('#948a7b', 0.92), { scale: 6, amount: 0.09, speckle: 0.28, tint: '#7d8a62', tintAmount: 0.22, roughVar: 0.1 })
      return {
        skin: stone,
        robe: stone,
        line: withSurface(std('#5f574b', 0.95), { scale: 3.2, amount: 0.1, speckle: 0.2 }),
        curls: 'skin',
        throne: withSurface(std('#8a8174', 0.95), { scale: 2.5, amount: 0.18, speckle: 0.35, tint: '#6f7d58', tintAmount: 0.45 }),
        throneBase: withSurface(std('#77706a', 0.95), { scale: 2.5, amount: 0.15, speckle: 0.3 }),
        halo: std('#8a8174', 0.9),
        haloInner: std('#6a635a', 0.9),
      }
    },
  },
  gilded: {
    label: 'Thếp vàng',
    description: 'Cùng dáng tượng, thếp vàng toàn thân, tóc sẫm màu, hào quang lá đề viền lửa trên đài sen vàng.',
    halo: 'mandorla',
    palette: () => {
      const gold = withSurface(std('#d8a646', 0.3, 1), { scale: 4, amount: 0.07, speckle: 0.05, roughVar: 0.12 })
      return {
        skin: gold,
        robe: gold,
        line: std('#6e4a16', 0.5, 0.8),
        curls: 'line',
        throne: withSurface(std('#cf9d3e', 0.32, 1), { scale: 3, amount: 0.08, speckle: 0.05 }),
        throneBase: std('#7d1c14', 0.45, 0.15),
        halo: std('#d9a843', 0.3, 1),
        haloInner: std('#6e1610', 0.5, 0.15),
      }
    },
  },
  bronze: {
    label: 'Đồng cổ',
    description: 'Cùng dáng tượng, đúc đồng sẫm có lớp gỉ xanh nhẹ, vầng hào quang tròn sau đầu.',
    halo: 'ring',
    palette: () => {
      const bronze = withSurface(std('#6f5637', 0.42, 0.95), { scale: 3.5, amount: 0.12, speckle: 0.1, tint: '#4f7a62', tintAmount: 0.55, roughVar: 0.2 })
      return {
        skin: bronze,
        robe: bronze,
        line: std('#3a2b19', 0.6, 0.8),
        curls: 'line',
        throne: withSurface(std('#5e4a30', 0.45, 0.9), { scale: 3, amount: 0.12, speckle: 0.1, tint: '#4f7a62', tintAmount: 0.5 }),
        throneBase: std('#2e2a24', 0.7, 0.2),
        halo: std('#7a5f3a', 0.4, 0.95),
        haloInner: std('#4a3a26', 0.5, 0.9),
      }
    },
  },
}

/* ------------------------------------------------------------------ */
/* geometry helpers                                                     */
/* ------------------------------------------------------------------ */

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

function Limb({ a, b, r, r2, material }: { a: THREE.Vector3; b: THREE.Vector3; r: number; r2?: number; material: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const dir = b.clone().sub(a)
    const len = dir.length()
    return { pos: a.clone().add(b).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), dir.normalize()), len }
  }, [a, b])
  // tapered limb: cylinder plus rounded ends
  const rb = r2 ?? r
  return (
    <group position={pos} quaternion={quat}>
      <mesh material={material} castShadow>
        <cylinderGeometry args={[rb, r, len, 16]} />
      </mesh>
      <mesh position={[0, -len / 2, 0]} material={material}>
        <sphereGeometry args={[r, 16, 12]} />
      </mesh>
      <mesh position={[0, len / 2, 0]} material={material}>
        <sphereGeometry args={[rb, 16, 12]} />
      </mesh>
    </group>
  )
}

/** Continuous limb along a smooth curve with a radius that varies from start to end (no visible joints). */
function SmoothLimb({ points, radii, material }: { points: THREE.Vector3[]; radii: number[]; material: THREE.Material }) {
  const { geom, end, rEnd } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points)
    const segs = 40
    const ring = 17
    const g = new THREE.TubeGeometry(curve, segs, 1, ring - 1, false)
    const p = g.attributes.position as THREE.BufferAttribute
    const radiusAt = (t: number) => {
      const f = t * (radii.length - 1)
      const i = Math.min(radii.length - 2, Math.floor(f))
      const k = f - i
      return radii[i] + (radii[i + 1] - radii[i]) * (k * k * (3 - 2 * k))
    }
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const c = curve.getPointAt(t)
      const r = radiusAt(t)
      for (let j = 0; j < ring; j++) {
        const idx = i * ring + j
        p.setXYZ(idx, c.x + (p.getX(idx) - c.x) * r, c.y + (p.getY(idx) - c.y) * r, c.z + (p.getZ(idx) - c.z) * r)
      }
    }
    g.computeVertexNormals()
    return { geom: g, end: curve.getPointAt(1), rEnd: radii[radii.length - 1] }
  }, [points, radii])
  return (
    <group>
      <mesh geometry={geom} material={material} castShadow />
      <mesh position={end} material={material}>
        <sphereGeometry args={[rEnd, 16, 12]} />
      </mesh>
    </group>
  )
}

function Fold({ points, r = 0.015, material, taper = true }: { points: THREE.Vector3[]; r?: number; material: THREE.Material; taper?: boolean }) {
  const geom = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points)
    const g = new THREE.TubeGeometry(curve, 48, r, 8, false)
    if (taper) {
      // thin the ends so folds melt into the surface
      const p = g.attributes.position as THREE.BufferAttribute
      const segs = 48
      const ring = 9
      for (let i = 0; i <= segs; i++) {
        const t = i / segs
        const k = Math.sin(Math.PI * t) ** 0.6
        const c = curve.getPointAt(t)
        for (let j = 0; j < ring; j++) {
          const idx = i * ring + j
          p.setXYZ(idx, c.x + (p.getX(idx) - c.x) * k, c.y + (p.getY(idx) - c.y) * k, c.z + (p.getZ(idx) - c.z) * k)
        }
      }
      g.computeVertexNormals()
    }
    return g
  }, [points, r, taper])
  return <mesh geometry={geom} material={material} castShadow />
}

function Ellipsoid({ p, s, material, rot }: { p: [number, number, number] | THREE.Vector3; s: [number, number, number]; material: THREE.Material; rot?: [number, number, number] }) {
  return (
    <mesh position={p} scale={s} rotation={rot} material={material} castShadow>
      <sphereGeometry args={[1, 28, 20]} />
    </mesh>
  )
}

function fibonacciSphere(n: number) {
  const pts: THREE.Vector3[] = []
  const g = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    pts.push(v(Math.cos(i * g) * r, y, Math.sin(i * g) * r))
  }
  return pts
}

/** Catmull-Rom interpolation through sorted [x, y] keys. */
function curveAt(keys: [number, number][], x: number) {
  if (x <= keys[0][0]) return keys[0][1]
  for (let i = 0; i < keys.length - 1; i++) {
    const [x1, y1] = keys[i]
    const [x2, y2] = keys[i + 1]
    if (x <= x2) {
      const y0 = keys[Math.max(0, i - 1)][1]
      const y3 = keys[Math.min(keys.length - 1, i + 2)][1]
      const t = (x - x1) / (x2 - x1)
      return 0.5 * (2 * y1 + (-y0 + y2) * t + (2 * y0 - 5 * y1 + 4 * y2 - y3) * t * t + (-y0 + 3 * y1 - 3 * y2 + y3) * t * t * t)
    }
  }
  return keys[keys.length - 1][1]
}

/* ------------------------------------------------------------------ */
/* torso                                                                */
/* ------------------------------------------------------------------ */

const TORSO_W: [number, number][] = [[0.4, 0.31], [0.55, 0.32], [0.7, 0.325], [0.85, 0.34], [1.0, 0.36], [1.1, 0.37], [1.18, 0.36], [1.25, 0.31], [1.3, 0.22], [1.34, 0.12]]
const TORSO_D: [number, number][] = [[0.4, 0.25], [0.6, 0.26], [0.75, 0.24], [0.95, 0.225], [1.1, 0.205], [1.22, 0.175], [1.3, 0.13], [1.34, 0.1]]
const tW = (y: number) => curveAt(TORSO_W, y)
const tD = (y: number) => curveAt(TORSO_D, y)

/** Point on the torso surface (front), optionally inflated by `grow`. */
function onTorso(x: number, y: number, lift = 0, grow = 1) {
  const w = tW(y) * grow
  const k = Math.min(0.97, Math.abs(x) / w)
  return v(x, y, tD(y) * grow * Math.sqrt(1 - k * k) + lift)
}

function torsoGeometry(grow: number, y0: number, y1: number, keep?: (x: number, y: number, z: number) => boolean) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, y0)]
  for (let y = y0; y <= y1 + 1e-6; y += 0.02) pts.push(new THREE.Vector2(1, y))
  pts.push(new THREE.Vector2(0, y1 + 0.01))
  let g: THREE.BufferGeometry = new THREE.LatheGeometry(pts, 64)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    p.setX(i, p.getX(i) * tW(y) * grow)
    p.setZ(i, p.getZ(i) * tD(y) * grow)
  }
  if (keep) {
    // drop triangles whose centre is not covered (e.g. the bare part of the chest)
    const idx = g.index!
    const out: number[] = []
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2)
      const cx = (p.getX(a) + p.getX(b) + p.getX(c)) / 3
      const cy = (p.getY(a) + p.getY(b) + p.getY(c)) / 3
      const cz = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3
      if (keep(cx, cy, cz)) out.push(a, b, c)
    }
    g.setIndex(out)
    g = g.toNonIndexed()
  }
  g.computeVertexNormals()
  return g
}

/** The robe's upper edge runs from the left shoulder (+x) down across the chest to the right hip (-x). */
const edgeY = (x: number) => 1.33 + (x - 0.3) * 0.98
const robeCovers = (x: number, y: number, z: number) => {
  if (y > 1.29) return false
  if (x < -0.2 && y > 1.06) return false // bare right shoulder, all around
  if (z > -0.06 && y > edgeY(x)) return false // bare right chest in front
  return true
}

function Torso({ pal }: { pal: Palette }) {
  const skin = useMemo(() => torsoGeometry(1, 0.4, 1.34), [])
  const robe = useMemo(() => torsoGeometry(1.06, 0.36, 1.3, robeCovers), [])
  const edge = useMemo(() => [0.3, 0.16, 0.0, -0.14, -0.27, -0.36].map((x) => onTorso(x, edgeY(x) - 0.01, 0.02, 1.06)).concat([v(-0.4, 0.62, 0.05), v(-0.41, 0.6, -0.12)]), [])
  const edge2 = useMemo(() => [0.28, 0.12, -0.04, -0.2, -0.34].map((x) => onTorso(x, edgeY(x) - 0.08, 0.018, 1.06)), [])
  // heavy folds sweeping from the right hip up towards the left shoulder
  const folds = useMemo(
    () =>
      [0, 1, 2, 3].map((i) => [onTorso(-0.32, 0.6 - i * 0.04, 0.01, 1.06), onTorso(-0.05, 0.66 - i * 0.02, 0.02, 1.06), onTorso(0.18, 0.8 - i * 0.05, 0.02, 1.06), onTorso(0.33, 1.0 - i * 0.08, 0.01, 1.06)]),
    [],
  )
  return (
    <group>
      <mesh geometry={skin} material={pal.skin} castShadow receiveShadow />
      {/* chest and belly modelling on the bare side */}
      <Ellipsoid p={onTorso(-0.14, 0.99, -0.03)} s={[0.13, 0.075, 0.035]} material={pal.skin} rot={[0.2, -0.2, 0.15]} />
      <Ellipsoid p={onTorso(-0.06, 0.78, -0.04)} s={[0.16, 0.12, 0.05]} material={pal.skin} />
      <mesh geometry={robe} material={pal.robe} castShadow receiveShadow />
      <Fold points={edge} r={0.032} material={pal.robe} taper={false} />
      <Fold points={edge2} r={0.022} material={pal.robe} />
      {folds.map((pts, i) => (
        <Fold key={i} points={pts} r={0.024 - i * 0.003} material={pal.robe} />
      ))}
      {/* folds down the back and side under the left arm */}
      {[0, 1, 2].map((i) => (
        <Fold key={`s${i}`} points={[v(0.3 + i * 0.03, 1.12, -0.12 - i * 0.04), v(0.36, 0.85, -0.12 - i * 0.05), v(0.33, 0.55, -0.14 - i * 0.05)]} r={0.022} material={pal.robe} />
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* arms and hands                                                       */
/* ------------------------------------------------------------------ */

function Arms({ pal }: { pal: Palette }) {
  // statue's right arm (-x) is bare; the left arm (+x) is wrapped in the robe
  const right = useMemo(() => [v(-0.2, 1.24, -0.02), v(-0.36, 1.17, -0.01), v(-0.44, 0.98, 0.02), v(-0.47, 0.78, 0.08), v(-0.36, 0.64, 0.22), v(-0.15, 0.565, 0.33)], [])
  const left = useMemo(() => [v(0.2, 1.24, -0.02), v(0.37, 1.17, -0.01), v(0.46, 0.97, 0.03), v(0.49, 0.77, 0.08), v(0.4, 0.65, 0.2), v(0.26, 0.6, 0.29)], [])
  const sleeveFolds = useMemo(
    () => [0, 1, 2, 3].map((i) => [v(0.43 + i * 0.012, 1.1 - i * 0.07, 0.07), v(0.52, 0.92 - i * 0.05, 0.1), v(0.52, 0.76 - i * 0.03, 0.14), v(0.42, 0.66 - i * 0.012, 0.24)]),
    [],
  )
  return (
    <group>
      {/* trapezius: neck flowing into the shoulders */}
      {[-1, 1].map((sd) => (
        <Ellipsoid key={sd} p={[sd * 0.2, 1.26, -0.03]} s={[0.17, 0.065, 0.12]} material={sd < 0 ? pal.skin : pal.robe} rot={[0, 0, sd * -0.35]} />
      ))}
      <SmoothLimb points={right} radii={[0.1, 0.105, 0.085, 0.072, 0.064, 0.052]} material={pal.skin} />
      <SmoothLimb points={left} radii={[0.12, 0.14, 0.13, 0.12, 0.11, 0.095]} material={pal.robe} />
      {/* left wrist emerging from the sleeve */}
      <SmoothLimb points={[v(0.27, 0.6, 0.29), v(0.2, 0.575, 0.32), v(0.13, 0.56, 0.34)]} radii={[0.058, 0.054, 0.05]} material={pal.skin} />
      {sleeveFolds.map((pts, i) => (
        <Fold key={i} points={pts} r={0.02} material={pal.robe} />
      ))}
      {/* dhyana mudra: right hand resting on the left, thumbs touching */}
      <Ellipsoid p={[0.0, 0.53, 0.37]} s={[0.15, 0.046, 0.1]} material={pal.skin} rot={[0.1, 0, 0]} />
      <Ellipsoid p={[0.0, 0.565, 0.365]} s={[0.14, 0.044, 0.095]} material={pal.skin} rot={[0.1, 0, 0]} />
      {[-0.06, -0.02, 0.02, 0.06].map((x, i) => (
        <Limb key={i} a={v(x, 0.58, 0.32)} b={v(x * 0.9, 0.585, 0.44)} r={0.017} material={pal.skin} />
      ))}
      {[-1, 1].map((sd) => (
        <Limb key={`t${sd}`} a={v(sd * 0.105, 0.585, 0.32)} b={v(sd * 0.014, 0.64, 0.355)} r={0.019} material={pal.skin} />
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* legs                                                                 */
/* ------------------------------------------------------------------ */

const LAP_C = v(0, 0.22, 0.14)
const LAP_S = v(0.88, 0.22, 0.52)
/** Point on the lap ellipsoid: u = angle around (PI/2 = front), w = angle from the top. */
const onLap = (u: number, w: number, lift = 0.004) =>
  v(LAP_C.x + (LAP_S.x + lift) * Math.sin(w) * Math.cos(u), LAP_C.y + (LAP_S.y + lift) * Math.cos(w), LAP_C.z + (LAP_S.z + lift) * Math.sin(w) * Math.sin(u))

function Legs({ pal }: { pal: Palette }) {
  // concentric folds draped over the lap, plus radial folds falling from the hands
  const lapFolds = useMemo(
    () =>
      [0.55, 0.75, 0.95, 1.15, 1.32].map((w, i) => Array.from({ length: 7 }, (_, k) => onLap(0.35 + (k / 6) * (Math.PI - 0.7) + (i % 2) * 0.05, w + Math.sin(k * 1.7 + i) * 0.04))),
    [],
  )
  const radial = useMemo(() => [-0.5, -0.2, 0.15, 0.45].map((du) => [onLap(Math.PI / 2 + du * 0.6, 0.35), onLap(Math.PI / 2 + du * 0.9, 0.85), onLap(Math.PI / 2 + du, 1.35)]), [])
  return (
    <group>
      <Ellipsoid p={LAP_C} s={[LAP_S.x, LAP_S.y, LAP_S.z]} material={pal.robe} />
      {[-1, 1].map((sd) => (
        <Ellipsoid key={sd} p={[sd * 0.72, 0.18, 0.36]} s={[0.21, 0.165, 0.22]} material={pal.robe} />
      ))}
      <Limb a={v(-0.7, 0.2, 0.42)} b={v(0.28, 0.27, 0.55)} r={0.11} material={pal.robe} />
      <Limb a={v(0.72, 0.23, 0.44)} b={v(-0.25, 0.31, 0.55)} r={0.105} material={pal.robe} />
      {/* right foot resting sole-up on the left thigh, with toes */}
      <group position={[0.38, 0.37, 0.46]} rotation={[0.1, -0.55, -0.18]}>
        <Ellipsoid p={[0, 0, 0]} s={[0.075, 0.04, 0.165]} material={pal.skin} />
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[-0.05 + i * 0.024, 0.005, 0.16 - Math.abs(i - 1) * 0.012]} material={pal.skin}>
            <sphereGeometry args={[i === 0 ? 0.022 : 0.016, 10, 8]} />
          </mesh>
        ))}
      </group>
      {lapFolds.map((pts, i) => (
        <Fold key={i} points={pts} r={0.022} material={pal.robe} />
      ))}
      {radial.map((pts, i) => (
        <Fold key={`r${i}`} points={pts} r={0.018} material={pal.robe} />
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* head                                                                 */
/* ------------------------------------------------------------------ */

const HEAD_C = v(0, 1.61, 0.02)
const HEAD_S: [number, number, number] = [0.19, 0.245, 0.205]

function Head({ pal }: { pal: Palette }) {
  const curlMat = pal.curls === 'skin' ? pal.skin : pal.line
  const curlMesh = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (const d of fibonacciSphere(560)) {
      const face = d.z > 0.16 && d.y < 0.42
      const ears = Math.abs(d.x) > 0.75 && d.y < 0.32
      const hair = d.y > 0.0 || (d.z < -0.12 && d.y > -0.42)
      if (!face && !ears && hair) pts.push(v(HEAD_C.x + d.x * (HEAD_S[0] + 0.01), HEAD_C.y + d.y * (HEAD_S[1] + 0.01), HEAD_C.z + d.z * (HEAD_S[2] + 0.01)))
    }
    const u = v(0, 1.86, 0.0)
    for (const d of fibonacciSphere(170)) if (d.y > -0.3) pts.push(u.clone().addScaledVector(d, 0.118))
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.023, 8, 6), curlMat, pts.length)
    const o = new THREE.Object3D()
    pts.forEach((p, i) => {
      o.position.copy(p)
      o.scale.set(1, 0.8, 1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.castShadow = true
    return m
  }, [curlMat])

  return (
    <group>
      <mesh position={[0, 1.36, 0.005]} material={pal.skin}>
        <cylinderGeometry args={[0.1, 0.14, 0.18, 20]} />
      </mesh>
      {/* three folds of the neck */}
      {[1.36, 1.4, 1.44].map((y, i) => (
        <mesh key={y} position={[0, y, 0.012]} rotation={[Math.PI / 2, 0, Math.PI * 0.2]} material={pal.skin}>
          <torusGeometry args={[0.106 - i * 0.004, 0.006, 6, 20, Math.PI * 0.6]} />
        </mesh>
      ))}
      <mesh position={HEAD_C} scale={HEAD_S} material={pal.skin} castShadow>
        <sphereGeometry args={[1, 40, 30]} />
      </mesh>
      <primitive object={curlMesh} />
      <mesh position={[0, 1.85, 0.0]} material={pal.skin}>
        <sphereGeometry args={[0.11, 24, 16]} />
      </mesh>
      {[-1, 1].map((sd) => (
        <group key={sd}>
          {/* brow ridge sweeping down into the bridge of the nose */}
          <mesh position={[sd * 0.06, 1.63, 0.19]} rotation={[0.15, sd * 0.32, 0]} material={pal.skin}>
            <torusGeometry args={[0.062, 0.015, 8, 20, Math.PI * 0.82]} />
          </mesh>
          {/* eye socket shadow, heavy lowered lid and the fine slit of the eye */}
          <Ellipsoid p={[sd * 0.062, 1.628, 0.205]} s={[0.05, 0.016, 0.02]} material={pal.skin} rot={[0.45, sd * 0.32, sd * -0.1]} />
          <mesh position={[sd * 0.062, 1.62, 0.216]} rotation={[0.45, sd * 0.32, Math.PI + sd * -0.1]} scale={[1, 0.45, 1]} material={pal.line}>
            <torusGeometry args={[0.045, 0.004, 4, 16, Math.PI]} />
          </mesh>
          {/* long ears lying close to the head, with heavy lobes */}
          <Ellipsoid p={[sd * 0.182, 1.585, -0.01]} s={[0.032, 0.15, 0.07]} material={pal.skin} rot={[0.05, sd * 0.25, sd * -0.04]} />
          <Ellipsoid p={[sd * 0.19, 1.455, 0.0]} s={[0.028, 0.06, 0.045]} material={pal.skin} />
          <Ellipsoid p={[sd * 0.192, 1.59, 0.005]} s={[0.012, 0.09, 0.035]} material={pal.line} />
          {/* cheeks */}
          <Ellipsoid p={[sd * 0.07, 1.55, 0.085]} s={[0.075, 0.06, 0.09]} material={pal.skin} />
        </group>
      ))}
      {/* straight nose with flared nostrils */}
      <Ellipsoid p={[0, 1.585, 0.205]} s={[0.026, 0.07, 0.04]} material={pal.skin} rot={[-0.3, 0, 0]} />
      <Ellipsoid p={[0, 1.533, 0.214]} s={[0.04, 0.02, 0.028]} material={pal.skin} />
      {[-1, 1].map((sd) => (
        <Ellipsoid key={`n${sd}`} p={[sd * 0.026, 1.528, 0.205]} s={[0.012, 0.008, 0.01]} material={pal.line} />
      ))}
      {/* full lips with a gentle, upturned smile */}
      <Ellipsoid p={[0, 1.498, 0.198]} s={[0.038, 0.01, 0.014]} material={pal.skin} />
      <mesh position={[0, 1.5, 0.2]} rotation={[0.25, 0, Math.PI * 1.125]} scale={[1, 0.4, 1]} material={pal.line}>
        <torusGeometry args={[0.04, 0.003, 4, 16, Math.PI * 0.75]} />
      </mesh>
      <Ellipsoid p={[0, 1.484, 0.193]} s={[0.032, 0.011, 0.015]} material={pal.skin} />
      <Ellipsoid p={[0, 1.448, 0.17]} s={[0.05, 0.035, 0.04]} material={pal.skin} />
      <mesh position={[0, 1.69, 0.196]} material={pal.skin}>
        <sphereGeometry args={[0.013, 10, 8]} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* throne and halo                                                      */
/* ------------------------------------------------------------------ */

function petalGeometry(w: number, h: number, curl: number) {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(w * 0.95, h * 0.12, w * 0.8, h * 0.72, 0, h)
  s.bezierCurveTo(-w * 0.8, h * 0.72, -w * 0.95, h * 0.12, 0, 0)
  const g = new THREE.ShapeGeometry(s, 10)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w
    const y = p.getY(i) / h
    p.setZ(i, curl * y * y - 0.35 * w * x * x * (1 - y * 0.5))
  }
  g.computeVertexNormals()
  return g
}

function Throne({ pal }: { pal: Palette }) {
  const up = useMemo(() => petalGeometry(0.17, 0.42, 0.1), [])
  const down = useMemo(() => petalGeometry(0.17, 0.3, 0.05), [])
  const ring = (n: number, r: number, y: number, tilt: number, geom: THREE.BufferGeometry, offset = 0, flip = false) =>
    Array.from({ length: n }, (_, i) => (
      <group key={`${r}-${i}`} position={[0, y, 0]} rotation={[0, (i / n) * Math.PI * 2 + offset, 0]}>
        <mesh geometry={geom} material={pal.throne} position={[0, 0, r]} rotation={flip ? [Math.PI - tilt, 0, 0] : [tilt, 0, 0]} castShadow />
      </group>
    ))
  return (
    <group>
      <mesh position={[0, -0.05, 0]} material={pal.throne} castShadow receiveShadow>
        <cylinderGeometry args={[0.98, 0.92, 0.1, 48]} />
      </mesh>
      {ring(18, 0.66, -0.5, 0.52, up)}
      {ring(18, 0.62, -0.42, 0.42, up, Math.PI / 18)}
      <mesh position={[0, -0.32, 0]} material={pal.throne}>
        <cylinderGeometry args={[0.88, 0.62, 0.4, 40]} />
      </mesh>
      <mesh position={[0, -0.55, 0]} material={pal.throneBase}>
        <cylinderGeometry args={[0.6, 0.6, 0.14, 40]} />
      </mesh>
      {ring(18, 0.62, -0.6, 0.62, down, Math.PI / 18, true)}
      <mesh position={[0, -0.7, 0]} material={pal.throne}>
        <cylinderGeometry args={[0.62, 0.95, 0.16, 40]} />
      </mesh>
      <mesh position={[0, -0.8, 0]} rotation={[0, Math.PI / 8, 0]} material={pal.throneBase} castShadow receiveShadow>
        <cylinderGeometry args={[1.08, 1.12, 0.12, 8]} />
      </mesh>
    </group>
  )
}

function Halo({ pal, spec }: { pal: Palette; spec: VariantSpec }) {
  const mandorla = useMemo(() => {
    const outline = (scale: number, flames: boolean) => {
      const s = new THREE.Shape()
      const N = 140
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * Math.PI * 2
        let x = Math.sin(t)
        let y = -Math.cos(t) * 1.25 + 1.25
        y += Math.max(0, -Math.cos(t)) ** 3 * 0.45
        x *= 1 - Math.max(0, -Math.cos(t)) ** 4 * 0.35
        const k = scale * (flames ? 1 + 0.035 * Math.max(0, Math.sin(t * 22)) : 1)
        if (i === 0) s.moveTo(x * k, y * k)
        else s.lineTo(x * k, y * k)
      }
      return new THREE.ShapeGeometry(s, 1)
    }
    return { outer: outline(1, true), inner: outline(0.88, false) }
  }, [])
  if (spec.halo === 'none') return null
  if (spec.halo === 'mandorla') {
    return (
      <group position={[0, -0.05, -0.42]}>
        <mesh geometry={mandorla.outer} material={pal.halo} scale={[1.05, 1.08, 1]} />
        <mesh geometry={mandorla.inner} material={pal.haloInner} position={[0, 0.07, 0.01]} scale={[1.05, 1.08, 1]} />
        <mesh position={[0, 1.72, 0.03]} material={pal.halo}>
          <ringGeometry args={[0.36, 0.42, 48]} />
        </mesh>
      </group>
    )
  }
  return (
    <group position={[0, 1.68, -0.32]}>
      <mesh material={pal.halo}>
        <ringGeometry args={[0.38, 0.45, 48]} />
      </mesh>
      <mesh material={pal.halo}>
        <ringGeometry args={[0.28, 0.3, 48]} />
      </mesh>
    </group>
  )
}

/** Shared PMREM environment so metals have something to reflect. */
function useEnvMap() {
  const gl = useThree((s) => s.gl)
  return useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl)
    const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture
    pm.dispose()
    return tex
  }, [gl])
}

export function BuddhaStatue({ variant = 'stone', throne = true, figure = true, ...props }: { variant?: StatueVariant; throne?: boolean; figure?: boolean } & ThreeElements['group']) {
  const spec = VARIANTS[variant]
  const env = useEnvMap()
  const pal = useMemo(() => {
    const p = spec.palette()
    for (const m of [p.skin, p.robe, p.line, p.throne, p.throneBase, p.halo, p.haloInner]) {
      m.envMap = env
      m.envMapIntensity = m.metalness > 0.5 ? 0.9 : 0.35
      m.side = THREE.DoubleSide
    }
    return p
  }, [spec, env])
  return (
    <group {...props}>
      {throne && <Throne pal={pal} />}
      {figure && (
        <>
      <Legs pal={pal} />
      <Torso pal={pal} />
      <Arms pal={pal} />
      {/* head bowed slightly, pivoting at the neck */}
      <group position={[0, 1.36, 0]} rotation={[0.1, 0, 0]} scale={1.16}>
        <group position={[0, -1.36, 0]}>
          <Head pal={pal} />
        </group>
      </group>
      <Halo pal={pal} spec={spec} />
        </>
      )}
    </group>
  )
}
