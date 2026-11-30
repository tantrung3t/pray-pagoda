// Dev-only page for comparing Buddha statue variants: http://localhost:5173/statues.html
// Query: ?v=gilded|amitabha|bronze (single statue), &angle=<radians> to turn it.
import { createRoot } from 'react-dom/client'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { BuddhaStatue, VARIANTS, type StatueVariant } from '../scene/buddha/BuddhaStatue'
import { BuddhaModel } from '../scene/buddha/BuddhaModel'
import { Suspense } from 'react'

const q = new URLSearchParams(location.search)
const single = q.get('v') as StatueVariant | null
const angle = Number(q.get('angle') ?? 0)
const throne = q.get('throne') !== '0'
const light = q.get('bg') === 'light'
const keys = (single ? [single] : Object.keys(VARIANTS)) as StatueVariant[]
const spacing = 3.3

function Scene() {
  return (
    <>
      <color attach="background" args={[light ? '#f2f1ee' : '#1f1610']} />
      <hemisphereLight args={['#fff2dc', '#3a2618', 0.6]} />
      <directionalLight position={[3, 6, 6]} intensity={2.2} color="#ffe3b8" castShadow />
      <directionalLight position={[-5, 3, 2]} intensity={0.6} color="#b8c8ff" />
      <pointLight position={[0, 1.6, 3]} intensity={6} color="#ffb060" distance={10} />
      {q.get('glb') && (
        <Suspense fallback={null}>
          <BuddhaModel height={2.2} rotation={[0, angle + Number(q.get('glb')), 0]} />
        </Suspense>
      )}
      {!q.get('glb') && keys.map((k, i) => (
        <BuddhaStatue key={k} variant={k} throne={throne} position={[(i - (keys.length - 1) / 2) * spacing, throne ? 0.85 : 0, 0]} rotation={[0, angle, 0]} />
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color={light ? '#e9e7e2' : '#3a2a1e'} />
      </mesh>
      <OrbitControls target={[0, throne ? 1.4 : 0.95, 0]} />
    </>
  )
}

function App() {
  const wide = keys.length > 1
  const camY = throne ? 1.7 : 1.15
  return (
    <>
      <Canvas shadows camera={{ position: wide ? [0, 1.8, 9.6] : [0, camY, throne ? 5.2 : 3.9], fov: 40 }} gl={{ preserveDrawingBuffer: true }}>
        <Scene />
      </Canvas>
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 12, display: 'flex', justifyContent: 'space-around', fontSize: 15, textAlign: 'center' }}>
        {keys.map((k, i) => (
          <div key={k} style={{ maxWidth: 300 }}>
            <b>{String.fromCharCode(65 + Object.keys(VARIANTS).indexOf(k))}. {VARIANTS[k].label}</b>
          </div>
        ))}
      </div>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
