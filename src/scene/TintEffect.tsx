import { useMemo } from 'react'
import { Effect } from 'postprocessing'
import * as THREE from 'three'

/** Multiplies the final image by a colour (a gentle warm or cool cast). */
class Tint extends Effect {
  constructor(tint: THREE.Vector3) {
    super('TintEffect', 'uniform vec3 tint;\nvoid mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { outputColor = vec4(inputColor.rgb * tint, inputColor.a); }', {
      uniforms: new Map([['tint', new THREE.Uniform(tint)]]),
    })
  }
}

export function TintEffect({ tint }: { tint: [number, number, number] }) {
  const effect = useMemo(() => new Tint(new THREE.Vector3(...tint)), [tint])
  return <primitive object={effect} dispose={null} />
}
