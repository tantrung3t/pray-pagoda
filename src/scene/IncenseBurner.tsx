import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { Smoke } from './Smoke'
import { BURN_MS, useStore, type IncenseStick } from '../store'
import { runAction } from '../lib/activities'
import { remoteSticks, useShared } from '../net/shared'
import { ASH_Y, PLANT_DEPTH, STICK_HANDLE, STICK_LEN } from '../lib/incenseRite'

/** the sticks stand in the ash; the same sticks as in the visitor's hands (HeldIncense.tsx) */
const BASE_Y = ASH_Y - PLANT_DEPTH
const RED_LEN = STICK_HANDLE

/** Stick slot positions on a sunflower (phyllotaxis) spiral for an even spread in the bowl. */
export function slotPosition(slot: number): [number, number] {
  const golden = Math.PI * (3 - Math.sqrt(5))
  const r = 0.05 + 0.3 * Math.sqrt((slot + 0.5) / 45)
  const a = slot * golden
  return [Math.cos(a) * r, Math.sin(a) * r]
}

function Stick({ stick }: { stick: IncenseStick }) {
  // where the hands planted it (fanned as in the hands), else at its slot with a random lean
  const [x, z, rx, rz] = useMemo(
    () => stick.at ?? [...slotPosition(stick.slot), (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08],
    [stick.at, stick.slot],
  )
  const body = useRef<THREE.Mesh>(null)
  const tip = useRef<THREE.Group>(null)
  const root = useRef<THREE.Group>(null)
  const ember = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.6, 0.3), toneMapped: false }), [])

  useFrame(({ clock }) => {
    // another visitor's stick appears when they plant it
    if (root.current) root.current.visible = !stick.plantAt || Date.now() >= stick.plantAt
    const elapsed = Math.max(0, Date.now() - stick.litAt)
    const left = Math.max(0, 1 - elapsed / BURN_MS)
    const len = 0.02 + (STICK_LEN - RED_LEN) * left
    if (body.current) {
      body.current.scale.y = len
      body.current.position.y = RED_LEN + len / 2
    }
    if (tip.current) tip.current.position.y = RED_LEN + len
    const f = 4 + Math.sin(clock.elapsedTime * 6 + stick.slot) * 1.5 + Math.sin(clock.elapsedTime * 13.7 + stick.slot * 3) * 0.8
    ember.color.setRGB(f, f * 0.25, f * 0.05)
  })

  return (
    <group ref={root} position={[x, BASE_Y, z]} rotation={[rx, 0, rz]}>
      <mesh position={[0, RED_LEN / 2, 0]} material={M.stub}>
        <cylinderGeometry args={[0.0045, 0.0045, RED_LEN, 5]} />
      </mesh>
      <mesh ref={body} material={M.incense}>
        <cylinderGeometry args={[0.005, 0.005, 1, 6]} />
      </mesh>
      <group ref={tip}>
        <mesh material={ember}>
          <sphereGeometry args={[0.0065, 8, 6]} />
        </mesh>
        <Smoke count={36} height={1.6} opacity={0.32} />
      </group>
    </group>
  )
}

/** Old red stick stubs left in the bowl by earlier visitors (decorative). */
function OldStubs() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const count = 90
  useLayoutEffect(() => {
    {
      const m = ref.current
      if (!m) return
      const o = new THREE.Object3D()
      for (let i = 0; i < count; i++) {
        const r = Math.sqrt(Math.random()) * 0.36
        const a = Math.random() * Math.PI * 2
        o.position.set(Math.cos(a) * r, ASH_Y + 0.05, Math.sin(a) * r)
        o.rotation.set((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3)
        o.scale.set(1, 0.6 + Math.random() * 0.8, 1)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }
  }, [])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} material={M.stub}>
      <cylinderGeometry args={[0.008, 0.008, 0.12, 4]} />
    </instancedMesh>
  )
}

export function IncenseBurner({ position }: { position: [number, number, number] }) {
  const own = useStore((s) => s.incense)
  const remote = useShared((s) => s.incense)
  // re-render now and then so that burnt-down sticks of other visitors are unmounted
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!remote.length) return
    const id = setInterval(() => setTick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [remote.length])
  // other visitors' sticks (identical, burning for the same time) in the slots the visitor's own leave free
  const incense = useMemo(() => {
    const now = Date.now()
    return [...own, ...remoteSticks(own, remote).filter((s) => now - s.litAt < BURN_MS)]
  }, [own, remote, tick])
  const urnProfile = useMemo(() => {
    const pts = [
      [0.0, 0],
      [0.3, 0],
      [0.36, 0.05],
      [0.42, 0.18],
      [0.46, 0.32],
      [0.47, 0.42],
      [0.5, 0.46],
      [0.52, 0.5],
      [0.49, 0.5],
      [0.45, 0.45],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(pts, 36)
  }, [])

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation()
        runAction('incense', 'incense')
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      {/* stone pedestal */}
      <mesh position={[0, 0.06, 0]} material={M.stone} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.12, 1.5]} />
      </mesh>
      <mesh position={[0, 0.45, 0]} material={M.stonePlain} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.55, 0.7, 8]} />
      </mesh>
      <mesh position={[0, 0.83, 0]} material={M.stonePlain} castShadow>
        <cylinderGeometry args={[0.6, 0.48, 0.1, 8]} />
      </mesh>
      {/* bronze urn */}
      <group position={[0, 0.88, 0]}>
        <mesh geometry={urnProfile} material={M.bronze} castShadow receiveShadow />
        {[0, 1, 2].map((i) => {
          const a = (i / 3) * Math.PI * 2
          return (
            <mesh key={i} position={[Math.cos(a) * 0.3, -0.02, Math.sin(a) * 0.3]} material={M.bronze}>
              <cylinderGeometry args={[0.04, 0.06, 0.1, 8]} />
            </mesh>
          )
        })}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.52, 0.42, 0]} rotation={[0, s > 0 ? 0 : Math.PI, 0]} material={M.bronze}>
            <torusGeometry args={[0.09, 0.022, 8, 16, Math.PI]} />
          </mesh>
        ))}
      </group>
      {/* ash surface */}
      <mesh position={[0, ASH_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={M.ash} receiveShadow>
        <circleGeometry args={[0.46, 32]} />
      </mesh>
      <OldStubs />
      {incense.map((s) => (
        <Stick key={s.id} stick={s} />
      ))}
      {/* always keep the light mounted to avoid shader recompiles when the light count changes */}
      <pointLight position={[0, ASH_Y + 0.5, 0]} color="#ff8a3a" intensity={incense.length > 0 ? 0.6 + incense.length * 0.08 : 0} distance={2.5} />
    </group>
  )
}
