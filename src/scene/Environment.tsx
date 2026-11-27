import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { world, targetHour, updateWorld } from '../lib/world'
import { useStore } from '../store'

type Key = [number, string, string, string, number]
// [hour, zenith, horizon, sun color, sun intensity]
const KEYS: Key[] = [
  [0, '#040816', '#101a36', '#9fb4ff', 0],
  [4.8, '#081028', '#1f2546', '#9fb4ff', 0],
  [5.8, '#2a3a6a', '#d88a6a', '#ff9a5a', 0.4],
  [6.8, '#4f7fc0', '#f2c49a', '#ffcf8a', 1.6],
  [8.5, '#4a86d4', '#cfe2f2', '#fff1d8', 2.6],
  [12, '#3b7ed8', '#c4dcf0', '#ffffff', 3.0],
  [16, '#4682cc', '#dcdccc', '#fff0d0', 2.6],
  [17.4, '#3f5c9a', '#f0a868', '#ffb46a', 1.7],
  [18.2, '#2a3266', '#d0705a', '#ff8a50', 0.6],
  [19.2, '#0e1430', '#3a2a4a', '#9fb4ff', 0],
  [20.5, '#050a1c', '#121c3a', '#9fb4ff', 0],
  [24, '#040816', '#101a36', '#9fb4ff', 0],
]

const tmpA = new THREE.Color()
const tmpB = new THREE.Color()
function sample(h: number, idx: 1 | 2 | 3, out: THREE.Color) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i], b = KEYS[i + 1]
    if (h >= a[0] && h <= b[0]) {
      const t = (h - a[0]) / (b[0] - a[0])
      return out.copy(tmpA.set(a[idx])).lerp(tmpB.set(b[idx]), t)
    }
  }
  return out.set(KEYS[0][idx])
}
function sampleIntensity(h: number) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i], b = KEYS[i + 1]
    if (h >= a[0] && h <= b[0]) return a[4] + (b[4] - a[4]) * ((h - a[0]) / (b[0] - a[0]))
  }
  return 0
}

const skyVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`
const skyFrag = /* glsl */ `
  uniform vec3 uZenith, uHorizon, uSunColor, uSun, uMoon;
  uniform float uNight, uTime, uSunUp;
  varying vec3 vDir;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
  void main(){
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55));
    col = mix(col, uHorizon * 0.8, smoothstep(0.0, -0.2, h));
    float sd = max(dot(d, uSun), 0.0);
    col += uSunColor * (pow(sd, 6.0) * 0.35 + pow(sd, 60.0) * 0.6) * uSunUp;
    col += uSunColor * smoothstep(0.9993, 0.9997, sd) * 6.0 * uSunUp;
    // stars
    vec3 cell = floor(d * 260.0);
    float s = hash(cell);
    float star = step(0.9965, s) * smoothstep(0.0, 0.25, h);
    star *= 0.6 + 0.4 * sin(uTime * (1.0 + s * 3.0) + s * 50.0);
    col += vec3(star) * uNight * 1.4;
    // moon glow
    float md = max(dot(d, uMoon), 0.0);
    col += vec3(0.5, 0.6, 0.9) * pow(md, 30.0) * 0.25 * uNight;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

export const MOON_DIR = new THREE.Vector3(-0.45, 0.55, -0.7).normalize()

export function DayNightEnvironment() {
  const timeMode = useStore((s) => s.timeMode)
  const scene = useThree((s) => s.scene)
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const moonMat = useRef<THREE.MeshBasicMaterial>(null)
  const hourRef = useRef(targetHour(timeMode))
  const fog = useMemo(() => new THREE.Fog('#c4dcf0', 40, 170), [])
  scene.fog = fog

  const uniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3() },
      uMoon: { value: MOON_DIR.clone() },
      uNight: { value: 0 },
      uSunUp: { value: 1 },
      uTime: { value: 0 },
    }),
    [],
  )
  const sunColor = useMemo(() => new THREE.Color(), [])

  useFrame((_, dt) => {
    // ease the current hour toward the target hour (shortest way around the 24h clock)
    const target = targetHour(useStore.getState().timeMode)
    let diff = target - hourRef.current
    if (diff > 12) diff -= 24
    if (diff < -12) diff += 24
    hourRef.current = (hourRef.current + diff * Math.min(1, dt * 1.4) + 24) % 24
    const h = hourRef.current
    updateWorld(h)

    sample(h, 1, uniforms.uZenith.value)
    sample(h, 2, uniforms.uHorizon.value)
    sample(h, 3, sunColor)
    uniforms.uSunColor.value.copy(sunColor)
    uniforms.uSun.value.copy(world.sunDir)
    uniforms.uNight.value = world.night
    uniforms.uSunUp.value = THREE.MathUtils.smoothstep(world.sunDir.y, -0.08, 0.05)
    uniforms.uTime.value += dt
    fog.color.copy(uniforms.uHorizon.value)

    const intensity = sampleIntensity(h)
    if (sun.current) {
      const night = world.night > 0.5
      const dir = night ? MOON_DIR : world.sunDir
      sun.current.position.copy(dir).multiplyScalar(60)
      sun.current.color.copy(night ? tmpA.set('#9fb4ff') : sunColor)
      sun.current.intensity = night ? 0.55 * world.night : intensity
    }
    if (hemi.current) {
      hemi.current.color.copy(uniforms.uZenith.value).lerp(tmpA.set('#ffffff'), 0.35)
      hemi.current.groundColor.set('#4a4030').lerp(tmpA.set('#0a0c14'), world.night)
      hemi.current.intensity = 0.35 + (1 - world.night) * 0.85
    }
    if (moonMat.current) moonMat.current.opacity = world.night
  })

  return (
    <>
      <mesh scale={300} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial vertexShader={skyVert} fragmentShader={skyFrag} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>
      <mesh position={MOON_DIR.clone().multiplyScalar(250)}>
        <sphereGeometry args={[7, 24, 16]} />
        <meshBasicMaterial ref={moonMat} color={[2.2, 2.2, 2]} toneMapped={false} transparent fog={false} />
      </mesh>
      <hemisphereLight ref={hemi} args={['#cfe2f2', '#4a4030', 0.9]} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-32}
        shadow-camera-right={32}
        shadow-camera-top={32}
        shadow-camera-bottom={-32}
        shadow-camera-far={150}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
    </>
  )
}
