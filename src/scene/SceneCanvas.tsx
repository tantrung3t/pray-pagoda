// The 3D scene. Loaded lazily (see App.tsx) so the intro screen appears before the 3D libraries download.
// shader guards must be installed before any material compiles
import './shaderSafety'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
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

// ?quality=...: pin the preset for this visit (diagnostics, measurements)
if (DIAG.quality) useStore.setState({ quality: DIAG.quality })

/**
 * Rendered inside <Suspense>: once it mounts every model has loaded. Then wait for the KTX2 textures
 * and the navigation mesh, and compile every shader up front so the first steps do not stutter.
 */
function Ready() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    // development aid: window.__scanGeometry() lists meshes with invalid normals, positions or UVs
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__scanGeometry = () => scanScene(scene)
    // ?stats: the renderer and scene for automated measurements
    if (DIAG.stats) (window as unknown as Record<string, unknown>).__three = { gl, scene, camera }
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

/**
 * Pixel ratio for a preset. Fixed presets render at the upper bound (capped by the screen's own
 * ratio). Adaptive ones start there and move between the bounds with `factor` (0-1), which the
 * PerformanceMonitor lowers while the frame rate is short and raises again when there is headroom.
 */
function pixelRatio(quality: keyof typeof QUALITY, factor: number) {
  const [min, max] = QUALITY[quality].dpr
  const screen = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const target = QUALITY[quality].adaptiveDpr ? min + (max - min) * factor : max
  // round to a step of 0.05 so small factor changes do not reallocate every render target
  return Math.min(screen, Math.round(target * 20) / 20)
}

export default function SceneCanvas() {
  const quality = useStore((s) => s.quality)
  // resolution factor for adaptive presets; starts at full resolution and resets with the preset
  const [factor, setFactor] = useState(1)
  const monitor = useRef<{ factor: number } | null>(null)
  // the adaptive resolution floor was reached at the previous step down of the frame rate
  const atFloor = useRef(false)
  useEffect(() => {
    // a new preset (chosen in the menu or stepped down) starts at full resolution
    setFactor(1)
    if (monitor.current) monitor.current.factor = 1
    atFloor.current = false
  }, [quality])
  return (
    <Canvas
      shadows={DIAG.shadows === 'off' ? false : { type: SHADOW_TYPES[DIAG.shadows] }}
      dpr={pixelRatio(quality, factor)}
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
      {/* Adaptive presets first trade resolution for frame rate: below ~40 fps the factor steps from
          1 down to 0 (the bottom of the preset's DPR range); only a display faster than 120 Hz with
          frames to spare steps it back up, so a 60 Hz phone never oscillates. Once the
          resolution is at its floor and the frame rate is still short, the preset steps down (high has
          a fixed resolution and steps down at once). A preset pinned with ?quality= keeps its full
          resolution and never steps down. */}
      <PerformanceMonitor
        bounds={() => [40, 120]}
        flipflops={10}
        factor={1}
        step={0.25}
        onChange={(api) => {
          monitor.current = api
          // ?quality= pins the resolution as well, so measurements are repeatable
          if (DIAG.quality) return
          if (QUALITY[useStore.getState().quality].adaptiveDpr) setFactor(api.factor)
        }}
        onDecline={(api) => {
          monitor.current = api
          const st = useStore.getState()
          const floor = !QUALITY[st.quality].adaptiveDpr || atFloor.current
          atFloor.current = api.factor <= 0
          if (!floor || DIAG.quality || st.quality === 'low') return
          // the lower preset starts again at its full resolution
          api.factor = 1
          atFloor.current = false
          st.setQuality(st.quality === 'high' ? 'medium' : 'low')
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
