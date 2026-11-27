import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const vert = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uHeight;
  uniform float uScale;
  varying float vAlpha;
  void main() {
    float speed = 0.09 + fract(aSeed * 7.31) * 0.05;
    float t = fract(uTime * speed + aSeed);
    vec3 p = position;
    p.y += t * uHeight;
    // smoke curls and spreads out as it rises
    float sway = sin(t * 7.0 + aSeed * 31.0 + uTime * 0.7) * 0.05 + sin(t * 3.1 + uTime * 0.4) * 0.08;
    p.x += sway * (0.3 + t * 2.2) + t * t * 0.25;
    p.z += cos(t * 5.0 + aSeed * 17.0 + uTime * 0.5) * 0.05 * (0.3 + t * 2.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uScale * mix(0.04, 0.42, t) / -mv.z;
    vAlpha = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.6);
  }
`
const frag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColor, a * a * vAlpha * uOpacity);
  }
`

export function Smoke({ count = 40, height = 1.8, opacity = 0.35, color = '#dcd8d0' }: { count?: number; height?: number; opacity?: number; color?: string }) {
  const ref = useRef<THREE.ShaderMaterial>(null)
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) seed[i] = i / count + Math.random() * 0.01
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [count])
  const uniforms = useMemo(
    () => ({
      uTime: { value: Math.random() * 10 },
      uHeight: { value: height },
      uScale: { value: 1 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    }),
    [],
  )
  useFrame(({ gl }, dt) => {
    if (!ref.current) return
    ref.current.uniforms.uTime.value += dt
    ref.current.uniforms.uScale.value = gl.domElement.height / 0.93
    ref.current.uniforms.uOpacity.value = opacity
  })
  return (
    <points geometry={geom} frustumCulled={false}>
      <shaderMaterial ref={ref} vertexShader={vert} fragmentShader={frag} uniforms={uniforms} transparent depthWrite={false} />
    </points>
  )
}
