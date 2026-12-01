// Measurements of the HDR image for diagnosing over-bright pixels (?debug=hot|env|direct).
//
//   window.__hdrStats()  renders the current view, before post-processing and tone mapping, into a
//                        float target and reports the brightest pixels, separately for the sky and
//                        for lit surfaces in shadow (no direct light), with the object under the
//                        brightest shaded pixel.
//   window.__envStats()  min / max / mean radiance of the sky used for the environment map and of the
//                        prefiltered (PMREM) environment map itself.
//
// Lit opaque surfaces write 2 + the luminance of their direct light into alpha (see shaderSafety.ts).
import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { envDebug } from './Environment'

/** A surface counts as "in shadow" when its direct light is below this luminance. */
const SHADED_DIRECT = 0.02

function luminance(r: number, g: number, b: number) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Samples one mip level of a cube texture (the PMREM) over the whole sphere, as a latitude-longitude
 * image in a float render target, and reads it back.
 */
function readCubeLod(gl: THREE.WebGLRenderer, texture: THREE.Texture, lod: number, w = 128, h = 64) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false })
  const mat = new THREE.ShaderMaterial({
    uniforms: { envMap: { value: texture }, lod: { value: lod } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform samplerCube envMap; uniform float lod; varying vec2 vUv;
      void main() {
        float phi = (vUv.x * 2.0 - 1.0) * 3.14159265;
        float theta = (vUv.y - 0.5) * 3.14159265;
        vec3 dir = vec3(cos(theta) * cos(phi), sin(theta), cos(theta) * sin(phi));
        gl_FragColor = vec4(textureLod(envMap, dir, lod).rgb, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  const scene = new THREE.Scene().add(quad)
  const prev = gl.getRenderTarget()
  gl.setRenderTarget(rt)
  gl.render(scene, new THREE.OrthographicCamera())
  const px = new Float32Array(w * h * 4)
  gl.readRenderTargetPixels(rt, 0, 0, w, h, px)
  gl.setRenderTarget(prev)
  rt.dispose()
  mat.dispose()
  quad.geometry.dispose()
  return px
}

function summarize(px: Float32Array) {
  let max = 0
  let min = Infinity
  let sum = 0
  let n = 0
  const lums: number[] = []
  for (let i = 0; i < px.length; i += 4) {
    const l = luminance(px[i], px[i + 1], px[i + 2])
    max = Math.max(max, l)
    min = Math.min(min, l)
    sum += l
    n++
    lums.push(l)
  }
  lums.sort((a, b) => a - b)
  const pct = (p: number) => (lums.length ? lums[Math.min(lums.length - 1, Math.floor(lums.length * p))] : 0)
  return { min: n ? min : 0, max, mean: n ? sum / n : 0, p99: pct(0.99), p999: pct(0.999), n }
}

export function HdrProbe() {
  const { gl, scene, camera, size } = useThree()
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__hdrStats = (opts: { scale?: number } = {}) => {
      const s = opts.scale ?? 1
      const W = Math.round(size.width * s)
      const H = Math.round(size.height * s)
      const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType })
      const prev = gl.getRenderTarget()
      gl.setRenderTarget(rt)
      gl.clear()
      gl.render(scene, camera)
      const px = new Float32Array(W * H * 4)
      gl.readRenderTargetPixels(rt, 0, 0, W, H, px)
      gl.setRenderTarget(prev)
      rt.dispose()

      const out = {
        size: [W, H],
        maxAll: 0,
        maxSky: 0,
        maxLit: 0,
        maxShaded: 0,
        shadedPixels: 0,
        shadedAbove2: 0,
        shadedAbove4: 0,
        above4: 0,
        above32: 0,
        nonFinite: 0,
        hottestShaded: null as null | { x: number; y: number; lum: number; direct: number; object?: string; material?: string },
      }
      let hot = -1
      for (let i = 0, p = 0; i < px.length; i += 4, p++) {
        const r = px[i], g = px[i + 1], b = px[i + 2], a = px[i + 3]
        if (!Number.isFinite(r + g + b)) {
          out.nonFinite++
          continue
        }
        const l = luminance(r, g, b)
        out.maxAll = Math.max(out.maxAll, l)
        if (l > 4) out.above4++
        if (l > 32) out.above32++
        if (a < 1.5) {
          out.maxSky = Math.max(out.maxSky, l)
          continue
        }
        out.maxLit = Math.max(out.maxLit, l)
        if (a - 2 < SHADED_DIRECT) {
          out.shadedPixels++
          if (l > 2) out.shadedAbove2++
          if (l > 4) out.shadedAbove4++
          if (l > out.maxShaded) {
            out.maxShaded = l
            hot = p
          }
        }
      }
      if (hot >= 0) {
        const x = hot % W
        const y = Math.floor(hot / W)
        const hit = new THREE.Raycaster()
        hit.setFromCamera(new THREE.Vector2(((x + 0.5) / W) * 2 - 1, ((y + 0.5) / H) * 2 - 1), camera)
        const first = hit.intersectObjects(scene.children, true).find((h) => h.object.visible && 'roughness' in (((h.object as THREE.Mesh).material as THREE.Material) ?? {}))
        const mat = first && ((first.object as THREE.Mesh).material as THREE.Material | THREE.Material[])
        const m = Array.isArray(mat) ? mat[0] : mat
        out.hottestShaded = {
          x,
          y: H - 1 - y,
          lum: out.maxShaded,
          direct: px[hot * 4 + 3] - 2,
          object: first ? `${first.object.name || first.object.type} @ ${first.point.toArray().map((v) => v.toFixed(1)).join(',')}` : undefined,
          material: m ? `${m.type}${'roughness' in m ? ` r=${(m as THREE.MeshStandardMaterial).roughness} m=${(m as THREE.MeshStandardMaterial).metalness}` : ''}` : undefined,
        }
      }
      return out
    }

    w.__envStats = () => {
      const env = envDebug.current
      if (!env) return null
      // the sky as rendered into the environment map
      const cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.FloatType })
      const cc = new THREE.CubeCamera(0.1, 2000, cube)
      cc.update(gl, env.envScene)
      const faces = []
      const px = new Float32Array(64 * 64 * 4)
      for (let f = 0; f < 6; f++) {
        gl.readRenderTargetPixels(cube, 0, 0, 64, 64, px, f)
        faces.push(summarize(px))
      }
      cube.dispose()
      const sky = {
        max: Math.max(...faces.map((f) => f.max)),
        mean: faces.reduce((s, f) => s + f.mean, 0) / 6,
        p999: Math.max(...faces.map((f) => f.p999)),
        // +x, -x, +y (zenith), -y (ground), +z, -z
        faceMax: faces.map((f) => +f.max.toFixed(3)),
      }
      // the prefiltered environment map, per mip level (level 0 = mirror, the last = roughest)
      const rt = env.rt()
      const levels = rt ? Math.max(1, rt.texture.mipmaps.length) : 0
      const pmrem = []
      for (let lod = 0; rt && lod < levels; lod++) {
        const st = summarize(readCubeLod(gl, rt.texture, lod))
        pmrem.push({ lod, min: +st.min.toFixed(4), max: +st.max.toFixed(4), mean: +st.mean.toFixed(4) })
      }
      return { sky, pmrem, environmentIntensity: scene.environmentIntensity }
    }
  }, [gl, scene, camera, size])
  return null
}
