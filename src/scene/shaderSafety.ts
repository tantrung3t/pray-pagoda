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
// - NaN/Inf are detected by their bit pattern (exponent bits all set), never with isnan() or a
//   comparison: the Direct3D shader compiler used by ANGLE (Chrome on Windows) may optimise isnan()
//   and `abs(x) < 1e30` away, and Direct3D's min/max return the non-NaN operand, so clamp(NaN, 0, max)
//   yields max. A NaN that reached the old guard could therefore come out as the brightest white.
//   Invalid values are replaced before any clamp, min or max.
// - Every light's colour after the shadow lookup, the shadow value itself (saturated, NaN = in
//   shadow) and the accumulated reflected light are sanitised the same way, so an invalid value from
//   the shadow path cannot spread into the lighting.
//
// ?debug=nan replaces the colour guard with a detector: NaN/Inf magenta, negative yellow,
// extremely bright cyan; ?debug=guarded runs the detector after the guard. ?debug=shadow, nanraw and
// nantest are described in lib/diagnostics.ts. ?normalmaps=off and ?orm=off strip those maps from every
// built-in material.
import * as THREE from 'three'
import { DIAG } from '../lib/diagnostics'

/** Brightest colour any shader may output (the visible sun disc is capped at this). */
export const MAX_RADIANCE = 16384

/**
 * Lighting bounds (luminance). Shaded surfaces are lit only by the sky (environment map) and the
 * hemisphere light, so bounding the environment radiance bounds them; a single specular highlight of
 * a light may be bright (a sun glint) but never thousands of times brighter than the light itself.
 */
export const LIGHT_LIMITS = {
  /** environment radiance and irradiance/PI reaching any surface, after environmentIntensity */
  env: 2,
  /** specular reflection of one direct light (sun, moon, lamp) */
  directSpecular: 16,
  /** minimum perceptual roughness for lighting (three's own minimum is 0.045) */
  roughness: 0.08,
}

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

/**
 * Bit-pattern tests for NaN and Inf (the exponent bits are all set), usable inside main(). Unlike
 * isnan() they cannot be optimised away, and the ternary selects without arithmetic on the bad value.
 */
export const SS_MACROS = /* glsl */ `
#ifndef SS_MACROS
#define SS_MACROS
#define SS_BAD( x ) ( ( floatBitsToUint( x ) & 0x7f800000u ) == 0x7f800000u )
#define SS_FIX( x ) ( SS_BAD( x ) ? 0.0 : ( x ) )
#define SS_BAD3( v ) ( SS_BAD( ( v ).x ) || SS_BAD( ( v ).y ) || SS_BAD( ( v ).z ) )
#define SS_FIX3( v ) vec3( SS_FIX( ( v ).x ), SS_FIX( ( v ).y ), SS_FIX( ( v ).z ) )
#define SS_SHADOW( s ) ( SS_BAD( s ) ? 0.0 : clamp( ( s ), 0.0, 1.0 ) )
#endif
`

const COLOR_GUARD = /* glsl */ `
	{
		// shaderSafety: no NaN, Inf or negative colour reaches the output (NaN/Inf replaced before the clamp)
		vec4 safeC = gl_FragColor;
		safeC = vec4( SS_FIX( safeC.r ), SS_FIX( safeC.g ), SS_FIX( safeC.b ), SS_BAD( safeC.a ) ? 1.0 : safeC.a );
		gl_FragColor = vec4( clamp( safeC.rgb, 0.0, ${MAX_RADIANCE.toFixed(1)} ), ${DIAG.probe ? 'safeC.a' : 'clamp( safeC.a, 0.0, 1.0 )'} );
	}
`

const COLOR_DEBUG = /* glsl */ `
	{
		// shaderSafety debug: paint invalid values
		vec4 dbgC = gl_FragColor;
		if ( SS_BAD3( dbgC.rgb ) || SS_BAD( dbgC.a ) ) gl_FragColor = vec4( 1.0, 0.0, 1.0, 1.0 );
		else if ( min( dbgC.r, min( dbgC.g, dbgC.b ) ) < - 1e-4 ) gl_FragColor = vec4( 1.0, 1.0, 0.0, 1.0 );
		else if ( max( dbgC.r, max( dbgC.g, dbgC.b ) ) > 4096.0 ) gl_FragColor = vec4( 0.0, 1.0, 1.0, 1.0 );
	}
`

// ?debug=preencode: the value about to be sRGB-encoded by a postprocessing pass (ENCODE_OUTPUT is
// defined only in postprocessing's materials), before the colour guard: NaN/Inf magenta, negative yellow
const PRE_ENCODE_DEBUG = /* glsl */ `
#ifdef ENCODE_OUTPUT
	{
		vec4 peC = gl_FragColor;
		if ( SS_BAD3( peC.rgb ) ) gl_FragColor = vec4( 1.0, 0.0, 1.0, 1.0 );
		else if ( min( peC.r, min( peC.g, peC.b ) ) < 0.0 ) gl_FragColor = vec4( 1.0, 1.0, 0.0, 1.0 );
	}
#endif
`

/**
 * NaN-free sRGB encoding, replacing three's sRGBTransferOETF (which linearToOutputTexel calls for every
 * material and every postprocessing pass that renders to the screen). Three's version is
 * mix( pow( c, 1/2.4 ) * 1.055 - 0.055, c * 12.92, c <= 0.0031308 ): pow() of a negative channel is NaN
 * (and pow( 0, y ) is an edge case on some drivers), and mix() computes a * (1 - t) + b * t, so an invalid
 * value of the unused branch survives (NaN * 0 = NaN). Here invalid channels become 0 (bit test) and
 * pow() only sees values >= 1e-6, so both branches are always finite. The same encoding runs inside a
 * merged EffectPass in front of every effect that declares sRGB input (see GradeEffect.tsx).
 */
const SRGB_OETF = 'vec4 sRGBTransferOETF( in vec4 value ) {'
const SRGB_OETF_SAFE = /* glsl */ `${SS_MACROS}
vec4 sRGBTransferOETF( in vec4 value ) {
	vec3 v = max( SS_FIX3( value.rgb ), vec3( 0.0 ) );
	vec3 hi = pow( max( v, vec3( 1e-6 ) ), vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 );
	vec3 lo = v * 12.92;
	return vec4( mix( hi, lo, vec3( lessThanEqual( v, vec3( 0.0031308 ) ) ) ), SS_FIX( value.a ) );
}
vec4 sRGBTransferOETF_unsafe( in vec4 value ) {`

const NORMAL_GUARD = /* glsl */ `
// shaderSafety: a zero or NaN interpolated normal (degenerate geometry) would make every lighting term NaN
if ( SS_BAD3( normal ) || ! ( dot( normal, normal ) > 1e-12 ) ) {
	normal = vec3( 0.0, 0.0, 1.0 );
	nonPerturbedNormal = normal;
}
`

const NORMAL_MAP_GUARD = /* glsl */ `
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_BUMPMAP )
	// shaderSafety: fall back to the unperturbed normal if mapping produced an invalid one, and keep the
	// normal facing the camera so silhouettes do not catch grazing Fresnel reflections
	if ( SS_BAD3( normal ) || ! ( dot( normal, normal ) > 1e-12 ) ) normal = nonPerturbedNormal;
	{
		vec3 safeV = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
		float safeNV = dot( normal, safeV );
		if ( safeNV < 0.05 && dot( nonPerturbedNormal, safeV ) > 0.0 ) normal = normalize( normal + safeV * ( 0.05 - safeNV ) );
	}
#endif
`

// Diagnostics (?debug=hot|env|direct): lit materials can show a single lighting term, and opaque lit
// surfaces write 2 + the luminance of their direct light into alpha, so HdrProbe can tell surfaces in
// shadow apart from lit ones and from the sky. Alpha of opaque surfaces is not used for blending.
const LIGHT_TERM_MARK = '\n#define SS_LIT\n'
const LIGHT_TERM_DEBUG = /* glsl */ `
#ifdef SS_LIT
	{
		vec3 ssDirect = reflectedLight.directDiffuse + reflectedLight.directSpecular;
		vec3 ssEnv = reflectedLight.indirectSpecular;
		#ifdef USE_CLEARCOAT
			ssDirect += clearcoatSpecularDirect * material.clearcoat;
			ssEnv += clearcoatSpecularIndirect * material.clearcoat;
		#endif
		#if SS_LIGHT_TERM == 1
			gl_FragColor.rgb = ssEnv;
		#elif SS_LIGHT_TERM == 2
			gl_FragColor.rgb = ssDirect;
		#endif
		#ifdef OPAQUE
			gl_FragColor.a = 2.0 + luminance( max( ssDirect, vec3( 0.0 ) ) );
		#endif
	}
#endif
`

// Material-level debug views, at the end of the lighting (needs the SS_LIT marker).
// SS_RAW_BAD is set in lights_fragment_end before the reflected light is sanitised.
const MATERIAL_DEBUG: Record<'shadow' | 'nanraw' | 'nantest', string> = {
  // the raw shadow value of the first shadow-casting directional light (the sun or the moon)
  shadow: /* glsl */ `
#ifdef SS_LIT
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	{
		float ssSh = receiveShadow ? getShadowRaw( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0;
		gl_FragColor = SS_BAD( ssSh ) ? vec4( 1.0, 0.0, 1.0, 1.0 ) : vec4( vec3( clamp( ssSh, 0.0, 1.0 ) ), 1.0 );
	}
	#else
		gl_FragColor = vec4( 0.0, 0.0, 1.0, 1.0 );
	#endif
#endif
`,
  // NaN/Inf before any guard: magenta in the lighting, cyan in the shadow lookup
  nanraw: /* glsl */ `
#ifdef SS_LIT
	if ( ssRawBad || ssOutRawBad ) gl_FragColor = vec4( 1.0, 0.0, 1.0, 1.0 );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	if ( receiveShadow && SS_BAD( getShadowRaw( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ) ) ) gl_FragColor = vec4( 0.0, 1.0, 1.0, 1.0 );
	#endif
#endif
`,
  // a NaN in every lit surface that gets no direct light, after all lighting guards: the colour
  // guards must turn it black
  nantest: /* glsl */ `
#ifdef SS_LIT
	if ( dot( reflectedLight.directDiffuse, vec3( 1.0 ) ) < 1e-3 ) gl_FragColor.rgb = vec3( uintBitsToFloat( 0x7fc00000u ) );
#endif
`,
}

// Scales a colour down so its luminance does not exceed a limit (keeps the hue; NaN-safe via the guard).
const CAP_LUM = /* glsl */ `
${SS_MACROS}
#ifndef SS_CAP_LUM
#define SS_CAP_LUM
vec3 ssCapLum( const in vec3 c, const in float limit ) {
	vec3 v = max( SS_FIX3( c ), vec3( 0.0 ) );
	float l = dot( v, vec3( 0.2126, 0.7152, 0.0722 ) );
	return l > limit ? v * ( limit / l ) : v;
}
#endif
`

/**
 * Sanitises the shadow path and the lighting sums (see the header). getShadow is renamed getShadowRaw
 * and wrapped, so the debug views can still read the raw value; point-light shadows are cleaned in place.
 */
function installLightingSanitizer() {
  // shadow lookups: NaN counts as "in shadow", anything else is saturated
  const pars = 'shadowmap_pars_fragment'
  replaceChunk(pars, 'float getShadow( sampler2DShadow shadowMap,', 'float getShadowRaw( sampler2DShadow shadowMap,')
  replaceChunk(pars, 'float getShadow( sampler2D shadowMap,', 'float getShadowRaw( sampler2D shadowMap,')
  {
    // the wrapper goes after the raw functions, in front of the sun-light block that calls getShadow
    const src = CHUNK[pars]
    const at = src.lastIndexOf('#if NUM_SUN_LIGHT_SHADOWS > 0', src.indexOf('float getSunShadow('))
    if (at < 0) throw new Error('shaderSafety: getSunShadow block not found')
    const wrapper = `
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			return SS_SHADOW( getShadowRaw( shadowMap, shadowMapSize, shadowIntensity, shadowBias, shadowRadius, shadowCoord ) );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			return SS_SHADOW( getShadowRaw( shadowMap, shadowMapSize, shadowIntensity, shadowBias, shadowRadius, shadowCoord ) );
		}
	#endif
`
    CHUNK[pars] = src.slice(0, at) + wrapper + src.slice(at)
  }
  {
    // point light shadows: sanitise their result in place
    const src = CHUNK[pars]
    const at = src.indexOf('float getPointShadow(')
    if (at < 0) throw new Error('shaderSafety: getPointShadow not found')
    CHUNK[pars] = src.slice(0, at) + src.slice(at).split('return mix( 1.0, shadow, shadowIntensity );').join('return SS_SHADOW( mix( 1.0, SS_SHADOW( shadow ), shadowIntensity ) );')
  }
  CHUNK[pars] = SS_MACROS + CHUNK[pars]

  // every light's colour after the shadow multiply, before it is used
  replaceChunk(
    'lights_fragment_begin',
    'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
    'directLight.color = clamp( SS_FIX3( directLight.color ), 0.0, 65504.0 );\n\t\tRE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
  )
  CHUNK.lights_fragment_begin = SS_MACROS + CHUNK.lights_fragment_begin

  // the accumulated light, and the final outgoing light of every material
  CHUNK.lights_fragment_end += `
${SS_MACROS}
	reflectedLight.directDiffuse = SS_FIX3( reflectedLight.directDiffuse );
	reflectedLight.directSpecular = SS_FIX3( reflectedLight.directSpecular );
	reflectedLight.indirectDiffuse = SS_FIX3( reflectedLight.indirectDiffuse );
	reflectedLight.indirectSpecular = SS_FIX3( reflectedLight.indirectSpecular );
`
  CHUNK.opaque_fragment = `${SS_MACROS}\noutgoingLight = SS_FIX3( outgoingLight );\n${CHUNK.opaque_fragment}`
}

/**
 * Bounds on the physically based lighting terms. Without them a few view-dependent pixels can reach
 * hundreds or thousands: the GGX distribution of a near-mirror (roughness 0.045 gives a peak of ~8e4)
 * seen at a grazing angle, or a bright texel of the environment map reflected under full Fresnel.
 * Finite values pass every NaN guard, and tone mapping plus bloom turn them into white blobs.
 */
function installLightingGuards() {
  const f = (x: number) => x.toFixed(4)
  replaceChunk('lights_physical_fragment', 'material.roughness = max( roughnessFactor, 0.045 );', `material.roughness = max( roughnessFactor, ${f(LIGHT_LIMITS.roughness)} );`)
  replaceChunk(
    'lights_physical_fragment',
    'material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );',
    `material.clearcoatRoughness = max( material.clearcoatRoughness, ${f(LIGHT_LIMITS.roughness)} );`,
  )
  CHUNK.lights_physical_pars_fragment = CAP_LUM + CHUNK.lights_physical_pars_fragment
  replaceChunk(
    'lights_physical_pars_fragment',
    'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
    `reflectedLight.directSpecular += ssCapLum( irradiance * specularBRDF * material.multiScatteringCompensation, ${f(LIGHT_LIMITS.directSpecular)} );`,
  )
  replaceChunk(
    'lights_physical_pars_fragment',
    'clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );',
    `clearcoatSpecularDirect += ssCapLum( ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material ), ${f(LIGHT_LIMITS.directSpecular)} );`,
  )
  CHUNK.envmap_physical_pars_fragment = CAP_LUM + CHUNK.envmap_physical_pars_fragment
  replaceChunk('envmap_physical_pars_fragment', 'return PI * envMapColor.rgb * envMapIntensity;', `return PI * ssCapLum( envMapColor.rgb * envMapIntensity, ${f(LIGHT_LIMITS.env)} );`)
  // getIBLRadiance and the retro-reflection / anisotropy variants
  replaceChunk('envmap_physical_pars_fragment', 'return envMapColor.rgb * envMapIntensity;', `return ssCapLum( envMapColor.rgb * envMapIntensity, ${f(LIGHT_LIMITS.env)} );`)
}

/**
 * ?shadows=pcfsafe: PCF filtering without hardware depth comparison. The renderer uses
 * BasicShadowMap, whose depth texture has no compare mode and nearest filtering (sampled as a plain
 * sampler2D), and the basic lookup is replaced by the same filter as three's PCF (5 Vogel-disk taps
 * rotated by interleaved gradient noise), where each tap compares the 4 nearest texels in the shader
 * and interpolates bilinearly, as the hardware's comparison sampler (sampler2DShadow, Direct3D
 * SampleCmp) would. For GPUs whose comparison sampling is unreliable.
 */
const MANUAL_PCF = /* glsl */ `
	#else // SHADOWMAP_TYPE_BASIC, filtered in the shader (?shadows=pcfsafe)

		float ssShadowTap( sampler2D shadowMap, vec2 size, vec2 uv, float z ) {
			vec2 tc = uv * size - 0.5;
			vec2 f = fract( tc );
			vec2 texel = 1.0 / size;
			vec2 base = ( floor( tc ) + 0.5 ) * texel;
			vec4 d = vec4(
				textureLod( shadowMap, base, 0.0 ).r,
				textureLod( shadowMap, base + vec2( texel.x, 0.0 ), 0.0 ).r,
				textureLod( shadowMap, base + vec2( 0.0, texel.y ), 0.0 ).r,
				textureLod( shadowMap, base + texel, 0.0 ).r
			);
			#ifdef USE_REVERSED_DEPTH_BUFFER
				vec4 lit = step( d, vec4( z ) );
			#else
				vec4 lit = step( vec4( z ), d );
			#endif
			return mix( mix( lit.x, lit.y, f.x ), mix( lit.z, lit.w, f.x ), f.y );
		}

		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {

			float shadow = 1.0;

			shadowCoord.xyz /= shadowCoord.w;

			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif

			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;

			if ( frustumTest ) {

				vec2 radius = shadowRadius / shadowMapSize;
				float phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * PI2;
				float sum = 0.0;
				for ( int i = 0; i < 5; i ++ ) {
					float r = sqrt( ( float( i ) + 0.5 ) / 5.0 );
					float theta = float( i ) * 2.399963229728653 + phi;
					sum += ssShadowTap( shadowMap, shadowMapSize, shadowCoord.xy + vec2( cos( theta ), sin( theta ) ) * r * radius, shadowCoord.z );
				}
				shadow = sum * 0.2;

			}

			return mix( 1.0, shadow, shadowIntensity );

		}

	#endif
`

function installManualPcf() {
  const pars = 'shadowmap_pars_fragment'
  // the basic lookup is the #else branch after the VSM one, up to the sun-light block
  const re = /(#elif defined\( SHADOWMAP_TYPE_VSM \)[\s\S]*?)\n\t#else\b[^\n]*\n[\s\S]*?\n\t#endif\n(?=\s*#if NUM_SUN_LIGHT_SHADOWS > 0)/
  if (!re.test(CHUNK[pars])) {
    const msg = 'shaderSafety: basic shadow lookup not found; ?shadows=pcfsafe falls back to unfiltered basic shadows'
    if (import.meta.env.DEV) throw new Error(msg)
    console.warn(msg)
    return
  }
  CHUNK[pars] = CHUNK[pars].replace(re, (_, vsm: string) => `${vsm}\n${MANUAL_PCF}`)
}

/** Installs the guards once. Must run before the first material compiles. */
export function installShaderSafety() {
  if (installed) return
  installed = true

  const conversion = 'gl_FragColor = linearToOutputTexel( gl_FragColor );'
  const guard = DIAG.sanitize ? COLOR_GUARD : ''
  const detector = DIAG.debugNaN ? COLOR_DEBUG : ''
  const preEncode = DIAG.preEncode ? PRE_ENCODE_DEBUG : ''
  if (guard || detector || preEncode) replaceChunk('colorspace_fragment', conversion, `${SS_MACROS}\n${preEncode}\n${guard}\n${detector}\n${conversion}`)
  // the encoding itself cannot produce NaN (the original stays available as sRGBTransferOETF_unsafe)
  if (DIAG.sanitize) replaceChunk('colorspace_pars_fragment', SRGB_OETF, SRGB_OETF_SAFE)

  if (DIAG.sanitize || DIAG.debugNaN) {
    const begin = 'vec3 nonPerturbedNormal = normal;'
    replaceChunk('normal_fragment_begin', begin, `${begin}\n${SS_MACROS}\n${NORMAL_GUARD}`)
  }
  if (DIAG.sanitize) CHUNK.normal_fragment_maps += `\n${SS_MACROS}\n${NORMAL_MAP_GUARD}`

  // lit materials: SS_LIT marks the end of the lighting; ssRawBad records NaN/Inf before sanitising
  CHUNK.lights_fragment_end += `${LIGHT_TERM_MARK}${SS_MACROS}
	bool ssRawBad = SS_BAD3( reflectedLight.directDiffuse ) || SS_BAD3( reflectedLight.directSpecular ) || SS_BAD3( reflectedLight.indirectDiffuse ) || SS_BAD3( reflectedLight.indirectSpecular );
`
  if (DIAG.shadows === 'pcfsafe') installManualPcf()
  // the shadow functions are renamed (and wrapped) by the sanitiser; keep the raw name available
  if (DIAG.sanitize) installLightingSanitizer()
  else CHUNK.shadowmap_pars_fragment += '\n#define getShadowRaw getShadow\n'
  if (DIAG.lightLimits) installLightingGuards()
  // raw NaN/Inf check of the outgoing light, before the sanitiser's prefix above (for ?debug=nanraw)
  CHUNK.opaque_fragment = `${SS_MACROS}\nbool ssOutRawBad = SS_BAD3( outgoingLight );\n${CHUNK.opaque_fragment}`

  if (DIAG.probe) {
    const term = DIAG.lightTerm === 'env' ? 1 : DIAG.lightTerm === 'direct' ? 2 : 0
    CHUNK.opaque_fragment = `#define SS_LIGHT_TERM ${term}\n${CHUNK.opaque_fragment}\n${LIGHT_TERM_DEBUG}`
  }
  if (DIAG.materialDebug) CHUNK.opaque_fragment = `${CHUNK.opaque_fragment}\n${SS_MACROS}\n${MATERIAL_DEBUG[DIAG.materialDebug]}`

  // diagnostics: strip normal / occlusion-roughness-metalness maps from every built-in material
  if (!DIAG.normalMaps) CHUNK.normal_fragment_maps = ''
  if (!DIAG.orm) {
    CHUNK.aomap_fragment = ''
    CHUNK.roughnessmap_fragment = 'float roughnessFactor = roughness;\n'
    CHUNK.metalnessmap_fragment = 'float metalnessFactor = metalness;\n'
  }
}

installShaderSafety()
