// Guards for N8AO's shaders against NaN on GPUs that do not follow IEEE rules (ANGLE on Direct3D).
//
// N8AO reconstructs normals from the depth buffer with normalize(cross(dpdx, dpdy)). Where the two
// tangents are parallel or zero - surfaces seen edge-on such as eave undersides and the thin underside
// of the wall coping, depth discontinuities, the screen border - that is normalize(0) = NaN. In half
// resolution mode the depth-aware upsample then weighs neighbours by dot(normal, ...) and divides by the
// weight sum: NaN, or 0/0 when every weight underflows. The NaN reaches the composite, which multiplies
// the scene colour by it. On Direct3D, isnan() checks may be optimised away and min/max return the
// non-NaN operand, so a later clamp() turns such a pixel into the maximum value: white.
//
// The patch keeps the algorithm and only makes the degenerate cases well-defined: a zero normal falls
// back to "facing the camera", an empty or invalid weight sum falls back to the nearest AO sample, and
// any invalid AO value means "no occlusion". Invalid values are detected by their bit pattern, which no
// compiler can optimise away.
import * as THREE from 'three'
import { DIAG } from '../lib/diagnostics'

const HELPERS = /* glsl */ `
#ifndef SS_N8AO_HELPERS
#define SS_N8AO_HELPERS
bool ssBad( float x ) { return ( floatBitsToUint( x ) & 0x7f800000u ) == 0x7f800000u; }
vec3 ssSafeNormal( vec3 n ) {
  float l2 = dot( n, n );
  if ( ssBad( n.x ) || ssBad( n.y ) || ssBad( n.z ) || ssBad( l2 ) || !( l2 > 1e-24 ) ) return vec3( 0.0, 0.0, 1.0 );
  return n * inversesqrt( l2 );
}
#endif
`

/** [exact source text, replacement]; each is applied wherever it occurs. */
const PATCHES: [string, string][] = [
  ['return normalize(cross(dpdx, dpdy));', 'return ssSafeNormal(cross(dpdx, dpdy));'],
  ['vec3 tangent = normalize(cross(helperVec, normal));', 'vec3 tangent = ssSafeNormal(cross(helperVec, normal));'],
  [
    'float occ = clamp(1.0 - occluded / (totalWeight == 0.0 ? 1.0 : totalWeight), 0.0, 1.0);',
    'float occ = 1.0 - occluded / (totalWeight > 1e-6 ? totalWeight : 1.0);\n      occ = ssBad(occ) ? 1.0 : clamp(occ, 0.0, 1.0);',
  ],
  ['if (totalWeight == 0.0) {\n            texel = texture2D(tDiffuse, vUv);', 'if (ssBad(totalWeight) || !(totalWeight > 1e-5)) {\n            texel = texture2D(tDiffuse, vUv);'],
  ['occlusion = clamp(occlusion, 0.0, 1.0);', 'occlusion = ssBad(occlusion) ? 1.0 : clamp(occlusion, 0.0, 1.0);'],
  ['float finalAo = pow(texel.r, intensity);', 'float finalAo = pow(ssBad(texel.r) ? 1.0 : clamp(texel.r, 0.0, 1.0), intensity);'],
]

const patched = new WeakSet<THREE.ShaderMaterial>()

function patchMaterial(m: THREE.ShaderMaterial) {
  if (patched.has(m)) return
  patched.add(m)
  let src = m.fragmentShader
  let hit = false
  for (const [from, to] of PATCHES) {
    if (src.includes(from)) {
      src = src.split(from).join(to)
      hit = true
    }
  }
  if (!hit) return
  // three.js puts the version, precision and defines in front, so the start is at global scope
  m.fragmentShader = HELPERS + src
  m.needsUpdate = true
}

/**
 * Patches every shader material an N8AO pass currently holds. Cheap after the first call; run it before
 * each render because N8AO creates new materials when its configuration changes.
 */
export function guardN8AOPass(pass: object) {
  if (!DIAG.sanitize) return
  for (const value of Object.values(pass)) {
    if (!value || typeof value !== 'object') continue
    const v = value as { isShaderMaterial?: boolean; material?: { isShaderMaterial?: boolean } }
    if (v.isShaderMaterial) patchMaterial(v as unknown as THREE.ShaderMaterial)
    else if (v.material?.isShaderMaterial) patchMaterial(v.material as unknown as THREE.ShaderMaterial)
  }
}
