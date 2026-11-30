import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { Effect, EffectPass } from 'postprocessing'
import { MAX_RADIANCE } from './shaderSafety'

/**
 * Replaces NaN/Inf with 0, clamps the colour to [0, MAX_RADIANCE] and makes the image opaque.
 * Runs as its own pass, so the bloom and tone-mapping passes after it never read an invalid value: a
 * single NaN pixel would otherwise be smeared over a large area by the bloom blur.
 */
class SanitizeEffect extends Effect {
  constructor() {
    super(
      'SanitizeEffect',
      /* glsl */ `
      float sanitizeChannel(float x) { return (!isnan(x) && abs(x) < 1e30) ? x : 0.0; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = vec3(sanitizeChannel(inputColor.r), sanitizeChannel(inputColor.g), sanitizeChannel(inputColor.b));
        outputColor = vec4(clamp(c, 0.0, ${MAX_RADIANCE.toFixed(1)}), 1.0);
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
