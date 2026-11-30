import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Monk, newRig } from './npc/Monk'
import { heldKeys, joystick, now, player, clearAction } from '../lib/player'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { zoneAt } from '../lib/zones'
import { AnimatedCharacter, CharacterBoundary, loadManifest, type AnimState, type CharacterSpec, type CharacterState } from './character/AnimatedCharacter'
import { useStore } from '../store'

const WALK_SPEED = 2.3
const GRAVITY = 18
const CAPSULE = { half: 0.55, radius: 0.3 } // bottom of the capsule sits at the feet
const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
}

/** Bend the body forward around the hips instead of the feet. */
function bend(body: THREE.Group, angle: number, sink = 0) {
  const hip = 0.85
  body.rotation.x = angle
  // keep the hip joint fixed: p' = pivot - R * pivot
  body.position.y = hip - hip * Math.cos(angle) - sink
  body.position.z = -hip * Math.sin(angle)
}

const turnTowards = (current: number, target: number, k: number) => {
  let d = target - current
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return current + d * k
}

function useKeyboard() {
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
    }
    const down = (e: KeyboardEvent) => {
      if (typing(e) || !(e.code in MOVE_KEYS)) return
      heldKeys.add(e.code)
      e.preventDefault()
    }
    const up = (e: KeyboardEvent) => heldKeys.delete(e.code)
    const blur = () => heldKeys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])
}

/** Ring shown where the player clicked to walk. */
function TargetMarker() {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f2cf6e', transparent: true, depthWrite: false }), [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = player.target
    m.visible = !!t
    if (t) {
      m.position.set(t.x, player.pos.y + 0.04, t.z)
      const s = 1 + Math.sin(clock.elapsedTime * 6) * 0.12
      m.scale.set(s, s, 1)
      mat.opacity = 0.75
    }
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} material={mat}>
      <ringGeometry args={[0.22, 0.3, 32]} />
    </mesh>
  )
}

/** The visitor the user controls: click/tap to walk, or WASD / arrow keys. */
export function Player() {
  const root = useRef<THREE.Group>(null)
  const incense = useRef<THREE.Group>(null)
  const rig = useMemo(newRig, [])
  const [sitting, setSitting] = useState(false)
  const st = useRef({ phase: 0, stuck: 0, zoneTimer: 0 })
  const camDir = useMemo(() => new THREE.Vector3(), [])
  // skinned character from public/characters/characters.json, if one is provided
  const [visitorSpec, setVisitorSpec] = useState<CharacterSpec | undefined>()
  useEffect(() => {
    loadManifest().then((m) => setVisitorSpec(m.visitor))
  }, [])
  const moveSpeed = useRef(0) // m/s, so the walk clip's steps match the movement
  const animState = useMemo(
    () => (): CharacterState => {
      if (player.action !== 'none') return { state: player.action as AnimState, duration: player.actionUntil - player.actionStart }
      return player.moving ? { state: 'walk', speed: moveSpeed.current } : { state: 'idle' }
    },
    [],
  )
  const bodyRef = useRef<RapierRigidBody>(null)
  const collider = useRef<RapierCollider>(null)
  const { world, rapier } = useRapier()
  // Rapier kinematic character controller: slides along obstacles, climbs steps, follows slopes
  // created in an effect (not a memo) so React StrictMode's mount/unmount/mount cycle cannot leave a freed controller in use
  const controllerRef = useRef<ReturnType<typeof world.createCharacterController> | null>(null)
  useEffect(() => {
    const c = world.createCharacterController(0.02)
    c.enableAutostep(0.32, 0.15, false)
    c.enableSnapToGround(0.35)
    c.setMaxSlopeClimbAngle((50 * Math.PI) / 180)
    c.setMinSlopeSlideAngle((60 * Math.PI) / 180)
    c.setApplyImpulsesToDynamicBodies(false)
    controllerRef.current = c
    return () => {
      controllerRef.current = null
      world.removeCharacterController(c)
    }
  }, [world])
  const fall = useRef(0)
  const lastTeleport = useRef(player.teleportNonce)
  useKeyboard()

  useFrame(({ camera }, dt) => {
    const g = root.current
    if (!g) return
    dt = Math.min(dt, 0.25)
    const s = st.current
    const t = now()

    // finish timed actions
    if (player.action !== 'none' && player.action !== 'sit' && t > player.actionUntil) clearAction()

    // keyboard / joystick input, relative to the camera
    let kx = 0
    let kz = 0
    let throttle = 1
    for (const code of heldKeys) {
      const [x, z] = MOVE_KEYS[code]
      kx += x
      kz += z
    }
    const jMag = Math.hypot(joystick.x, joystick.y)
    if (joystick.active && jMag > 0.15) {
      kx += joystick.x
      kz += joystick.y
      // a small push walks slowly, a full push walks at normal speed
      if (!heldKeys.size) throttle = Math.min(1, (jMag - 0.15) / 0.75 + 0.3)
    }
    let mx = 0
    let mz = 0
    if (kx || kz) {
      if (player.action !== 'none') clearAction()
      player.target = null
      player.waypoints = []
      camera.getWorldDirection(camDir)
      camDir.y = 0
      camDir.normalize()
      // forward = camera direction, right = forward x up
      mx = camDir.x * kz - camDir.z * kx
      mz = camDir.z * kz + camDir.x * kx
      const l = Math.hypot(mx, mz) || 1
      mx = (mx / l) * throttle
      mz = (mz / l) * throttle
    } else if (player.target && player.action === 'none') {
      const dx = player.target.x - player.pos.x
      const dz = player.target.z - player.pos.z
      const d = Math.hypot(dx, dz)
      if (player.waypoints.length && d < 0.3) {
        // corner of the path reached: head for the next one without stopping
        player.target = player.waypoints.shift()!
      } else if (d < 0.08) {
        const done = player.onArrive
        player.target = null
        player.onArrive = null
        done?.()
      } else {
        mx = dx / d
        mz = dz / d
        // slow down on the last few centimetres so we do not overshoot
        if (d < WALK_SPEED * dt) {
          mx *= d / (WALK_SPEED * dt)
          mz *= d / (WALK_SPEED * dt)
        }
      }
    }

    const moving = (mx !== 0 || mz !== 0) && player.action === 'none'
    player.moving = moving
    moveSpeed.current = moving ? WALK_SPEED * Math.hypot(mx, mz) : 0

    // ---- physics: move the capsule with the character controller ----
    const rb = bodyRef.current
    const col = collider.current
    const controller = controllerRef.current
    if (rb && col && controller) {
      if (lastTeleport.current !== player.teleportNonce) {
        lastTeleport.current = player.teleportNonce
        // find the floor under the destination (e.g. the raised main hall) and stand on it
        const ray = new rapier.Ray({ x: player.pos.x, y: 6, z: player.pos.z }, { x: 0, y: -1, z: 0 })
        const hit = world.castRay(ray, 12, true, undefined, undefined, col)
        const floor = hit ? 6 - hit.timeOfImpact : 0
        player.pos.y = floor
        rb.setTranslation({ x: player.pos.x, y: floor + 0.02, z: player.pos.z }, true)
        rb.setNextKinematicTranslation({ x: player.pos.x, y: floor + 0.02, z: player.pos.z })
        fall.current = 0
      } else if (Math.abs(col.translation().x - rb.translation().x) + Math.abs(col.translation().z - rb.translation().z) > 0.05) {
        // the collider catches up with a teleported body on the next physics step; wait for it
        player.pos.set(rb.translation().x, rb.translation().y, rb.translation().z)
      } else {
        const want = { x: moving ? mx * WALK_SPEED * dt : 0, y: 0, z: moving ? mz * WALK_SPEED * dt : 0 }
        fall.current = Math.min(fall.current + GRAVITY * dt, 20)
        // limit the vertical step per frame so a slow frame cannot push the capsule through a floor
        want.y = -Math.min(fall.current * dt, 0.12)
        controller.computeColliderMovement(col, want)
        const m = controller.computedMovement()
        if (controller.computedGrounded()) fall.current = 0
        const p = rb.translation()
        const next = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z }
        rb.setNextKinematicTranslation(next)
        player.pos.set(next.x, next.y, next.z)
        if (moving) {
          // give up on a click target we cannot reach
          const progress = Math.hypot(m.x, m.z) / Math.max(1e-6, Math.hypot(want.x, want.z))
          s.stuck = progress > 0.2 ? 0 : s.stuck + dt
          if (s.stuck > 0.5 && player.target) {
            player.target = null
            player.waypoints = []
            player.onArrive = null
            s.stuck = 0
          }
        }
      }
    }

    if (moving) {
      player.yaw = turnTowards(player.yaw, Math.atan2(mx, mz), Math.min(1, dt * 10))
      s.phase += dt * 7.5 * Math.hypot(mx, mz)
    } else if (player.arriveYaw !== null && !player.target) {
      player.yaw = turnTowards(player.yaw, player.arriveYaw, Math.min(1, dt * 6))
      if (Math.abs(Math.atan2(Math.sin(player.arriveYaw - player.yaw), Math.cos(player.arriveYaw - player.yaw))) < 0.01) player.arriveYaw = null
    }

    g.position.copy(player.pos)
    g.rotation.y = player.yaw

    // ---- pose ----
    const isSit = player.action === 'sit'
    if (isSit !== sitting) {
      setSitting(isSit)
      useStore.getState().setSitting(isSit)
    }
    const a = player.action
    const k = t - player.actionStart
    const body = rig.body
    if (body) {
      body.rotation.set(0, 0, 0)
      body.position.set(0, 0, 0)
    }
    const walkSwing = moving ? Math.sin(s.phase) : 0
    if (rig.footL) rig.footL.position.z = 0.12 + walkSwing * 0.14
    if (rig.footR) rig.footR.position.z = 0.12 - walkSwing * 0.14
    if (body && moving) body.position.y = Math.abs(Math.cos(s.phase)) * 0.03
    let armL: [number, number, number] = [walkSwing * 0.4, 0, 0.06]
    let armR: [number, number, number] = [-walkSwing * 0.4, 0, -0.06]
    const joined: [number, number, number] = [-1.25, 0, 0.65]
    const joinedR: [number, number, number] = [-1.25, 0, -0.65]

    if (a === 'pray') {
      // raise the incense, bow twice
      armL = joined
      armR = joinedR
      const bow = Math.max(0, Math.sin(Math.max(0, k - 1) * Math.PI * 0.6)) * 0.45
      if (body) bend(body, bow)
    } else if (a === 'bow') {
      // three prostrations: bend deep, hands joined, lower the body
      armL = joined
      armR = joinedR
      const c = Math.max(0, Math.sin(((k % 3) / 3) * Math.PI))
      if (body) bend(body, c * 1.0, c * 0.35)
    } else if (a === 'sit') {
      armL = [-0.95, 0, 0.55]
      armR = [-0.95, 0, -0.55]
    } else if (a === 'crouch') {
      const c = Math.sin(Math.min(1, k / 2.2) * Math.PI)
      if (body) bend(body, c * 0.7, c * 0.3)
      armL = [-0.9 * c, 0, 0.1]
      armR = [-0.9 * c, 0, -0.1]
    } else if (a === 'toss') {
      // wind up, then fling the ribbon upwards
      const up = k < 0.25 ? (k / 0.25) * 0.6 : k < 0.5 ? 0.6 - ((k - 0.25) / 0.25) * 3.3 : -2.7 + Math.min(1, (k - 0.5) / 0.7) * 2.7
      armR = [up, 0, -0.1]
      armL = [0, 0, 0.06]
    } else if (a === 'ring') {
      armL = joined
      armR = joinedR
      if (body) bend(body, Math.sin(Math.min(1, k / 1.6) * Math.PI) * 0.3)
    }
    rig.armL?.rotation.set(...armL)
    rig.armR?.rotation.set(...armR)
    if (incense.current) incense.current.visible = a === 'pray'

    // ---- activity zone ----
    s.zoneTimer += dt
    if (s.zoneTimer > 0.2) {
      s.zoneTimer = 0
      const z = zoneAt(player.pos)
      const store = useStore.getState()
      if (store.nearZone !== z) store.setNearZone(z)
    }
  })

  // procedural figure: used without a skinned visitor, while it loads, and if it fails to load
  const figure = (
    <Monk kind="visitor" sitting={sitting} rig={rig} scale={0.98}>
      {/* three incense sticks held between joined palms while praying */}
      <group ref={incense} position={[0, 1.2, 0.42]} visible={false}>
        {[-0.025, 0, 0.025].map((x) => (
          <group key={x} position={[x, 0.18, 0]} rotation={[0, 0, x * 4]}>
            <mesh>
              <cylinderGeometry args={[0.006, 0.006, 0.36, 4]} />
              <meshStandardMaterial color="#6b4a2e" />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <sphereGeometry args={[0.011, 6, 4]} />
              <meshBasicMaterial color={[6, 1.6, 0.3]} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
    </Monk>
  )

  return (
    <>
      <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={[player.pos.x, player.pos.y, player.pos.z]} enabledRotations={[false, false, false]}>
        <CapsuleCollider ref={collider} args={[CAPSULE.half, CAPSULE.radius]} position={[0, CAPSULE.half + CAPSULE.radius, 0]} />
      </RigidBody>
      <group ref={root}>
        {visitorSpec ? (
          <CharacterBoundary fallback={figure}>
            <Suspense fallback={figure}>
              <AnimatedCharacter spec={visitorSpec} getState={animState} fallback={figure} />
            </Suspense>
          </CharacterBoundary>
        ) : (
          figure
        )}
      </group>
      <TargetMarker />
    </>
  )
}
