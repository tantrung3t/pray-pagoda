import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { Experience } from './scene/Experience'
import { Intro } from './ui/Intro'
import { Hud } from './ui/Hud'
import { IncensePanel } from './ui/IncensePanel'
import { SutraPanel } from './ui/SutraPanel'
import { LanternPanel } from './ui/LanternPanel'
import { WishPanel } from './ui/WishPanel'
import { useStore } from './store'

export default function App() {
  const entered = useStore((s) => s.entered)
  const panel = useStore((s) => s.panel)
  return (
    <>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 50, near: 0.1, far: 600, position: [0, 7, 46] }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
      >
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
