import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { world, targetHour, updateWorld } from '../lib/world'
import { useStore } from '../store'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { player } from '../lib/player'
import { QUALITY } from '../lib/quality'
import { GRADES, gradeOverride } from '../lib/grade'
import { DIAG } from '../lib/diagnostics'
import { SS_MACROS } from './shaderSafety'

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

// Night layer drawn over the physical sky: deep blue gradient, stars and the moon's glow.
const nightVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`
const nightFrag = /* glsl */ `
  ${SS_MACROS}
  uniform vec3 uZenith, uHorizon, uMoon;
  uniform float uNight, uTime;
  varying vec3 vDir;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
  void main(){
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uZenith, sqrt(clamp(h, 0.0, 1.0)));
    vec3 cell = floor(d * 300.0);
    float s = hash(cell);
    float star = step(0.9968, s) * smoothstep(0.02, 0.25, h) * (0.55 + 0.45 * sin(uTime * (1.0 + s * 3.0) + s * 50.0));
    col += vec3(star) * 1.6;
    float md = max(dot(d, uMoon), 0.0);
    col += vec3(0.45, 0.55, 0.85) * (pow(md, 40.0) * 0.35 + pow(md, 6.0) * 0.06);
    // this layer is blended over the day sky with alpha uNight; a NaN would survive even alpha 0
    // (by bit pattern: isnan() may be optimised away on Direct3D)
    col = SS_FIX3(col);
    gl_FragColor = vec4(col, clamp(uNight, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`

const LIMITS = DIAG.lightLimits
/** Lowest elevation (sine) the sun light shines from; the visible sun may sit lower. */
const MIN_LIGHT_ELEVATION = 0.06

export const MOON_DIR = new THREE.Vector3(-0.45, 0.55, -0.7).normalize()

/**
 * Shader patches that keep three.js's Sky free of NaN/Inf. Several of its operations can leave their
 * mathematical domain by a rounding error on real GPUs (acos of a normalized component slightly above
 * 1, pow of a base that is 0 or slightly negative, a division by a near-zero elevation), and a single
 * NaN pixel spreads through the PMREM blur into all lighting, or through the bloom blur on screen.
 * Each entry is [exact substring in Sky.js, replacement]; a missing substring is reported so a three.js
 * upgrade cannot silently disable the fix.
 */
const SKY_VERTEX_PATCHES: [string, string][] = [
  // a zero-length sun position would make normalize() return NaN
  ['vSunDirection = normalize( sunPosition );', 'vSunDirection = normalize( sunPosition + vec3( 0.0, 1e-6, 0.0 ) );'],
]
const SKY_FRAGMENT_PATCHES: [string, string][] = [
  ['pow( cosTheta, 2.0 )', '( cosTheta * cosTheta )'],
  ['float g2 = pow( g, 2.0 );', 'float g2 = g * g;'],
  ['pow( 1.0 - 2.0 * g * cosTheta + g2, 1.5 )', 'pow( max( 1.0 - 2.0 * g * cosTheta + g2, 1e-4 ), 1.5 )'],
  ['acos( max( 0.0, direction.y ) )', 'acos( clamp( direction.y, 0.0, 1.0 ) )'],
  ['pow( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), -1.253 )', 'pow( max( 93.885 - ( ( zenithAngle * 180.0 ) / pi ), 1.0 ), -1.253 )'],
  [
    'vec3 Lin = pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * ( 1.0 - Fex ), vec3( 1.5 ) );',
    'vec3 Lin = pow( max( vSunE * ( ( betaRTheta + betaMTheta ) / max( vBetaR + vBetaM, vec3( 1e-12 ) ) ) * ( 1.0 - Fex ), vec3( 0.0 ) ), vec3( 1.5 ) );',
  ],
  [
    'pow( vSunE * ( ( betaRTheta + betaMTheta ) / ( vBetaR + vBetaM ) ) * Fex, vec3( 1.0 / 2.0 ) ), clamp( pow( 1.0 - vSunDirection.y, 5.0 ), 0.0, 1.0 ) )',
    'sqrt( max( vSunE * ( ( betaRTheta + betaMTheta ) / max( vBetaR + vBetaM, vec3( 1e-12 ) ) ) * Fex, vec3( 0.0 ) ) ), clamp( pow( max( 1.0 - vSunDirection.y, 0.0 ), 5.0 ), 0.0, 1.0 ) )',
  ],
  ['float theta = acos( direction.y );', 'float theta = acos( clamp( direction.y, -1.0, 1.0 ) );'],
  // just above the horizon the cloud-plane projection overflows to Inf (the clouds are faded out there anyway)
  ['direction.xz / ( direction.y * elevation )', 'direction.xz / ( max( direction.y, 1e-3 ) * elevation )'],
  ['pow( 1.49 - cosTheta * 1.4, 1.5 )', 'pow( max( 1.49 - cosTheta * 1.4, 1e-3 ), 1.5 )'],
]
const SKY_OUTPUT = 'gl_FragColor = vec4( texColor, 1.0 );'

function patchShader(source: string, patches: [string, string][], stage: string) {
  for (const [from, to] of patches) {
    if (!source.includes(from)) {
      const msg = `Sky ${stage} shader patch not applied, substring not found: ${from}`
      if (import.meta.env.DEV) throw new Error(msg)
      console.warn(msg)
      continue
    }
    source = source.split(from).join(to)
  }
  return source
}

/**
 * Brightest luminance of the sky copy rendered into the environment map. At dusk the band of sky
 * around the setting sun reaches ~13 there (measured with __envStats), several times the rest of the
 * sky: reflected under grazing Fresnel by surfaces in shade it made them glow. Direct sunlight comes
 * from the directional light; the environment map only needs the sky's colour and soft gradient.
 */
const ENV_SKY_MAX_LUMINANCE = 4

function configureSky(sky: Sky, maxRadiance: number, maxLuminance = 0) {
  const u = sky.material.uniforms
  u.turbidity.value = 2.2
  u.rayleigh.value = 1.8
  u.mieCoefficient.value = 0.004
  u.mieDirectionalG.value = 0.82
  sky.scale.setScalar(1000)
  const max = maxRadiance.toFixed(1)
  // optional luminance limit that keeps the hue (for the environment-map copy)
  const lumCap =
    maxLuminance > 0
      ? `\t\t\t{ float skyLum = dot( texColor, vec3( 0.2126, 0.7152, 0.0722 ) ); if ( skyLum > ${maxLuminance.toFixed(2)} ) texColor *= ${maxLuminance.toFixed(2)} / skyLum; }\n`
      : ''
  sky.material.onBeforeCompile = (shader) => {
    shader.vertexShader = patchShader(shader.vertexShader, SKY_VERTEX_PATCHES, 'vertex')
    shader.fragmentShader = patchShader(
      shader.fragmentShader,
      [
        ...SKY_FRAGMENT_PATCHES,
        // last line of defence: no NaN/Inf and no radiance beyond what half-float targets hold safely
        [
          SKY_OUTPUT,
          `${SS_MACROS}\n\t\t\ttexColor = SS_FIX3( texColor );\n\t\t\ttexColor = clamp( texColor, 0.0, ${max} );\n${lumCap}\t\t\t${SKY_OUTPUT}`,
        ],
      ],
      'fragment',
    )
  }
  sky.material.customProgramCacheKey = () => `sky-sanitized-${max}-${maxLuminance}`
  return sky
}

/** Access to the environment-map scene for HdrProbe (diagnostics). */
export const envDebug: { current: null | { envScene: THREE.Scene; rt: () => THREE.WebGLRenderTarget | null } } = { current: null }

/**
 * Physical sky (atmospheric scattering) with a day/night cycle. The same sky is rendered into a
 * PMREM environment map whenever the sun moves, so all PBR materials are lit and reflect the
 * current sky. The sun's shadow follows the player to stay crisp.
 */
export function DayNightEnvironment() {
  const timeMode = useStore((s) => s.timeMode)
  const quality = useStore((s) => s.quality)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const moonMat = useRef<THREE.MeshBasicMaterial>(null)
  const hourRef = useRef(targetHour(timeMode))
  const fog = useMemo(() => new THREE.FogExp2('#c4dcf0', 0.0075), [])
  scene.fog = fog

  // the visible sky keeps its bright sun disc for bloom, capped well below the half-float maximum
  const sky = useMemo(() => configureSky(new Sky(), 16384), [])
  const env = useMemo(() => {
    const envSky = configureSky(new Sky(), 64, LIMITS ? ENV_SKY_MAX_LUMINANCE : 0)
    // The environment map lights and is reflected by every material. The sun disc (and its tight
    // forward-scattering halo) is thousands of times brighter than the rest of the sky: on GPUs with
    // half-float render targets it shows up as white sparkles on leaves, roof edges and hair. Direct
    // sunlight already comes from the directional light, so leave the sun out of this copy of the sky.
    envSky.material.uniforms.showSunDisc.value = 0
    envSky.material.uniforms.mieCoefficient.value = 0.0008
    const envScene = new THREE.Scene()
    envScene.add(envSky)
    // the ground below the horizon bounces sunlight back up into shaded verandas and eaves
    const ground = new THREE.Mesh(new THREE.CircleGeometry(5000, 32), new THREE.MeshBasicMaterial({ color: '#000000', side: THREE.DoubleSide }))
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -2
    envScene.add(ground)
    return { envSky, envScene, ground, pmrem: new THREE.PMREMGenerator(gl), rt: null as THREE.WebGLRenderTarget | null, last: new THREE.Vector3(9, 9, 9), lastTime: -1 }
  }, [gl])
  useEffect(() => {
    // force a fresh environment map after (re)mounting: React StrictMode unmounts once in
    // development, and the cleanup below would otherwise leave the scene without sky lighting
    env.last.set(9, 9, 9)
    env.lastTime = -1
    envDebug.current = { envScene: env.envScene, rt: () => env.rt }
    return () => {
      env.rt?.dispose()
      env.rt = null
      scene.environment = null
      env.pmrem.dispose()
    }
  }, [env, scene])

  const uniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uMoon: { value: MOON_DIR.clone() },
      uNight: { value: 0 },
      uTime: { value: 0 },
    }),
    [],
  )
  const sunColor = useMemo(() => new THREE.Color(), [])
  const sunTarget = useMemo(() => new THREE.Object3D(), [])
  const skySun = useMemo(() => new THREE.Vector3(), [])
  const lightDir = useMemo(() => new THREE.Vector3(), [])

  useFrame((_, dt) => {
    // ease the current hour toward the target hour (shortest way around the 24h clock)
    const target = targetHour(useStore.getState().timeMode)
    let diff = target - hourRef.current
    if (diff > 12) diff -= 24
    if (diff < -12) diff += 24
    hourRef.current = (hourRef.current + diff * Math.min(1, dt * 1.4) + 24) % 24
    const h = hourRef.current
    updateWorld(h)

    // physical sky follows the sun; keep it a little below the horizon at night
    // (a non-finite sun direction would poison the sky and, through the environment map, all lighting)
    if (Number.isFinite(world.sunDir.x) && Number.isFinite(world.sunDir.y) && Number.isFinite(world.sunDir.z)) skySun.copy(world.sunDir)
    sky.material.uniforms.sunPosition.value.copy(skySun)
    env.envSky.material.uniforms.sunPosition.value.copy(skySun)

    // re-light the scene from the sky when the sun has moved noticeably (at most twice a second)
    const nowS = performance.now() / 1000
    if (env.last.distanceToSquared(skySun) > 0.0004 && nowS - env.lastTime > 0.5) {
      env.last.copy(skySun)
      env.lastTime = nowS
      // bounce light: warm earth tone, as bright as the sun is high
      const sunUp = Number.isFinite(skySun.y) ? THREE.MathUtils.clamp(skySun.y * 1.6, 0, 1) : 0
      ;(env.ground.material as THREE.MeshBasicMaterial).color.setRGB(0.55, 0.45, 0.32).multiplyScalar(0.05 + sunUp * 0.8)
      const rt = env.pmrem.fromScene(env.envScene, 0, 0.1, 2000)
      env.rt?.dispose()
      env.rt = rt
      // ?env=off: no sky lighting, for diagnosing the environment map on a particular GPU
      scene.environment = DIAG.env ? rt.texture : null
    }
    // the sky model outputs low-dynamic-range values, so its light is boosted to a natural sun:sky ratio
    // (never above 1: the environment sky is already normalised, see ENV_SKY_MAX_LUMINANCE)
    scene.environmentIntensity = Math.min(1, THREE.MathUtils.lerp(0.2, 0.12, world.night))

    sample(h, 1, uniforms.uZenith.value)
    sample(h, 2, uniforms.uHorizon.value)
    sample(h, 3, sunColor)
    uniforms.uNight.value = world.night
    uniforms.uTime.value += dt
    // haze colour: the horizon by day, deep blue at night
    fog.color.copy(uniforms.uHorizon.value).lerp(tmpA.set('#b8c8d8'), (1 - world.night) * (1 - world.golden) * 0.5)
    const g = GRADES[gradeOverride() ?? useStore.getState().grade]
    fog.density = THREE.MathUtils.lerp(0.0032 * g.haze, 0.008, world.night)

    const intensity = sampleIntensity(h)
    const s = sun.current
    if (s) {
      const night = world.night > 0.5
      // Around sunrise and sunset the sun touches the horizon: never light the scene from below it
      // (that lights roof undersides and soffits that should be in shade), and fade the light out as
      // the sun reaches the horizon instead of letting it graze every surface at full strength.
      const dir = night ? MOON_DIR : lightDir.copy(world.sunDir)
      if (!night && LIMITS) dir.setY(Math.max(dir.y, MIN_LIGHT_ELEVATION)).normalize()
      const horizonFade = night || !LIMITS ? 1 : THREE.MathUtils.smoothstep(world.sunDir.y, -0.02, 0.06)
      // centre the shadow camera on the player so shadows stay sharp
      sunTarget.position.copy(player.pos)
      s.position.copy(player.pos).addScaledVector(dir, 60)
      s.color.copy(night ? tmpA.set('#9fb4ff') : sunColor)
      s.intensity = night ? 1.05 * world.night : intensity * 1.05 * horizonFade
      world.sunLight = night ? 0 : intensity * horizonFade
      world.sunColor.copy(sunColor)
    }
    if (hemi.current) {
      // daytime fill: cool skylight from above, warm light bounced off the courtyard from below;
      // at night a cool blue moonlit sky, so the shade stays readable and contrasts with the warm lamps
      hemi.current.color.set('#cfdcf2').lerp(tmpA.set('#a3b8ec'), world.night)
      hemi.current.groundColor.set('#b08860').lerp(tmpA.set('#24211c'), world.night)
      hemi.current.intensity = THREE.MathUtils.lerp(0.2, 0.62, world.night)
    }
    if (moonMat.current) moonMat.current.opacity = world.night
  })

  const shadowSize = QUALITY[quality].shadowMap
  return (
    <>
      <primitive object={sky} />
      <mesh scale={300} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial vertexShader={nightVert} fragmentShader={nightFrag} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} transparent fog={false} />
      </mesh>
      <mesh position={MOON_DIR.clone().multiplyScalar(250)}>
        <sphereGeometry args={[6, 24, 16]} />
        <meshBasicMaterial ref={moonMat} color={[3, 3, 2.8]} toneMapped={false} transparent fog={false} />
      </mesh>
      <hemisphereLight ref={hemi} args={['#bcd2ff', '#2a2418', 0.2]} />
      <directionalLight
        key={shadowSize}
        ref={sun}
        target={sunTarget}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={3}
      />
      <primitive object={sunTarget} />
    </>
  )
}
