import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { world } from '../lib/world'

const vert = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const frag = /* glsl */ `
  uniform float uTime;
  uniform vec2 uFlow;
  uniform vec3 uSun;
  uniform vec3 uSky;
  uniform vec3 uDeep;
  uniform vec3 uSunColor;
  uniform float uOpacity;
  varying vec3 vWorld;
  void main() {
    float t = uTime;
    // the pattern drifts with the current (zero for still water)
    vec2 p = vWorld.xz - uFlow * t;
    // ripples: sum of sine waves
    vec2 g = vec2(0.0);
    g += vec2(cos(p.x * 1.7 + t * 0.9), sin(p.y * 1.3 + t * 0.7)) * 0.06;
    g += vec2(sin(p.x * 3.1 - p.y * 2.3 + t * 1.6), cos(p.x * 2.7 + p.y * 3.4 - t * 1.3)) * 0.035;
    g += vec2(sin(p.x * 7.0 + t * 2.4), cos(p.y * 6.3 - t * 2.1)) * 0.015;
    vec3 n = normalize(vec3(g.x, 1.0, g.y));
    vec3 v = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    vec3 col = mix(uDeep, uSky, 0.25 + fres * 0.75);
    vec3 h = normalize(uSun + v);
    float spec = pow(max(dot(n, h), 0.0), 120.0);
    col += uSunColor * spec * 1.6;
    gl_FragColor = vec4(col, uOpacity + fres * 0.15);
    #include <colorspace_fragment>
  }
`

const DAY_SKY = new THREE.Color('#9cc4d8')
const NIGHT_SKY = new THREE.Color('#1a2a48')
const GOLD_SKY = new THREE.Color('#e8a06a')
const MOON = new THREE.Vector3(-0.4, 0.6, -0.7).normalize()

/** Stylized water surface material that follows the day/night cycle. */
export function WaterMaterial({ flow = [0, 0], opacity = 0.82, deep = '#1d3b33' }: { flow?: [number, number]; opacity?: number; deep?: string }) {
  const ref = useRef<THREE.ShaderMaterial>(null)
  const deepColor = useMemo(() => new THREE.Color(deep), [deep])
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uFlow: { value: new THREE.Vector2(...flow) },
      uSun: { value: new THREE.Vector3() },
      uSky: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uOpacity: { value: opacity },
    }),
    [],
  )
  useFrame((_, dt) => {
    const u = uniforms
    u.uTime.value += dt
    u.uSun.value.copy(world.night > 0.5 ? MOON : world.sunDir)
    u.uSky.value.copy(DAY_SKY).lerp(GOLD_SKY, world.golden * 0.6).lerp(NIGHT_SKY, world.night)
    u.uDeep.value.copy(deepColor).multiplyScalar(1 - world.night * 0.65)
    u.uSunColor.value.setRGB(1, 0.95 - world.golden * 0.3, 0.85 - world.golden * 0.5).multiplyScalar(world.night > 0.5 ? 0.5 : 1)
  })
  return <shaderMaterial ref={ref} vertexShader={vert} fragmentShader={frag} uniforms={uniforms} transparent />
}
