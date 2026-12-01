import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { Effect, EffectPass } from 'postprocessing'
import { MAX_RADIANCE } from './shaderSafety'
import { DIAG } from '../lib/diagnostics'

/**
 * Brightest luminance passed on to bloom and tone mapping. Tone mapping shows anything above ~10 as
 * white anyway; the cap only keeps a single bright pixel (a sun glint, a lamp seen through leaves) from
 * blooming into a large white blob. The sun disc still blooms.
 */
const BLOOM_INPUT_MAX = 32

/** Luminance above which ?debug=hot paints a pixel orange (and red above 8x this). */
const HOT = DIAG.hotThreshold.toFixed(3)

/**
 * Replaces NaN/Inf with 0 (detected by bit pattern, before any clamp), clamps the colour to [0, MAX_RADIANCE], limits its luminance to
 * BLOOM_INPUT_MAX and makes the image opaque.
 * Runs as its own pass, so the bloom and tone-mapping passes after it never read an invalid value: a
 * single NaN pixel would otherwise be smeared over a large area by the bloom blur.
 *
 * With ?debug=hot it shows the luminance before tone mapping in bands of distinct colours: below 0.5
 * dark grey, 0.5-2 blue, 2 to the threshold green, above it orange, above 8x the threshold red, and
 * NaN/Inf magenta. No band is shown as white or light grey, so a white pixel in this view comes from
 * after this pass.
 */
class SanitizeEffect extends Effect {
  constructor() {
    super(
      'SanitizeEffect',
      /* glsl */ `
      // NaN/Inf by bit pattern: isnan() may be optimised away on Direct3D, and clamp(NaN) may return the
      // upper bound there, which would turn a NaN pixel into the brightest white
      float sanitizeChannel(float x) { return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u ? 0.0 : x; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        bool bad = (floatBitsToUint(inputColor.r) & 0x7f800000u) == 0x7f800000u
          || (floatBitsToUint(inputColor.g) & 0x7f800000u) == 0x7f800000u
          || (floatBitsToUint(inputColor.b) & 0x7f800000u) == 0x7f800000u;
        vec3 c = vec3(sanitizeChannel(inputColor.r), sanitizeChannel(inputColor.g), sanitizeChannel(inputColor.b));
        c = clamp(c, 0.0, ${MAX_RADIANCE.toFixed(1)});
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        ${DIAG.lightLimits ? `if (lum > ${BLOOM_INPUT_MAX.toFixed(1)}) c *= ${BLOOM_INPUT_MAX.toFixed(1)} / lum;` : ''}
        ${
          DIAG.hot
            ? `// luminance bands in clearly distinct colours (they pass through tone mapping and the grade)
        if (bad) c = vec3(1.5, 0.0, 1.5);
        else if (lum > ${HOT} * 8.0) c = vec3(1.5, 0.0, 0.0);
        else if (lum > ${HOT}) c = vec3(1.5, 0.45, 0.0);
        else if (lum > 2.0) c = vec3(0.0, 0.9, 0.0);
        else if (lum > 0.5) c = vec3(0.0, 0.15, 1.2);
        else c = vec3(0.03 + 0.1 * lum);`
            : ''
        }
        outputColor = vec4(c, 1.0);
      }`,
    )
  }
}

export function SanitizePass() {
  const camera = useThree((s) => s.camera)
  const pass = useMemo(() => new EffectPass(camera, new SanitizeEffect()), [camera])
  useEffect(() => () => pass.dispose(), [pass])
  return <primitive object={pass} dispose={null} />
}
