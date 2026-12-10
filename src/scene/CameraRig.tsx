import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { player, walkTo } from '../lib/player'
import { HALL } from '../lib/layout'
import { useStore } from '../store'

const tmp = new THREE.Vector3()

/** Third-person camera: orbits around the player and follows them as they walk. */
export function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const entered = useStore((s) => s.entered)
  const lastTeleport = useRef(-1)
  const frozen = useRef(false)
  /** the incense rite's framing: on while it runs, until the user turns the camera themselves */
  const rite = useRef({ on: false, userTurned: false, side: 1 })
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const turned = () => {
      rite.current.userTurned = true
    }
    c.addEventListener('start', turned)
    return () => c.removeEventListener('start', turned)
  }, [entered])

  // dev-only hook so automated screenshots can place the camera
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as Record<string, unknown>
    w.__player = player
    w.__walkTo = walkTo
    w.__gl = gl
    w.__scene = scene
    // place the camera freely (stops following the player until the page reloads)
    w.__look = (cam: number[], target?: number[]) => {
      frozen.current = true
      camera.position.set(cam[0], cam[1], cam[2])
      if (target) controls.current?.target.set(target[0], target[1], target[2])
      controls.current?.update()
    }
  }, [camera, gl, scene])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    if (!entered) {
      // intro screen: camera slowly drifts in front of the gate
      const t = performance.now() / 1000
      camera.position.set(Math.sin(t * 0.05) * 14, 7, 46 + Math.cos(t * 0.05) * 4)
      c.target.set(0, 3, 6)
      c.update()
      return
    }
    if (frozen.current && lastTeleport.current === player.teleportNonce) return
    if (lastTeleport.current !== player.teleportNonce) {
      frozen.current = false
      // snap behind the player
      lastTeleport.current = player.teleportNonce
      c.target.set(player.pos.x, player.pos.y + player.eye, player.pos.z)
      // inside the main hall the camera stays close so it does not end up behind a wall
      const indoors = Math.abs(player.pos.x - HALL.x) < 7.2 && player.pos.z < HALL.z + 4 && player.pos.z > HALL.z - 5.5
      const dist = indoors ? 3.4 : 6.5
      const up = indoors ? 1.9 : 3.4
      camera.position.set(player.pos.x - Math.sin(player.yaw) * dist, player.pos.y + up, player.pos.z - Math.cos(player.yaw) * dist)
      c.update()
      return
    }
    // move target and camera together so the user's chosen angle and zoom are kept
    tmp.set(player.pos.x, player.pos.y + player.eye, player.pos.z).sub(c.target)
    tmp.multiplyScalar(1 - Math.exp(-dt * 10))
    c.target.add(tmp)
    camera.position.add(tmp)
    // lighting incense: swing gently round to a three-quarter view from behind, on the side the camera is
    // already on, so the kneeling, the bows and the hands over the burner are seen (not while the user turns it)
    const r = rite.current
    const inRite = player.action === 'pray' && !!player.rite
    if (inRite && !r.on) {
      tmp.copy(camera.position).sub(c.target)
      const off = Math.atan2(tmp.x, tmp.z) - (player.yaw + Math.PI)
      r.side = Math.sin(off) < 0 ? -1 : 1
      r.userTurned = false
    }
    r.on = inRite
    if (inRite && !r.userTurned) {
      tmp.copy(camera.position).sub(c.target)
      const dist = THREE.MathUtils.clamp(Math.hypot(tmp.x, tmp.z), 2.6, 4)
      const a = player.yaw + Math.PI + r.side * 0.8
      tmp.set(c.target.x + Math.sin(a) * dist, c.target.y + 1.1, c.target.z + Math.cos(a) * dist)
      camera.position.lerp(tmp, 1 - Math.exp(-dt * 1.2))
    }
    c.update()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={entered}
      enablePan={false}
      enableDamping
      dampingFactor={0.1}
      minDistance={2.2}
      maxDistance={18}
      maxPolarAngle={Math.PI * 0.48}
      rotateSpeed={0.55}
      zoomSpeed={0.7}
    />
  )
}
