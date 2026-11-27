// Physically based materials from the CC0 texture sets in /public/textures.
// Most surfaces use world-space triplanar mapping, so boxes, cylinders and curved shapes all get
// correctly scaled, seamless detail without needing UVs.
import * as THREE from 'three'

const loader = new THREE.TextureLoader()
const cache = new Map<string, { color: THREE.Texture; normal: THREE.Texture; orm: THREE.Texture; avg: THREE.Color }>()

function load(name: string) {
  let set = cache.get(name)
  if (set) return set
  const base = `${import.meta.env.BASE_URL}textures/${name}/`
  const avg = new THREE.Color(0.5, 0.5, 0.5)
  const color = loader.load(`${base}color.jpg`, (t) => {
    // average colour of the texture, used when it only adds detail on top of a tint
    const c = document.createElement('canvas')
    c.width = c.height = 8
    const g = c.getContext('2d')!
    g.drawImage(t.image as CanvasImageSource, 0, 0, 8, 8)
    const d = g.getImageData(0, 0, 8, 8).data
    let r = 0, gr = 0, b = 0
    for (let i = 0; i < d.length; i += 4) {
      r += d[i]
      gr += d[i + 1]
      b += d[i + 2]
    }
    avg.setRGB(r / 64 / 255, gr / 64 / 255, b / 64 / 255, THREE.SRGBColorSpace)
  })
  color.colorSpace = THREE.SRGBColorSpace
  const normal = loader.load(`${base}normal.jpg`)
  const orm = loader.load(`${base}orm.jpg`)
  for (const t of [color, normal, orm]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
  }
  set = { color, normal, orm, avg }
  cache.set(name, set)
  return set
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
    triColor: { value: set.color },
    triNormal: { value: set.normal },
    triOrm: { value: set.orm },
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
        vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTriNormal = normalize(mat3(modelMatrix) * objectNormal);`,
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
        vec3 triN = normalize(vTriNormal);
        triW = pow(abs(triN), vec3(4.0));
        triW /= (triW.x + triW.y + triW.z);
        vec3 tp = vTriPos * triScale;
        triUvX = tp.zy; triUvY = tp.xz; triUvZ = tp.xy;
        vec3 texCol = triSample(triColor).rgb;
        vec3 detailCol = texCol / max(triAvg, vec3(0.04));
        diffuseColor.rgb *= mix(texCol, detailCol, triDetail);
        vec4 orm = triSample(triOrm);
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
        `#include <normal_fragment_maps>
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
          vec3 wn = normalize(nX.zyx * triW.x + nY.xzy * triW.y + nZ.xyz * triW.z);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`,
      )
  }
  mat.customProgramCacheKey = () => `tri-${name}`
  return mat
}

/** UV-mapped PBR material (for geometry whose UVs are laid out in metres, e.g. the curved roofs). */
export function pbrUv(name: string, o: PbrOptions & { repeat?: [number, number] } = {}) {
  const set = load(name)
  const clone = (t: THREE.Texture) => {
    const c = t.clone()
    c.repeat.set(...(o.repeat ?? [1, 1]))
    c.needsUpdate = true
    return c
  }
  const orm = clone(set.orm)
  return new THREE.MeshStandardMaterial({
    map: clone(set.color),
    normalMap: clone(set.normal),
    normalScale: new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1),
    roughnessMap: orm,
    aoMap: orm,
    aoMapIntensity: o.ao ?? 0.8,
    color: o.tint ?? '#ffffff',
    roughness: o.roughness ?? 1,
    metalness: o.metalness ?? 0,
    side: o.side ?? THREE.FrontSide,
  })
}
