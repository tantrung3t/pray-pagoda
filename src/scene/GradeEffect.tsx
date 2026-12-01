import { useEffect, useMemo } from 'react'
import { BlendFunction, Effect } from 'postprocessing'
import * as THREE from 'three'

/**
 * The colour grade after tone mapping, in one effect: brightness/contrast, saturation and a tint.
 *
 * It replaces postprocessing's BrightnessContrastEffect + HueSaturationEffect + our former TintEffect
 * with the same formulas and colour spaces (brightness/contrast works on sRGB-encoded values, saturation
 * and tint on linear ones), so the grades look the same. The stock chain produced the white artifacts
 * seen on Intel/Direct3D:
 *
 * 1. BrightnessContrastEffect declares inputColorSpace sRGB, so its EffectPass encodes the colour to
 *    sRGB first and computes (c + brightness - 0.5) / (1 - contrast) + 0.5. With the 'natural' grade
 *    (brightness -0.02, contrast 0.08) that is -0.065 for black: near-black pixels go negative.
 * 2. HueSaturationEffect expects linear input, so the pass converts back with postprocessing's own
 *    sRGBToLinear: mix( pow( c * 0.9479 + 0.0521, 2.4 ), c * 0.0774, c <= 0.04045 ). For c < -0.055
 *    the base of pow() is negative, pow() returns NaN, and mix() keeps it (NaN * 0 = NaN) although the
 *    linear branch is selected.
 * 3. HueSaturationEffect ends with min( color, 1.0 ). Direct3D's min() returns the non-NaN operand, so
 *    the NaN becomes 1.0: the darkest pixels turn pure white, and no NaN guard after it can tell.
 *
 * Here both conversions evaluate pow() on non-negative values only, and every step is NaN-checked
 * (bit test) and clamped to >= 0; the result is clamped to [0, 1].
 */
class Grade extends Effect {
  constructor(brightness: number, contrast: number, saturation: number, tint: THREE.Vector3) {
    super(
      'GradeEffect',
      /* glsl */ `
      uniform float brightness;
      uniform float contrast;
      uniform float saturation;
      uniform vec3 tint;
      #ifndef GR_BAD
      #define GR_BAD( x ) ( ( floatBitsToUint( x ) & 0x7f800000u ) == 0x7f800000u )
      #endif
      // NaN/Inf channels become 0, then negatives become 0 (in that order: on Direct3D max(NaN, 0) is 0
      // but min(NaN, 1) is 1)
      vec3 gradeFix( vec3 c ) {
        return max( vec3( GR_BAD( c.r ) ? 0.0 : c.r, GR_BAD( c.g ) ? 0.0 : c.g, GR_BAD( c.b ) ? 0.0 : c.b ), vec3( 0.0 ) );
      }
      // sRGB transfer functions whose pow() never sees a negative or zero base
      vec3 gradeToSRGB( vec3 c ) {
        c = gradeFix( c );
        vec3 hi = pow( max( c, vec3( 1e-6 ) ), vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 );
        return mix( hi, c * 12.92, vec3( lessThanEqual( c, vec3( 0.0031308 ) ) ) );
      }
      vec3 gradeToLinear( vec3 c ) {
        c = gradeFix( c );
        vec3 hi = pow( max( c * 0.9478672986 + vec3( 0.0521327014 ), vec3( 1e-6 ) ), vec3( 2.4 ) );
        return mix( hi, c * 0.0773993808, vec3( lessThanEqual( c, vec3( 0.04045 ) ) ) );
      }
      void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
        // brightness and contrast on sRGB values (postprocessing's BrightnessContrastEffect)
        vec3 c = gradeToSRGB( inputColor.rgb );
        c += vec3( brightness - 0.5 );
        c = contrast > 0.0 ? c / ( 1.0 - contrast ) : c * ( 1.0 + contrast );
        c = gradeToLinear( c + vec3( 0.5 ) );
        // saturation on linear values (postprocessing's HueSaturationEffect with hue 0)
        vec3 diff = vec3( ( c.r + c.g + c.b ) / 3.0 ) - c;
        c += saturation > 0.0 ? diff * ( 1.0 - 1.0 / ( 1.001 - saturation ) ) : diff * -saturation;
        c = min( gradeFix( c ), vec3( 1.0 ) );
        // colour cast
        c = min( gradeFix( c * tint ), vec3( 1.0 ) );
        outputColor = vec4( c, inputColor.a );
      }`,
      {
        // SRC: the result replaces the colour (NORMAL would mix it with the input, and NaN * 0 is NaN)
        blendFunction: BlendFunction.SRC,
        uniforms: new Map<string, THREE.Uniform>([
          ['brightness', new THREE.Uniform(brightness)],
          ['contrast', new THREE.Uniform(contrast)],
          ['saturation', new THREE.Uniform(saturation)],
          ['tint', new THREE.Uniform(tint)],
        ]),
      },
    )
  }
}

export function GradeEffect({ brightness, contrast, saturation, tint }: { brightness: number; contrast: number; saturation: number; tint: [number, number, number] }) {
  const [r, g, b] = tint
  const effect = useMemo(() => new Grade(brightness, contrast, saturation, new THREE.Vector3(r, g, b)), [brightness, contrast, saturation, r, g, b])
  useEffect(() => () => effect.dispose(), [effect])
  return <primitive object={effect} dispose={null} />
}
