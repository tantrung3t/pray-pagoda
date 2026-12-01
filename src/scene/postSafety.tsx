// NaN-proof anti-aliasing and the last line of defence of the post-processing chain.
//
// - SafeSMAAEffect: postprocessing's SMAA with a guarded neighbourhood blend. The original divides the
//   blending weights by their sum without checking it, and its result replaces the colour outright
//   (BlendFunction.SRC), so an invalid value there would reach the screen unfiltered.
// - SafeFXAAEffect: FXAA whose result is checked the same way (selectable with ?aa=fxaa).
// - FinalGuardEffect: the very last effect of the chain. Every channel that is NaN/Inf (bit test) becomes
//   0 and the colour is clamped to [0, 1], after tone mapping, grading, anti-aliasing and the vignette.
// - PostProbe (?debug=post): checks the colour after each post stage and marks the first stage where it
//   became invalid (NaN/Inf, negative, or above 1 after tone mapping); the final guard paints those pixels.
//
// Note on ordering: postprocessing's EffectPass sorts merged effects by their attributes, so SMAA and
// FXAA (convolution effects) always run FIRST in their pass, on the HDR colour, before tone mapping -
// whatever their position in the JSX. Effects without attributes (everything else here) keep their order.
import { useEffect, useMemo } from 'react'
import { BlendFunction, Effect, FXAAEffect, SMAAEffect } from 'postprocessing'
import type { AAMode } from '../lib/diagnostics'

/** GLSL: NaN/Inf by bit pattern (isnan() may be optimised away on Direct3D, min/max drop NaN there). */
const BAD = /* glsl */ `
#ifndef PS_BAD
#define PS_BAD( x ) ( ( floatBitsToUint( x ) & 0x7f800000u ) == 0x7f800000u )
#endif
`

/** Replaces each invalid channel of `c` with the same channel of `fallback` if that is valid, else 0. */
const FIX_WITH = /* glsl */ `
float psFixWith( float x, float fallback ) { return PS_BAD( x ) ? ( PS_BAD( fallback ) ? 0.0 : fallback ) : x; }
vec4 psFixWith( vec4 c, vec4 fallback ) {
  return vec4( psFixWith( c.r, fallback.r ), psFixWith( c.g, fallback.g ), psFixWith( c.b, fallback.b ), psFixWith( c.a, fallback.a ) );
}
`

/** The original SMAA normalisation: a zero sum would give 0/0 = NaN. */
const SMAA_NORMALISE = 'blendingWeight/=dot(blendingWeight,vec2(1.0));'
const SMAA_NORMALISE_SAFE =
  'blendingWeight=clamp(blendingWeight,0.0,1.0);float psSum=dot(blendingWeight,vec2(1.0));if(!(psSum>1e-5)){outputColor=inputColor;return;}blendingWeight/=psSum;'
const SMAA_OUTPUT = 'outputColor=color;}'
const SMAA_OUTPUT_SAFE = 'outputColor=psFixWith(color,inputColor);}'

/**
 * SMAA with a guarded blend: weights clamped to [0, 1], a zero (or invalid) weight sum keeps the input
 * colour, and any invalid channel of the result falls back to the input colour.
 * `forceZeroWeights` (?smaazero) forces the zero-sum case on every edge pixel, to test the guard;
 * `unguarded` keeps the original blend (for comparison, with ?aa=smaa-raw).
 */
export class SafeSMAAEffect extends SMAAEffect {
  readonly guarded: boolean

  constructor({ forceZeroWeights = false, unguarded = false } = {}) {
    super()
    const src = this.getFragmentShader()!
    const zero = forceZeroWeights ? 'blendingWeight=vec2(0.0);' : ''
    if (src.includes(SMAA_NORMALISE) && src.endsWith(SMAA_OUTPUT)) {
      const normalise = (unguarded ? SMAA_NORMALISE : SMAA_NORMALISE_SAFE).replace('blendingWeight', `${zero}blendingWeight`)
      let patched = src.replace(SMAA_NORMALISE, normalise)
      if (!unguarded) patched = `${BAD}${FIX_WITH}${patched.slice(0, -SMAA_OUTPUT.length)}${SMAA_OUTPUT_SAFE}`
      this.setFragmentShader(patched)
      this.guarded = !unguarded
    } else {
      // a postprocessing update changed the shader: keep it as it is, the final guard still applies
      console.warn('postSafety: SMAA blend shader not recognised; blend guard not installed')
      this.guarded = false
    }
  }
}

/** FXAA whose result falls back to the input colour channel-wise when invalid. */
export class SafeFXAAEffect extends FXAAEffect {
  constructor() {
    super()
    const src = this.getFragmentShader()!
    const call = 'outputColor=fxaa(inputColor,uv);'
    if (src.includes(call)) this.setFragmentShader(`${BAD}${FIX_WITH}${src.replace(call, 'outputColor=psFixWith(fxaa(inputColor,uv),inputColor);')}`)
    else console.warn('postSafety: FXAA shader not recognised; guard not installed')
  }
}

/** Colours of ?debug=post, by stage (index = probe stage). */
export const POST_STAGES = [
  { name: 'input / anti-aliasing', color: [1, 0, 1] },
  { name: 'tone mapping', color: [1, 0, 0] },
  { name: 'grade', color: [1, 1, 0] },
  { name: 'vignette', color: [0, 1, 1] },
] as const

/**
 * ?debug=post: tests the colour after one stage. The first stage that finds an invalid colour records
 * itself in alpha (10 + stage); alpha is passed through unchanged by every effect of the chain. Before
 * tone mapping (stage 0) only NaN/Inf and negative values count, afterwards also values above 1.
 */
class PostProbeEffect extends Effect {
  constructor(stage: number) {
    super(
      'PostProbeEffect',
      /* glsl */ `${BAD}
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        bool bad = PS_BAD( c.r ) || PS_BAD( c.g ) || PS_BAD( c.b ) || min( c.r, min( c.g, c.b ) ) < -1e-4;
        ${stage > 0 ? 'bad = bad || max( c.r, max( c.g, c.b ) ) > 1.001;' : ''}
        float a = inputColor.a;
        if ( bad && !( a > 9.5 ) ) a = ${(10 + stage).toFixed(1)};
        outputColor = vec4( c, a );
      }`,
      { blendFunction: BlendFunction.SRC },
    )
  }
}

/**
 * The last effect of the chain: NaN/Inf become 0 (bit test, before any clamp), then the colour is
 * clamped to [0, 1] and made opaque. With ?debug=post it paints the stage marks of the probes, and
 * shows the rest of the image dimmed.
 */
class FinalGuardEffect extends Effect {
  constructor(debugPost: boolean) {
    const paint = POST_STAGES.map((s, i) => `if ( stage == ${i} ) c = vec3( ${s.color.map((x) => x.toFixed(1)).join(', ')} );`).join('\n          else ')
    super(
      'FinalGuardEffect',
      /* glsl */ `${BAD}
      float psFix( float x ) { return PS_BAD( x ) ? 0.0 : x; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = vec3( psFix( inputColor.r ), psFix( inputColor.g ), psFix( inputColor.b ) );
        c = clamp( c, 0.0, 1.0 );
        ${
          debugPost
            ? `c *= 0.45;
        float a = inputColor.a;
        if ( a > 9.5 && !PS_BAD( a ) ) {
          int stage = int( a - 10.0 + 0.5 );
          ${paint}
        }
        // a NaN that the final guard itself catches: white-magenta
        if ( PS_BAD( inputColor.r ) || PS_BAD( inputColor.g ) || PS_BAD( inputColor.b ) ) c = vec3( 1.0, 0.6, 1.0 );`
            : ''
        }
        outputColor = vec4( c, 1.0 );
      }`,
      // SRC: the result replaces the colour (NORMAL would mix it with the input, and NaN * 0 is NaN)
      { blendFunction: BlendFunction.SRC },
    )
  }
}

export function FinalGuard({ debugPost = false }: { debugPost?: boolean }) {
  const effect = useMemo(() => new FinalGuardEffect(debugPost), [debugPost])
  useEffect(() => () => effect.dispose(), [effect])
  return <primitive object={effect} dispose={null} />
}

export function PostProbe({ stage }: { stage: number }) {
  const effect = useMemo(() => new PostProbeEffect(stage), [stage])
  useEffect(() => () => effect.dispose(), [effect])
  return <primitive object={effect} dispose={null} />
}

/** The anti-aliasing effect selected with ?aa= (default: guarded SMAA). */
export function AntiAliasing({ mode, forceZeroWeights = false }: { mode: AAMode; forceZeroWeights?: boolean }) {
  const effect = useMemo(() => {
    if (mode === 'fxaa') return new SafeFXAAEffect()
    if (mode === 'smaa' || mode === 'smaa-raw') return new SafeSMAAEffect({ forceZeroWeights, unguarded: mode === 'smaa-raw' })
    return null
  }, [mode, forceZeroWeights])
  useEffect(() => () => effect?.dispose(), [effect])
  return effect ? <primitive object={effect} dispose={null} /> : <></>
}
