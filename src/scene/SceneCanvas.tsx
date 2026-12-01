// The 3D scene. Loaded lazily (see App.tsx) so the intro screen appears before the 3D libraries download.
// shader guards must be installed before any material compiles
import './shaderSafety'
import { Suspense, lazy, useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { initTextures } from './pbr'
import { initPathfinding } from '../lib/pathfinding'
import { PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { Experience } from './Experience'
import { useStore } from '../store'
import { QUALITY } from '../lib/quality'
import { DIAG } from '../lib/diagnostics'
import { scanScene } from './geometrySafety'
import { recordGpu } from '../lib/buildInfo'

// pcfsafe renders a basic (non-comparison) depth map and filters it in the shader, see shaderSafety.ts
const SHADOW_TYPES = { off: THREE.PCFShadowMap, basic: THREE.BasicShadowMap, pcf: THREE.PCFShadowMap, pcfsafe: THREE.BasicShadowMap, vsm: THREE.VSMShadowMap }

/** Performance overlay (FPS, draw calls, GPU time), loaded only when the URL contains ?perf. */
const Perf = lazy(() => import('r3f-perf').then((m) => ({ default: m.Perf })))
const showPerf = new URLSearchParams(location.search).has('perf')

/**
 * Rendered inside <Suspense>: once it mounts every model has loaded. Then wait for the KTX2 textures
 * and the navigation mesh, and compile every shader up front so the first steps do not stutter.
 */
function Ready() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    // development aid: window.__scanGeometry() lists meshes with invalid normals, positions or UVs
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__scanGeometry = () => scanScene(scene)
    let alive = true
    Promise.all([initTextures(gl), initPathfinding().catch((e) => console.warn(e))])
      .then(() => gl.compileAsync(scene, camera).catch(() => undefined))
      .then(() => alive && useStore.getState().setSceneReady(true))
    return () => {
      alive = false
    }
  }, [gl, scene, camera])
  return null
}

export default function SceneCanvas() {
  const quality = useStore((s) => s.quality)
  return (
    <Canvas
      shadows={DIAG.shadows === 'off' ? false : { type: SHADOW_TYPES[DIAG.shadows] }}
      dpr={QUALITY[quality].dpr}
      camera={{ fov: 50, near: 0.1, far: 600, position: [0, 7, 46] }}
      // An opaque canvas: a pixel with alpha below 1 would be blended with the page by the browser's
      // compositor, and with non-premultiplied colour it can show up brighter than it was rendered.
      gl={{ antialias: false, alpha: false, premultipliedAlpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.setClearColor('#120c08', 1)
        recordGpu(gl.getContext())
        gl.shadowMap.type = SHADOW_TYPES[DIAG.shadows]
        // start the texture downloads as early as possible
        void initTextures(gl)
      }}
    >
      {/* step the graphics quality down once if the device cannot keep up (~40 fps) */}
      <PerformanceMonitor
        bounds={() => [40, 120]}
        flipflops={2}
        onDecline={() => {
          const st = useStore.getState()
          if (st.quality === 'high') st.setQuality('medium')
          else if (st.quality === 'medium') st.setQuality('low')
        }}
      />
      <Suspense fallback={null}>
        <Experience />
        <Ready />
      </Suspense>
      {showPerf && (
        <Suspense fallback={null}>
          <Perf position="bottom-left" />
        </Suspense>
      )}
    </Canvas>
  )
}
