import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Experience } from './scene/Experience'
import { Intro } from './ui/Intro'
import { Hud } from './ui/Hud'
import { IncensePanel } from './ui/IncensePanel'
import { SutraPanel } from './ui/SutraPanel'
import { LanternPanel } from './ui/LanternPanel'
import { WishPanel } from './ui/WishPanel'
import { useStore } from './store'
import { QUALITY } from './lib/quality'
import * as THREE from 'three'

export default function App() {
  const entered = useStore((s) => s.entered)
  const panel = useStore((s) => s.panel)
  const quality = useStore((s) => s.quality)
  return (
    <>
      <Canvas
        shadows
        dpr={QUALITY[quality].dpr}
        camera={{ fov: 50, near: 0.1, far: 600, position: [0, 7, 46] }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.shadowMap.type = THREE.PCFShadowMap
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
        </Suspense>
      </Canvas>
      {!entered && <Intro />}
      {entered && <Hud />}
      {panel === 'incense' && <IncensePanel />}
      {panel === 'sutra' && <SutraPanel />}
      {panel === 'lantern' && <LanternPanel />}
      {panel === 'wish' && <WishPanel />}
    </>
  )
}
