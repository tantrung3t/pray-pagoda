// Physically based materials from the CC0 texture sets in /public/textures.
// Most surfaces use world-space triplanar mapping, so boxes, cylinders and curved shapes all get
// correctly scaled, seamless detail without needing UVs.
import * as THREE from 'three'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import AVERAGES from './textureAverages.json'
import { DIAG } from '../lib/diagnostics'
import { assetUrl, versionUrl } from '../lib/assetUrl'

// Textures are KTX2 (Basis Universal): they stay compressed on the GPU, using several times less
// video memory than JPEGs. Materials are created at import time with neutral 1x1 placeholders; the
// real textures are swapped in once initTextures() has given the loader a renderer.

type Uniform = { value: THREE.Texture }
interface TexSet {
  color: Uniform
  normal: Uniform
  orm: Uniform
  avg: THREE.Color
  /** called once the real textures are in place (for UV-mapped materials that clone them) */
  listeners: (() => void)[]
  loaded: boolean
}

const cache = new Map<string, TexSet>()
/** Loading manager that adds the version query to files the loaders locate themselves (the Basis transcoder). */
export const assetManager = new THREE.LoadingManager()
assetManager.setURLModifier(versionUrl)
let loader: KTX2Loader | null = null
const loads: Promise<void>[] = []

function placeholder(r: number, g: number, b: number) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
  t.needsUpdate = true
  return t
}
const PLACEHOLDER = { color: placeholder(255, 255, 255), normal: placeholder(128, 128, 255), orm: placeholder(255, 255, 0) }

function fetchSet(name: string, set: TexSet) {
  const one = async (map: 'color' | 'normal' | 'orm') => {
    const t = await loader!.loadAsync(assetUrl(`textures/${name}/${map}.ktx2`))
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    t.colorSpace = map === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace
    set[map].value = t
  }
  loads.push(
    Promise.all([one('color'), one('normal'), one('orm')]).then(() => {
      set.loaded = true
      set.listeners.forEach((f) => f())
    }),
  )
}

function load(name: string) {
  let set = cache.get(name)
  if (set) return set
  const avg = (AVERAGES as Record<string, number[]>)[name] ?? [0.5, 0.5, 0.5]
  set = {
    color: { value: PLACEHOLDER.color },
    normal: { value: PLACEHOLDER.normal },
    orm: { value: PLACEHOLDER.orm },
    avg: new THREE.Color().setRGB(avg[0], avg[1], avg[2], THREE.SRGBColorSpace),
    listeners: [],
    loaded: false,
  }
  cache.set(name, set)
  if (loader) fetchSet(name, set)
  return set
}

/** Shared KTX2 loader (also used by the glTF loader for models with KTX2 textures). */
export function ktx2Loader(gl: THREE.WebGLRenderer) {
  void initTextures(gl)
  return loader!
}

/** Call once with the renderer; resolves when every texture set requested so far has loaded. */
export function initTextures(gl: THREE.WebGLRenderer) {
  if (!loader) {
    loader = new KTX2Loader(assetManager).setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(gl)
    for (const [name, set] of cache) fetchSet(name, set)
  }
  return Promise.all(loads).then(() => undefined)
}

export interface PbrOptions {
  /** metres covered by one texture tile */
  scale?: number
  /** multiply the texture by this colour */
  tint?: string
  /**
   * 0 = use the texture colour as is (times tint);
   * 1 = use only the texture's variation around its average, on top of the tint colour
   *     (lets a dark wood texture become red lacquer, or white plaster become ochre)
   */
  detail?: number
  roughness?: number
  metalness?: number
  normalScale?: number
  /** strength of the baked ambient occlusion */
  ao?: number
  side?: THREE.Side
}

/** Triplanar PBR material. */
export function pbr(name: string, o: PbrOptions = {}) {
  const set = load(name)
  const mat = new THREE.MeshStandardMaterial({
    color: o.tint ?? '#ffffff',
    roughness: o.roughness ?? 1,
    metalness: o.metalness ?? 0,
    side: o.side ?? THREE.FrontSide,
  })
  const uniforms = {
    triColor: set.color,
    triNormal: set.normal,
    triOrm: set.orm,
    triScale: { value: 1 / (o.scale ?? 2) },
    triNormalScale: { value: o.normalScale ?? 1 },
    triAo: { value: o.ao ?? 0.8 },
    triDetail: { value: o.detail ?? 0 },
    triAvg: { value: set.avg },
  }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          // world position and normal, including instancing and non-uniform scale (the view-space
          // normal is already corrected for both); normalised per pixel, where a zero vector is caught
          vec4 triWorld = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            triWorld = instanceMatrix * triWorld;
          #endif
          vTriPos = (modelMatrix * triWorld).xyz;
          vTriNormal = (vec4(transformedNormal, 0.0) * viewMatrix).xyz;
        }`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTriPos;
        varying vec3 vTriNormal;
        uniform sampler2D triColor;
        uniform sampler2D triNormal;
        uniform sampler2D triOrm;
        uniform float triScale;
        uniform float triNormalScale;
        uniform float triAo;
        uniform float triDetail;
        uniform vec3 triAvg;
        vec3 triW;
        vec2 triUvX, triUvY, triUvZ;
        vec4 triSample(sampler2D t) {
          return texture2D(t, triUvX) * triW.x + texture2D(t, triUvY) * triW.y + texture2D(t, triUvZ) * triW.z;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        // a zero or NaN normal (degenerate triangle) must not turn the blend weights into 0/0
        vec3 triN = dot(vTriNormal, vTriNormal) > 1e-12 ? normalize(vTriNormal) : vec3(0.0, 1.0, 0.0);
        triW = pow(abs(triN), vec3(4.0));
        triW /= max(triW.x + triW.y + triW.z, 1e-4);
        vec3 tp = vTriPos * triScale;
        triUvX = tp.zy; triUvY = tp.xz; triUvZ = tp.xy;
        vec3 texCol = triSample(triColor).rgb;
        vec3 detailCol = texCol / max(triAvg, vec3(0.04));
        diffuseColor.rgb *= mix(texCol, detailCol, triDetail);
        vec4 orm = ${DIAG.orm ? 'triSample(triOrm)' : 'vec4(1.0, 0.75, 0.0, 1.0)'};
        diffuseColor.rgb *= mix(1.0, orm.r, triAo);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // keep natural surfaces matte: remap the texture roughness into the upper range
        roughnessFactor = clamp(roughnessFactor * (0.55 + 0.6 * orm.g), 0.04, 1.0);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        // ?normalmaps=off (diagnostics): no normal mapping
        !DIAG.normalMaps
          ? ''
          : `#include <normal_fragment_maps>
        {
          // whiteout-blended triplanar normal mapping in world space
          vec3 N = triN * faceDirection;
          vec3 nX = texture2D(triNormal, triUvX).xyz * 2.0 - 1.0;
          vec3 nY = texture2D(triNormal, triUvY).xyz * 2.0 - 1.0;
          vec3 nZ = texture2D(triNormal, triUvZ).xyz * 2.0 - 1.0;
          nX.xy *= triNormalScale; nY.xy *= triNormalScale; nZ.xy *= triNormalScale;
          nX = vec3(nX.xy + N.zy, abs(nX.z) * N.x);
          nY = vec3(nY.xy + N.xz, abs(nY.z) * N.y);
          nZ = vec3(nZ.xy + N.xy, abs(nZ.z) * N.z);
          vec3 wn = nX.zyx * triW.x + nY.xzy * triW.y + nZ.xyz * triW.z;
          // the blend can cancel out to a zero vector: keep the unperturbed normal then
          if (dot(wn, wn) > 1e-12) normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
          else normal = nonPerturbedNormal;
          // keep the normal facing the camera, so silhouettes do not catch grazing sky reflections
          vec3 triV = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
          float triNV = dot(normal, triV);
          if (triNV < 0.05 && dot(nonPerturbedNormal, triV) > 0.0) normal = normalize(normal + triV * (0.05 - triNV));
        }`,
      )
  }
  mat.customProgramCacheKey = () => `tri2-${name}`
  return mat
}

/** UV-mapped PBR material (for geometry whose UVs are laid out in metres, e.g. the curved roofs). */
export function pbrUv(name: string, o: PbrOptions & { repeat?: [number, number] } = {}) {
  const set = load(name)
  const mat = new THREE.MeshStandardMaterial({
    normalScale: new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1),
    aoMapIntensity: o.ao ?? 0.8,
    color: o.tint ?? '#ffffff',
    roughness: o.roughness ?? 1,
    metalness: o.metalness ?? 0,
    side: o.side ?? THREE.FrontSide,
  })
  const apply = () => {
    const clone = (t: THREE.Texture) => {
      const c = t.clone()
      c.repeat.set(...(o.repeat ?? [1, 1]))
      c.needsUpdate = true
      return c
    }
    const orm = clone(set.orm.value)
    mat.map = clone(set.color.value)
    mat.normalMap = clone(set.normal.value)
    mat.roughnessMap = orm
    mat.aoMap = orm
    mat.needsUpdate = true
  }
  if (set.loaded) apply()
  else set.listeners.push(apply)
  return mat
}
