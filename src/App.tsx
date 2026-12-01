import { Suspense, lazy } from 'react'
import { Intro } from './ui/Intro'
import { Hud } from './ui/Hud'
import { IncensePanel } from './ui/IncensePanel'
import { SutraPanel } from './ui/SutraPanel'
import { LanternPanel } from './ui/LanternPanel'
import { WishPanel } from './ui/WishPanel'
import { UpdateToast } from './ui/UpdateToast'
import { Chat } from './ui/Chat'
import { useStore } from './store'

// start downloading the 3D scene right away, while the intro screen is shown
const sceneModule = import('./scene/SceneCanvas')
const SceneCanvas = lazy(() => sceneModule)

export default function App() {
  const entered = useStore((s) => s.entered)
  const panel = useStore((s) => s.panel)
  return (
    <>
      <Suspense fallback={null}>
        <SceneCanvas />
      </Suspense>
      {!entered && <Intro />}
      {entered && <Hud />}
      {entered && <Chat />}
      {panel === 'incense' && <IncensePanel />}
      {panel === 'sutra' && <SutraPanel />}
      {panel === 'lantern' && <LanternPanel />}
      {panel === 'wish' && <WishPanel />}
      <UpdateToast />
    </>
  )
}
