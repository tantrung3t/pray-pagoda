import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Column, Lantern } from './Architecture'
import { Roof } from './Roof'
import { M } from './materials'
import { useStore } from '../store'
import { useShared, remoteBell } from '../net/shared'
import { listenerPos, ringBell } from '../lib/audio'
import { duckMusic } from '../lib/music'
import { runAction } from '../lib/activities'

/** Bell tower: click the bell or the striker to ring it. */
export function BellTower({ position }: { position: [number, number, number] }) {
  const bellNonce = useStore((s) => s.bellNonce)
  const remoteNonce = useShared((s) => s.bellNonce)
  const bell = useRef<THREE.Group>(null)
  const striker = useRef<THREE.Group>(null)
  const anim = useRef({ t: 99, swing: 0, vel: 0 })

  const bellGeom = useMemo(() => {
    const pts = [
      [0.0, 1.25],
      [0.18, 1.25],
      [0.32, 1.2],
      [0.42, 1.05],
      [0.47, 0.7],
      [0.5, 0.35],
      [0.58, 0.12],
      [0.64, 0.02],
      [0.6, 0.0],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const g = new THREE.LatheGeometry(pts, 32)
    g.translate(0, -1.25, 0)
    return g
  }, [])

  useEffect(() => {
    if (bellNonce === 0) return
    anim.current.t = 0
    // the striker hits the bell after 0.35s
    const id = window.setTimeout(() => {
      ringBell()
      duckMusic(0.3, 6)
      anim.current.vel += 0.9
    }, 350)
    return () => clearTimeout(id)
  }, [bellNonce])

  // another visitor struck the bell: the same swing, the sound comes from the tower (distance attenuated)
  useEffect(() => {
    if (remoteNonce === 0) return
    anim.current.t = 0
    const id = window.setTimeout(() => {
      const [x, y, z] = position
      remoteBell(1, { x, y: y + 3.6, z, ref: 10 })
      anim.current.vel += 0.9
      // lower the music only when the bell is close
      const l = listenerPos()
      if (l && Math.hypot(l.x - x, l.z - z) < 20) duckMusic(0.3, 6)
    }, 350)
    return () => clearTimeout(id)
  }, [remoteNonce])

  useFrame((_, dt) => {
    const a = anim.current
    a.t += dt
    // striker: pull back (positive angle = away from the bell), swing into the bell, then settle
    let pull = 0
    if (a.t < 0.25) pull = Math.sin((a.t / 0.25) * Math.PI * 0.5) * 0.6
    else if (a.t < 0.35) pull = 0.6 - ((a.t - 0.25) / 0.1) * 0.66
    else pull = -0.06 * Math.exp(-(a.t - 0.35) * 4) * Math.cos((a.t - 0.35) * 5)
    if (striker.current) striker.current.rotation.z = pull
    // bell sways as a damped spring
    a.vel += -a.swing * 18 * dt - a.vel * 1.2 * dt
    a.swing += a.vel * dt
    if (bell.current) bell.current.rotation.x = a.swing * 0.12
  })

  const hover = {
    onPointerOver: () => (document.body.style.cursor = 'pointer'),
    onPointerOut: () => (document.body.style.cursor = ''),
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      runAction('bell', 'ring')
    },
  }

  const H = 3.6
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]} material={M.stone} castShadow receiveShadow>
        <boxGeometry args={[4.6, 0.6, 4.6]} />
      </mesh>
      <group position={[0, 0.6, 0]}>
        {[-1.6, 1.6].map((x) => [-1.6, 1.6].map((z) => <Column key={`${x}${z}`} position={[x, 0, z]} height={H} radius={0.16} />))}
        {/* lan can */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 1.6, 0.5, 0]} material={M.lacquer}>
            <boxGeometry args={[0.08, 0.08, 3.2]} />
          </mesh>
        ))}
        <mesh position={[0, 0.5, -1.6]} material={M.lacquer}>
          <boxGeometry args={[3.2, 0.08, 0.08]} />
        </mesh>
        {/* bell beam */}
        <mesh position={[0, H + 0.05, 0]} material={M.darkWood} castShadow>
          <boxGeometry args={[3.6, 0.22, 0.24]} />
        </mesh>
        <group position={[0, H + 0.2, 0]}>
          <Roof width={5.6} depth={5.6} height={1.5} lift={0.75} ridge={0.1} />
        </group>
        {/* bronze bell */}
        <group ref={bell} position={[0, H - 0.05, 0]} userData={{ dynamic: true }} {...hover}>
          <mesh geometry={bellGeom} material={M.bronze} castShadow />
          <mesh position={[0, 0.05, 0]} material={M.bronze}>
            <torusGeometry args={[0.1, 0.035, 8, 16]} />
          </mesh>
          {/* decorative bands */}
          {[-0.45, -0.85].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} material={M.gold}>
              <torusGeometry args={[y === -0.45 ? 0.47 : 0.5, 0.015, 6, 32]} />
            </mesh>
          ))}
        </group>
        {/* hanging wooden striker */}
        <group ref={striker} position={[1.15, H - 0.05, 0]} userData={{ dynamic: true }} {...hover}>
          {[-0.25, 0.25].map((z) => (
            <mesh key={z} position={[0, -0.45, z]}>
              <cylinderGeometry args={[0.008, 0.008, 0.9, 4]} />
              <meshBasicMaterial color="#222" />
            </mesh>
          ))}
          <mesh position={[0, -0.9, 0]} rotation={[0, 0, Math.PI / 2]} material={M.wood} castShadow>
            <cylinderGeometry args={[0.1, 0.1, 1.2, 12]} />
          </mesh>
        </group>
        <Lantern position={[-1.6, H - 0.2, 1.75]} scale={0.7} />
        <Lantern position={[1.6, H - 0.2, 1.75]} scale={0.7} />
      </group>
    </group>
  )
}
