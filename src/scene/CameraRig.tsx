import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { player, ritualFraming, walkTo } from '../lib/player'
import { inHall, pushOutOfPosts, sphereCast } from '../lib/cameraCollision'
import { useStore } from '../store'

const tmp = new THREE.Vector3()
const dir = new THREE.Vector3()
const pos = new THREE.Vector3()

/** Furthest the camera follows inside the main hall (m); the user's own zoom still applies below it. */
const INDOOR_DISTANCE = 3.6
/** Extra field of view inside the hall (degrees), so more of the room shows at the closer distance. */
const INDOOR_FOV = 6
/** Gap kept between the camera's sphere and a wall it was pulled in front of (m). */
const MARGIN = 0.05
/** Nearest the camera comes to the head when walls close in. */
const MIN_DISTANCE = 0.45

/**
 * Third-person camera: orbits around the player and follows them as they walk.
 *
 * OrbitControls (and the follow, the incense rite's framing and the teleport snap) work on the
 * *desired* camera: the angle and distance the user chose. What is rendered is that camera pulled in
 * front of any wall between it and the player's head (a sphere cast against lib/cameraColliders.ts),
 * and inside the main hall brought no further than INDOOR_DISTANCE. Before OrbitControls updates, the
 * desired position is put back, so a wall never shortens the user's zoom.
 */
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
  /** desired camera offset from the target, the distance actually used along it, and where the camera was put */
  const view = useRef({ offset: new THREE.Vector3(), has: false, dist: 0, placed: new THREE.Vector3(), indoor: false, indoorK: 0, baseFov: 0 })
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
    w.__cameraView = view.current
  }, [camera, gl, scene])

  // Every OrbitControls update (its own per frame, and the ones its wheel and drag handlers run inside
  // the DOM event) starts from the desired camera, unless something else moved the camera since it was
  // placed (then that position becomes the desired one). So a wall or the indoor limit never shortens
  // the user's zoom, and turning the camera while it is pulled in keeps the chosen distance.
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const update = c.update
    c.update = () => {
      const v = view.current
      if (entered && !frozen.current && v.has && camera.position.distanceToSquared(v.placed) < 1e-10) camera.position.copy(c.target).add(v.offset)
      return update()
    }
    return () => {
      c.update = update
    }
  }, [camera, entered])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    const v = view.current
    if (!v.baseFov) v.baseFov = (camera as THREE.PerspectiveCamera).fov
    if (!entered) {
      // intro screen: camera slowly drifts in front of the gate
      const t = performance.now() / 1000
      camera.position.set(Math.sin(t * 0.05) * 14, 7, 46 + Math.cos(t * 0.05) * 4)
      c.target.set(0, 3, 6)
      c.update()
      v.has = false
      return
    }
    if (frozen.current && lastTeleport.current === player.teleportNonce) return
    let snap = false
    if (lastTeleport.current !== player.teleportNonce) {
      frozen.current = false
      snap = true
      // snap behind the player
      lastTeleport.current = player.teleportNonce
      c.target.set(player.pos.x, player.pos.y + player.eye, player.pos.z)
      // inside the main hall the camera starts close, at the bowing camera's framing
      v.indoor = inHall(player.pos, false)
      v.indoorK = v.indoor ? 1 : 0
      const dist = v.indoor ? 3.4 : 6.5
      const up = v.indoor ? 1.9 : 3.4
      camera.position.set(player.pos.x - Math.sin(player.yaw) * dist, player.pos.y + up, player.pos.z - Math.cos(player.yaw) * dist)
      c.update()
    } else {
      // move target and camera together so the user's chosen angle and zoom are kept
      tmp.set(player.pos.x, player.pos.y + player.eye, player.pos.z).sub(c.target)
      tmp.multiplyScalar(1 - Math.exp(-dt * 10))
      c.target.add(tmp)
      camera.position.add(tmp)
      // a rite (lighting incense, the prostration before the Buddha): swing gently round to its framing,
      // a three-quarter view from behind on the side the camera is already on (not while the user turns it)
      const r = rite.current
      const framing = ritualFraming()
      const inRite = !!framing
      if (inRite && !r.on) {
        tmp.copy(camera.position).sub(c.target)
        const off = Math.atan2(tmp.x, tmp.z) - (player.yaw + Math.PI)
        r.side = Math.sin(off) < 0 ? -1 : 1
        r.userTurned = false
      }
      r.on = inRite
      if (framing && !r.userTurned) {
        tmp.copy(camera.position).sub(c.target)
        const dist = THREE.MathUtils.clamp(Math.hypot(tmp.x, tmp.z), framing.dist[0], framing.dist[1])
        const a = player.yaw + Math.PI + r.side * framing.angle
        tmp.set(c.target.x + Math.sin(a) * dist, c.target.y + framing.height, c.target.z + Math.cos(a) * dist)
        camera.position.lerp(tmp, 1 - Math.exp(-dt * 1.2))
      }
      c.update()
    }

    // what the user and the rig want
    v.offset.copy(camera.position).sub(c.target)
    v.has = true
    const want = v.offset.length()
    if (want < 1e-4) return
    dir.copy(v.offset).divideScalar(want)

    // inside the main hall: follow closer (hysteresis at the doorway, eased in and out)
    v.indoor = inHall(player.pos, v.indoor)
    v.indoorK += ((v.indoor ? 1 : 0) - v.indoorK) * (1 - Math.exp(-dt * 2.5))
    const cap = THREE.MathUtils.lerp(want, Math.min(want, INDOOR_DISTANCE), v.indoorK)

    // pull in front of any wall, roof or ceiling between the head and the camera: in at once, out gently
    const free = Math.max(MIN_DISTANCE, sphereCast(c.target, dir, cap) - MARGIN)
    const allowed = Math.min(cap, free)
    if (snap || allowed < v.dist || !v.dist) v.dist = allowed
    else v.dist += (allowed - v.dist) * (1 - Math.exp(-dt * 3))
    pos.copy(c.target).addScaledVector(dir, v.dist)
    pushOutOfPosts(pos)
    camera.position.copy(pos)
    camera.lookAt(c.target)
    v.placed.copy(camera.position)

    // a slightly wider view indoors
    const pc = camera as THREE.PerspectiveCamera
    const fov = v.baseFov + INDOOR_FOV * v.indoorK
    if (Math.abs(pc.fov - fov) > 0.01) {
      pc.fov = fov
      pc.updateProjectionMatrix()
    }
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
