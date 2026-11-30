// The 3D scene. Loaded lazily (see App.tsx) so the intro screen appears before the 3D libraries download.
import { Suspense, useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { initTextures } from './pbr'
import { initPathfinding } from '../lib/pathfinding'
import { PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { Experience } from './Experience'
import { useStore } from '../store'
import { QUALITY } from '../lib/quality'

/** Rendered inside <Suspense>: once it mounts every model has loaded; then wait for the KTX2 textures. */
function Ready() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    let alive = true
    // textures and the navigation mesh both have to be ready before the visitor can enter
    Promise.all([initTextures(gl), initPathfinding().catch((e) => console.warn(e))]).then(() => alive && useStore.getState().setSceneReady(true))
    return () => {
      alive = false
    }
  }, [gl])
  return null
}

export default function SceneCanvas() {
  const quality = useStore((s) => s.quality)
  return (
    <Canvas
      shadows
      dpr={QUALITY[quality].dpr}
      camera={{ fov: 50, near: 0.1, far: 600, position: [0, 7, 46] }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.shadowMap.type = THREE.PCFShadowMap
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
    </Canvas>
  )
}
