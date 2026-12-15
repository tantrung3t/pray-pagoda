// Sunlight falling through the main hall's round lattice windows: bright patches with the lattice's
// shadow on the floor and the walls, soft shafts of light through the openings and dust glinting in
// them.
//
// Why not the sun's shadow map: it covers 80 m around the player at 1024-4096 texels (2-8 cm per texel
// at best, far too coarse for 3 cm lattice bars), and the hall's deep eaves keep the real sun off the
// windows for most of the day. Instead each lit window's light is traced analytically: every receiving
// fragment follows the sun direction back to the window, and is lit when it passes through the
// opening (both faces of the wall's reveal) between the lattice bars. Only quads that bound each
// window's projection are drawn, so the patches move with the sun, take the elongated shape of a disc
// projected along it, split exactly across a floor-wall corner and never leave the hall's interior.
// The patch multiplies the colour already rendered there (dst * (1 + light)), i.e. it adds sunlight in
// proportion to the surface's lit colour, like real light on its albedo.
//
// Draw calls: one for the patches, one for the shafts (a camera-facing sheet along each beam), one for
// the motes, each only while the camera is near the hall and a window faces the sun. quality.ts's
// `windowSun` drops the motes (medium) and the shafts (low).
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { world } from '../../lib/world'
import { useStore } from '../../store'
import { QUALITY } from '../../lib/quality'
import { HALL_INTERIOR as BOX, HALL_WALL_T, HALL_WINDOWS } from '../../lib/hallLayout'
import { HALL } from '../../lib/layout'

/** Lowest sun elevation (sine) used, as for the sun light (Environment.tsx). */
const MIN_ELEVATION = 0.06
/** Receiving surfaces sit this far in front of the walls (over the dado and the lacquer panels). */
const INSET = 0.07
/** Height of the floor patches: just above the carpet. */
const FLOOR_Y = BOX.floor + 0.025
/** Strength of the patches: added light relative to the colour already there. */
const PATCH_GAIN = 8
const BEAM_GAIN = 0.05
const MOTE_GAIN = 0.9
const MOTES = 260
/** Depth of the window's reveal that clips the light (the wall is HALL_WALL_T thick). */
const REVEAL_DEPTH = 0.18
const N = HALL_WINDOWS.length

// ---------------------------------------------------------------------------------------------
// shaders

/**
 * Fraction of sunlight reaching a point through window (centre C, outward normal n, radius r), for a
 * point given relative to the window's centre. Also returns the distance back along the ray to the
 * window's mid plane, and the point's coordinates in the window's plane.
 */
const WINDOW_LIGHT = /* glsl */ `
  uniform vec3 uSun;
  uniform float uHalfT;
  float windowLight(vec3 q, vec3 n, float r, out float dist, out vec2 w) {
    dist = 0.0;
    w = vec2(0.0);
    float dn = dot(uSun, n);
    if (dn <= 1e-3) return 0.0;
    float t = -dot(q, n) / dn;
    dist = t;
    if (t <= 0.0) return 0.0;
    vec3 u = vec3(-n.z, 0.0, n.x);
    vec3 p = q + uSun * t;
    w = vec2(dot(p, u), p.y);
    // lateral shift of the ray per metre of wall depth
    vec2 sT = vec2(dot(uSun, u), uSun.y) / dn;
    // penumbra grows with the distance from the window
    float blur = 0.003 + 0.004 * t;
    // the opening, less the lacquered ring, on both faces of the wall
    float ra = r - 0.055;
    float ap = (1.0 - smoothstep(ra - blur, ra + blur, length(w - sT * uHalfT)))
             * (1.0 - smoothstep(ra - blur, ra + blur, length(w + sT * uHalfT)));
    if (ap <= 0.0) return 0.0;
    // the lattice in the middle of the wall: 5 bars each way, r/3 apart, 3 cm wide and 4 cm deep
    // (its depth widens the shadow at a slant; kept a little lean so the pattern reads)
    float cell = r / 3.0;
    vec2 hw = 0.014 + 0.012 * abs(sT);
    vec2 k = clamp(floor(w / cell + 0.5), -2.0, 2.0);
    vec2 d = abs(w - k * cell);
    vec2 open = smoothstep(hw - blur, hw + blur, d);
    return ap * open.x * open.y;
  }
`

const patchVert = /* glsl */ `
  attribute vec3 aC;
  attribute vec3 aN;
  attribute vec3 aSN;
  attribute float aR;
  varying vec3 vQ;
  varying vec3 vN;
  varying vec3 vSN;
  varying float vR;
  void main() {
    vQ = position - aC;
    vN = aN;
    vSN = aSN;
    vR = aR;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`
const patchFrag = /* glsl */ `
  uniform vec3 uColor;
  varying vec3 vQ;
  varying vec3 vN;
  varying vec3 vSN;
  varying float vR;
  ${WINDOW_LIGHT}
  void main() {
    float dist;
    vec2 w;
    float tr = windowLight(vQ, vN, vR, dist, w) * max(dot(vSN, uSun), 0.0);
    if (tr <= 0.002) discard;
    // blended as dst * (1 + this): sunlight added in proportion to the lit colour already there
    gl_FragColor = vec4(uColor * tr, 1.0);
  }
`

const beamVert = /* glsl */ `
  attribute vec3 aC;
  attribute vec3 aN;
  attribute float aR;
  varying vec3 vQ;
  varying vec3 vP;
  varying vec3 vN;
  varying float vR;
  void main() {
    vQ = position - aC;
    vP = position;
    vN = aN;
    vR = aR;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`
const beamFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uBoxMin;
  uniform vec3 uBoxMax;
  uniform float uTime;
  varying vec3 vQ;
  varying vec3 vP;
  varying vec3 vN;
  varying float vR;
  ${WINDOW_LIGHT}
  void main() {
    // only inside the hall
    if (any(lessThan(vP, uBoxMin)) || any(greaterThan(vP, uBoxMax))) discard;
    float dist;
    vec2 w;
    float tr = windowLight(vQ, vN, vR, dist, w);
    if (tr <= 0.002) discard;
    // the sheet runs through the beam's axis: brightest where the beam is thickest along the view
    float chord = sqrt(max(1.0 - dot(w, w) / (vR * vR), 0.0));
    float along = smoothstep(uHalfT, uHalfT + 0.6, dist) * exp(-0.16 * dist);
    vec3 toP = vP - cameraPosition;
    float camD = length(toP);
    // forward scattering: brighter when looking towards the sun
    float phase = 0.35 + 1.4 * pow(max(dot(toP / camD, uSun), 0.0), 3.0);
    float near = smoothstep(0.4, 2.0, camD);
    float drift = 0.8 + 0.2 * sin(dot(vP, vec3(2.3, 1.1, 1.7)) + uTime * 0.5) * sin(dot(vP, vec3(-1.3, 2.9, 0.7)) - uTime * 0.37);
    gl_FragColor = vec4(uColor * (tr * chord * along * phase * near * drift), 1.0);
  }
`

const moteVert = /* glsl */ `
  uniform vec3 uSun;
  uniform float uHalfT;
  uniform vec3 uWC[${N}];
  uniform vec3 uWN[${N}];
  uniform float uWR[${N}];
  uniform float uWLit[${N}];
  uniform vec3 uBoxMin;
  uniform vec3 uBoxMax;
  uniform float uTime;
  uniform float uScale;
  attribute float aSeed;
  varying float vLit;
  void main() {
    // slow drift and settling, wrapped inside the hall
    vec3 size = uBoxMax - uBoxMin;
    vec3 p = position + vec3(sin(uTime * 0.11 + aSeed * 6.3) * 0.25, -uTime * 0.025 * (0.5 + fract(aSeed * 7.1)), cos(uTime * 0.09 + aSeed * 4.7) * 0.25);
    p = uBoxMin + mod(p - uBoxMin, size);
    float lit = 0.0;
    for (int i = 0; i < ${N}; i++) {
      vec3 n = uWN[i];
      float dn = dot(uSun, n);
      if (uWLit[i] <= 0.0 || dn <= 1e-3) continue;
      vec3 q = p - uWC[i];
      float t = -dot(q, n) / dn;
      if (t <= uHalfT) continue;
      vec3 o = q + uSun * t;
      vec3 u = vec3(-n.z, 0.0, n.x);
      vec2 w = vec2(dot(o, u), o.y);
      float r = uWR[i] - 0.06;
      lit = max(lit, uWLit[i] * (1.0 - smoothstep(r * 0.7, r, length(w))) * exp(-0.12 * t));
    }
    vLit = lit * (0.55 + 0.45 * sin(uTime * (1.3 + fract(aSeed * 13.7) * 2.0) + aSeed * 40.0));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // not in a beam: nothing to rasterise
    if (lit <= 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = clamp(uScale * (0.008 + 0.006 * fract(aSeed * 3.3)) / max(-mv.z, 0.1), 1.0, 6.0);
  }
`
const moteFrag = /* glsl */ `
  uniform vec3 uColor;
  varying float vLit;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.1, length(c));
    gl_FragColor = vec4(uColor * (a * vLit), 1.0);
  }
`

// ---------------------------------------------------------------------------------------------
// geometry

/** Receiving surfaces: inward normal, the plane's offset along it, and the rectangle it covers (2D axes). */
interface Plane {
  n: THREE.Vector3
  /** axis index along the normal, and the plane's coordinate on it */
  axis: 0 | 1 | 2
  at: number
  /** the two in-plane axes and their bounds */
  a: 0 | 1 | 2
  b: 0 | 1 | 2
  min: [number, number]
  max: [number, number]
}

const X0 = BOX.minX + INSET, X1 = BOX.maxX - INSET, Z0 = BOX.minZ + INSET, Z1 = BOX.maxZ - INSET
const PLANES: Plane[] = [
  { n: new THREE.Vector3(0, 1, 0), axis: 1, at: FLOOR_Y, a: 0, b: 2, min: [X0, Z0], max: [X1, Z1] },
  { n: new THREE.Vector3(1, 0, 0), axis: 0, at: X0, a: 2, b: 1, min: [Z0, FLOOR_Y], max: [Z1, BOX.ceiling] },
  { n: new THREE.Vector3(-1, 0, 0), axis: 0, at: X1, a: 2, b: 1, min: [Z0, FLOOR_Y], max: [Z1, BOX.ceiling] },
  { n: new THREE.Vector3(0, 0, 1), axis: 2, at: Z0, a: 0, b: 1, min: [X0, FLOOR_Y], max: [X1, BOX.ceiling] },
  { n: new THREE.Vector3(0, 0, -1), axis: 2, at: Z1, a: 0, b: 1, min: [X0, FLOOR_Y], max: [X1, BOX.ceiling] },
]

const WINDOWS = HALL_WINDOWS.map((w) => {
  const c = new THREE.Vector3(...w.c)
  const n = new THREE.Vector3(w.n[0], 0, w.n[1])
  const u = new THREE.Vector3(-n.z, 0, n.x)
  // outline of the opening on both faces of the wall
  const rim: THREE.Vector3[] = []
  for (const f of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      rim.push(c.clone().addScaledVector(n, (f * HALL_WALL_T) / 2).addScaledVector(u, Math.cos(a) * w.r).setY(c.y + Math.sin(a) * w.r))
    }
  return { c, n, r: w.r, rim }
})

/** Interleaved per-vertex data for a batch of quads. */
function quadBuffer(maxQuads: number, withSurfaceNormal: boolean) {
  const g = new THREE.BufferGeometry()
  const v = maxQuads * 4
  const attr = (k: number) => new THREE.BufferAttribute(new Float32Array(v * k), k).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position', attr(3))
  g.setAttribute('aC', attr(3))
  g.setAttribute('aN', attr(3))
  g.setAttribute('aR', attr(1))
  if (withSurfaceNormal) g.setAttribute('aSN', attr(3))
  const idx: number[] = []
  for (let q = 0; q < maxQuads; q++) idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3)
  g.setIndex(idx)
  g.setDrawRange(0, 0)
  return g
}

/** Writes one quad's four corners and the window it belongs to. */
function putQuad(g: THREE.BufferGeometry, q: number, corners: THREE.Vector3[], win: (typeof WINDOWS)[number], sn?: THREE.Vector3) {
  const pos = g.attributes.position as THREE.BufferAttribute
  const aC = g.attributes.aC as THREE.BufferAttribute
  const aN = g.attributes.aN as THREE.BufferAttribute
  const aR = g.attributes.aR as THREE.BufferAttribute
  const aSN = g.attributes.aSN as THREE.BufferAttribute | undefined
  for (let i = 0; i < 4; i++) {
    const k = q * 4 + i
    pos.setXYZ(k, corners[i].x, corners[i].y, corners[i].z)
    aC.setXYZ(k, win.c.x, win.c.y, win.c.z)
    aN.setXYZ(k, win.n.x, win.n.y, win.n.z)
    aR.setX(k, win.r)
    if (aSN && sn) aSN.setXYZ(k, sn.x, sn.y, sn.z)
  }
}

function markDirty(g: THREE.BufferGeometry, quads: number) {
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name] as THREE.BufferAttribute
    a.clearUpdateRanges()
    a.addUpdateRange(0, quads * 4 * a.itemSize)
    a.needsUpdate = true
  }
  g.setDrawRange(0, quads * 6)
}

const tmpV = new THREE.Vector3()
const tmpSide = new THREE.Vector3()
const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
const HALL_CENTRE = new THREE.Vector3(HALL.x, BOX.floor + 2, (BOX.minZ + BOX.maxZ) / 2)

export function WindowSunlight() {
  const quality = useStore((s) => s.quality)
  const mode = QUALITY[quality].windowSun
  const size = useThree((s) => s.size)
  const viewport = useThree((s) => s.viewport)

  const parts = useMemo(() => {
    const sun = { value: new THREE.Vector3(0, 1, 0) }
    // the reveal clips slanting light on both faces of the wall; a little less than its real depth, so the
    // patches stay generous at a low sun
    const halfT = { value: REVEAL_DEPTH / 2 }
    const time = { value: 0 }
    const boxMin = { value: new THREE.Vector3(BOX.minX, BOX.floor, BOX.minZ) }
    const boxMax = { value: new THREE.Vector3(BOX.maxX, BOX.ceiling, BOX.maxZ) }

    const patchGeo = quadBuffer(N * PLANES.length, true)
    const patchMat = new THREE.ShaderMaterial({
      vertexShader: patchVert,
      fragmentShader: patchFrag,
      uniforms: { uSun: sun, uHalfT: halfT, uColor: { value: new THREE.Color() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.DstColorFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      // quads are wound either way depending on the surface
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      fog: false,
    })
    const patches = new THREE.Mesh(patchGeo, patchMat)
    patches.frustumCulled = false
    // the first transparent object: before the incense haze and the shafts
    patches.renderOrder = -2

    const beamGeo = quadBuffer(N, false)
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      uniforms: { uSun: sun, uHalfT: halfT, uColor: { value: new THREE.Color() }, uBoxMin: boxMin, uBoxMax: boxMax, uTime: time },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    })
    const beams = new THREE.Mesh(beamGeo, beamMat)
    beams.frustumCulled = false
    beams.renderOrder = -1

    const motePos = new Float32Array(MOTES * 3)
    const moteSeed = new Float32Array(MOTES)
    for (let i = 0; i < MOTES; i++) {
      motePos[i * 3] = THREE.MathUtils.lerp(BOX.minX, BOX.maxX, Math.random())
      motePos[i * 3 + 1] = THREE.MathUtils.lerp(BOX.floor, BOX.ceiling, Math.random())
      motePos[i * 3 + 2] = THREE.MathUtils.lerp(BOX.minZ, BOX.maxZ, Math.random())
      moteSeed[i] = Math.random()
    }
    const moteGeo = new THREE.BufferGeometry()
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
    moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 1))
    const moteMat = new THREE.ShaderMaterial({
      vertexShader: moteVert,
      fragmentShader: moteFrag,
      uniforms: {
        uSun: sun,
        uHalfT: halfT,
        uWC: { value: WINDOWS.map((w) => w.c) },
        uWN: { value: WINDOWS.map((w) => w.n) },
        uWR: { value: WINDOWS.map((w) => w.r) },
        uWLit: { value: new Array<number>(N).fill(0) },
        uBoxMin: boxMin,
        uBoxMax: boxMax,
        uTime: time,
        uScale: { value: 800 },
        uColor: { value: new THREE.Color() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    const motes = new THREE.Points(moteGeo, moteMat)
    motes.frustumCulled = false

    const group = new THREE.Group()
    group.add(patches, beams, motes)
    group.userData.dynamic = true
    return { group, patches, beams, motes, sun, time, lastSun: new THREE.Vector3(), lit: new Float32Array(N), beamLen: new Float32Array(N) }
  }, [])

  useEffect(
    () => () => {
      for (const o of [parts.patches, parts.beams, parts.motes]) {
        o.geometry.dispose()
        ;(o.material as THREE.Material).dispose()
      }
    },
    [parts],
  )

  useFrame(({ camera }, dt) => {
    const { group, patches, beams, motes, sun, lit, beamLen } = parts
    // light direction: towards the sun, never below the light's own minimum elevation
    const dir = sun.value
    dir.copy(world.sunDir)
    const ok = Number.isFinite(dir.x + dir.y + dir.z) && dir.lengthSq() > 1e-6
    if (ok) dir.setY(Math.max(dir.y, MIN_ELEVATION)).normalize()
    const strength = ok ? world.sunLight : 0
    const near = camera.position.distanceTo(HALL_CENTRE) < 32
    let any = false
    for (let i = 0; i < N; i++) {
      // fades in as the window turns towards the sun
      lit[i] = strength > 0.01 ? THREE.MathUtils.smoothstep(dir.dot(WINDOWS[i].n), 0.0, 0.15) : 0
      if (lit[i] > 0) any = true
    }
    group.visible = near && any
    if (!group.visible) return
    parts.time.value += dt

    const colour = (out: THREE.Color, gain: number) => out.copy(world.sunColor).multiplyScalar(strength * gain)
    colour((patches.material as THREE.ShaderMaterial).uniforms.uColor.value, PATCH_GAIN)
    colour((beams.material as THREE.ShaderMaterial).uniforms.uColor.value, BEAM_GAIN)
    const mm = motes.material as THREE.ShaderMaterial
    colour(mm.uniforms.uColor.value, MOTE_GAIN)
    const wl = mm.uniforms.uWLit.value as number[]
    for (let i = 0; i < N; i++) wl[i] = lit[i]
    // pixels per metre at unit distance, for the motes' size
    mm.uniforms.uScale.value = (size.height * viewport.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov ?? 50) / 2))
    beams.visible = mode !== 'patches'
    motes.visible = mode === 'full'

    // light travels against `dir`
    const L = tmpV.copy(dir).negate()

    // patches: when the sun has moved, re-project each lit window's opening onto the floor and walls
    if (parts.lastSun.distanceToSquared(dir) > 1e-7 || patches.geometry.drawRange.count === 0) {
      parts.lastSun.copy(dir)
      let q = 0
      for (let i = 0; i < N; i++) {
        const win = WINDOWS[i]
        beamLen[i] = 0
        if (lit[i] <= 0) continue
        // how far the light reaches through the middle of the window
        let exit = Infinity
        for (const pl of PLANES) {
          const along = L.getComponent(pl.axis)
          // the light must travel towards the surface (against its inward normal)
          if (along * pl.n.getComponent(pl.axis) >= -1e-4) continue
          exit = Math.min(exit, (pl.at - win.c.getComponent(pl.axis)) / along)
          let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity
          for (const p of win.rim) {
            const s = (pl.at - p.getComponent(pl.axis)) / along
            const a = p.getComponent(pl.a) + L.getComponent(pl.a) * s
            const b = p.getComponent(pl.b) + L.getComponent(pl.b) * s
            aMin = Math.min(aMin, a); aMax = Math.max(aMax, a); bMin = Math.min(bMin, b); bMax = Math.max(bMax, b)
          }
          // a little margin for the soft edge, then keep to the surface's own rectangle
          aMin = Math.max(aMin - 0.08, pl.min[0]); aMax = Math.min(aMax + 0.08, pl.max[0])
          bMin = Math.max(bMin - 0.08, pl.min[1]); bMax = Math.min(bMax + 0.08, pl.max[1])
          if (aMin >= aMax || bMin >= bMax) continue
          const ab: [number, number][] = [[aMin, bMin], [aMax, bMin], [aMax, bMax], [aMin, bMax]]
          ab.forEach(([a, b], k) => corners[k].setComponent(pl.axis, pl.at).setComponent(pl.a, a).setComponent(pl.b, b))
          putQuad(patches.geometry, q++, corners, win, pl.n)
        }
        beamLen[i] = Number.isFinite(exit) ? exit : 0
      }
      markDirty(patches.geometry, q)
    }

    // shafts: one sheet along each lit beam, turned about the beam's axis to face the camera
    if (beams.visible) {
      let q = 0
      for (let i = 0; i < N; i++) {
        const win = WINDOWS[i]
        if (lit[i] <= 0 || beamLen[i] <= 0) continue
        const side = tmpSide.copy(camera.position).sub(win.c).cross(L)
        if (side.lengthSq() < 1e-6) continue
        side.normalize().multiplyScalar(win.r * 1.6)
        const len = beamLen[i] + win.r * 2
        corners[1].copy(win.c).sub(side)
        corners[2].copy(win.c).sub(side).addScaledVector(L, len)
        corners[3].copy(win.c).add(side).addScaledVector(L, len)
        corners[0].copy(win.c).add(side)
        putQuad(beams.geometry, q++, corners, win)
      }
      markDirty(beams.geometry, q)
    }
  })

  return <primitive object={parts.group} />
}
