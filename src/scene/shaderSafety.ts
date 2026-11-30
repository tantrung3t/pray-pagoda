// Global guards in three.js's shader chunks, installed before any material compiles (imported first
// by SceneCanvas). They make every built-in material, every ShaderMaterial that includes the
// standard colour-space chunk (the sky, the night layer) and every postprocessing pass robust against
// invalid values that some GPUs display as white:
//
// - The final colour is cleaned before colour-space conversion: NaN/Inf become 0, negatives become 0,
//   and HDR values are capped below the half-float range. A negative value is not harmless: the sRGB
//   encoding applies pow(x, 1/2.4), which is undefined for x < 0 and returns NaN on many GPUs, and
//   Chrome's compositor shows NaN pixels as white on some of them (SwiftShader and Mesa write 0, so
//   this never shows in headless testing). The colour grade (brightness -0.02 with extra contrast)
//   pushes the darkest pixels - shadows at night, roof undersides, the shaded side of trunks - just
//   below zero, which is exactly where the white artifacts appeared.
// - Shading normals are checked after interpolation and after normal mapping: a zero or NaN normal
//   (degenerate triangles, a broken normal map texel) falls back to the geometric normal, and a
//   normal-mapped normal is kept within the visible hemisphere, so grazing-angle pixels at
//   silhouettes cannot pick up full Fresnel reflections of the bright sky.
//
// ?debug=nan replaces the colour guard with a detector: NaN/Inf magenta, negative yellow,
// extremely bright cyan; ?debug=guarded runs the detector after the guard. ?normalmaps=off and ?orm=off strip those maps from every built-in material.
import * as THREE from 'three'
import { DIAG } from '../lib/diagnostics'

/** Brightest colour any shader may output (the visible sun disc is capped at this, for bloom). */
export const MAX_RADIANCE = 16384

const CHUNK = THREE.ShaderChunk as unknown as Record<string, string>
let installed = false

function replaceChunk(name: string, from: string, to: string) {
  const src = CHUNK[name]
  if (!src || !src.includes(from)) {
    const msg = `shaderSafety: chunk ${name} does not contain the expected code; guard not installed`
    if (import.meta.env.DEV) throw new Error(msg)
    console.warn(msg)
    return
  }
  CHUNK[name] = src.split(from).join(to)
}

const COLOR_GUARD = /* glsl */ `
	{
		// shaderSafety: no NaN, Inf or negative colour reaches the output
		vec4 safeC = gl_FragColor;
		safeC.r = ( ! isnan( safeC.r ) && abs( safeC.r ) < 1e30 ) ? safeC.r : 0.0;
		safeC.g = ( ! isnan( safeC.g ) && abs( safeC.g ) < 1e30 ) ? safeC.g : 0.0;
		safeC.b = ( ! isnan( safeC.b ) && abs( safeC.b ) < 1e30 ) ? safeC.b : 0.0;
		safeC.a = ( ! isnan( safeC.a ) && abs( safeC.a ) < 1e30 ) ? safeC.a : 1.0;
		gl_FragColor = vec4( clamp( safeC.rgb, 0.0, ${MAX_RADIANCE.toFixed(1)} ), clamp( safeC.a, 0.0, 1.0 ) );
	}
`

const COLOR_DEBUG = /* glsl */ `
	{
		// shaderSafety debug: paint invalid values
		vec4 dbgC = gl_FragColor;
		bvec4 dbgBad = bvec4( isnan( dbgC.r ) || ! ( abs( dbgC.r ) < 1e30 ), isnan( dbgC.g ) || ! ( abs( dbgC.g ) < 1e30 ), isnan( dbgC.b ) || ! ( abs( dbgC.b ) < 1e30 ), isnan( dbgC.a ) || ! ( abs( dbgC.a ) < 1e30 ) );
		if ( any( dbgBad ) ) gl_FragColor = vec4( 1.0, 0.0, 1.0, 1.0 );
		else if ( min( dbgC.r, min( dbgC.g, dbgC.b ) ) < - 1e-4 ) gl_FragColor = vec4( 1.0, 1.0, 0.0, 1.0 );
		else if ( max( dbgC.r, max( dbgC.g, dbgC.b ) ) > 4096.0 ) gl_FragColor = vec4( 0.0, 1.0, 1.0, 1.0 );
	}
`

const NORMAL_GUARD = /* glsl */ `
// shaderSafety: a zero or NaN interpolated normal (degenerate geometry) would make every lighting term NaN
if ( ! ( dot( normal, normal ) > 1e-12 ) ) {
	normal = vec3( 0.0, 0.0, 1.0 );
	nonPerturbedNormal = normal;
}
`

const NORMAL_MAP_GUARD = /* glsl */ `
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_BUMPMAP )
	// shaderSafety: fall back to the unperturbed normal if mapping produced an invalid one, and keep the
	// normal facing the camera so silhouettes do not catch grazing Fresnel reflections
	if ( ! ( dot( normal, normal ) > 1e-12 ) ) normal = nonPerturbedNormal;
	{
		vec3 safeV = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
		float safeNV = dot( normal, safeV );
		if ( safeNV < 0.05 && dot( nonPerturbedNormal, safeV ) > 0.0 ) normal = normalize( normal + safeV * ( 0.05 - safeNV ) );
	}
#endif
`

/** Installs the guards once. Must run before the first material compiles. */
export function installShaderSafety() {
  if (installed) return
  installed = true

  const conversion = 'gl_FragColor = linearToOutputTexel( gl_FragColor );'
  const guard = DIAG.sanitize ? COLOR_GUARD : ''
  const detector = DIAG.debugNaN ? COLOR_DEBUG : ''
  if (guard || detector) replaceChunk('colorspace_fragment', conversion, `${guard}\n${detector}\n${conversion}`)

  if (DIAG.sanitize || DIAG.debugNaN) {
    const begin = 'vec3 nonPerturbedNormal = normal;'
    replaceChunk('normal_fragment_begin', begin, `${begin}\n${NORMAL_GUARD}`)
  }
  if (DIAG.sanitize) CHUNK.normal_fragment_maps += NORMAL_MAP_GUARD

  // diagnostics: strip normal / occlusion-roughness-metalness maps from every built-in material
  if (!DIAG.normalMaps) CHUNK.normal_fragment_maps = ''
  if (!DIAG.orm) {
    CHUNK.aomap_fragment = ''
    CHUNK.roughnessmap_fragment = 'float roughnessFactor = roughness;\n'
    CHUNK.metalnessmap_fragment = 'float metalnessFactor = metalness;\n'
  }
}

installShaderSafety()
