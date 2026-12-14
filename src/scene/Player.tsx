import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Monk, newRig } from './npc/Monk'
import { heldKeys, joystick, now, player, clearAction } from '../lib/player'
import { CapsuleCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { zoneAt } from '../lib/zones'
import { dynamicObstacles } from '../lib/navigation'
import { AnimatedCharacter, CharacterBoundary, loadManifest, visitorSpec, type AnimState, type CharacterManifest, type CharacterState } from './character/AnimatedCharacter'
import { useStore } from '../store'
import { poseVisitor } from './visitorPose'
import { robeColor, robeMaterial } from './robes'
import { useNet } from '../net/store'
import { FixedIncense, showFixedSticks, useHeldIncense } from './character/HeldIncense'
import { ASH_Y, RITE_PLANT, ritePose } from '../lib/incenseRite'
import { BURNER } from '../lib/layout'

const WALK_SPEED = 2.3
const GRAVITY = 18
const CAPSULE = { half: 0.55, radius: 0.3 } // bottom of the capsule sits at the feet
const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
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

/**
 * The walking monks have no physics colliders (a kinematic body moving into the character controller
 * shoves the visitor), so the visitor is kept out of them here: the part of the step that would go into
 * a monk is removed, which slides the visitor around them. Never moves the visitor by itself.
 * Returns true when a monk is in the way.
 */
function keepOutOfNpcs(p: { x: number; z: number }, want: { x: number; z: number }) {
  let blocked = false
  for (const o of dynamicObstacles.values()) {
    const rx = p.x - o.x
    const rz = p.z - o.z
    const dist = Math.hypot(rx, rz)
    const min = o.r + CAPSULE.radius
    if (dist < 1e-4 || Math.hypot(rx + want.x, rz + want.z) >= min) continue
    const nx = rx / dist
    const nz = rz / dist
    const into = -(want.x * nx + want.z * nz)
    const cut = into - Math.max(0, dist - min)
    if (cut <= 0) continue
    want.x += nx * cut
    want.z += nz * cut
    blocked = true
  }
  return blocked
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

/** Incense sticks in the visitor's hands: from lighting them until they are planted in the burner. */
function heldSticks() {
  return player.action === 'pray' && player.rite && !player.rite.planted ? player.incenseCount : 0
}

/** World point on the ash where the visitor's sticks go in (the incense rite). */
const plantAt = new THREE.Vector3()
function ritePlant() {
  const r = player.rite
  return r ? plantAt.set(BURNER.x + r.plant[0], BURNER.y + ASH_Y, BURNER.z + r.plant[1]) : null
}

/** The visitor the user controls: click/tap to walk, or WASD / arrow keys. */
export function Player() {
  const root = useRef<THREE.Group>(null)
  const incense = useRef<THREE.Group>(null)
  const rig = useMemo(newRig, [])
  const [sitting, setSitting] = useState(false)
  const st = useRef({ phase: 0, stuck: 0, zoneTimer: 0 })
  const camDir = useMemo(() => new THREE.Vector3(), [])
  // skinned character from public/characters/characters.json (the chibi visitor), if provided
  const [manifest, setManifest] = useState<CharacterManifest>({})
  useEffect(() => {
    loadManifest().then(setManifest)
  }, [])
  const spec = useMemo(() => visitorSpec(manifest), [manifest])
  useEffect(() => {
    // the camera looks at the chest/head of the model (CharacterSpec.eye)
    player.eye = spec?.eye ?? 1.3
  }, [spec])
  // incense sticks in the skinned character's hands (see heldSticks)
  const held = useHeldIncense(spec?.incense)
  const plantHold = useMemo(() => ({ at: new THREE.Vector3(), reach: 0, upright: 0 }), [])
  const onPose = (model: THREE.Object3D) => {
    const n = heldSticks()
    const at = n ? ritePlant() : null
    if (!at) return held.place(model, n)
    const pose = ritePose(now() - player.actionStart)
    plantHold.at.copy(at).y += pose.lift
    plantHold.reach = pose.reach
    plantHold.upright = pose.upright
    held.place(model, n, plantHold)
  }
  const moveSpeed = useRef(0) // m/s, so the walk clip's steps match the movement
  const animState = useMemo(
    () => (): CharacterState => {
      if (player.action === 'pray' && player.rite) return { state: 'pray', rite: { t: now() - player.actionStart, plant: ritePlant() } }
      // the prostration before the Buddha (src/lib/prostration.ts)
      if (player.action === 'bow') return { state: 'bow', prostrate: { t: now() - player.actionStart } }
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
  // online, the visitor wears the robe colour the others see
  const look = useNet((n) => (n.status === 'online' ? n.look : null))
  const lastTeleport = useRef(player.teleportNonce)
  useKeyboard()

  useFrame(({ camera }, dt) => {
    const g = root.current
    if (!g) return
    dt = Math.min(dt, 0.25)
    const s = st.current
    const t = now()

    // the incense rite: the sticks go into the burner on time, or at once when the visitor walks off before
    const rite = player.rite
    if (rite && !rite.planted && (player.action !== 'pray' || t - player.actionStart >= RITE_PLANT)) {
      rite.planted = true
      rite.onPlant()
    }
    // finish timed actions
    if (player.action !== 'none' && player.action !== 'sit' && t > player.actionUntil) clearAction()
    if (rite?.planted && player.action !== 'pray') player.rite = null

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
      if (player.action !== 'none') {
        clearAction()
        // walking off mid-rite: the sticks go into the burner now
        if (player.rite && !player.rite.planted) {
          player.rite.planted = true
          player.rite.onPlant()
        }
      }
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
        const p = rb.translation()
        const wanted = Math.hypot(want.x, want.z)
        const npcBlocked = keepOutOfNpcs(p, want)
        controller.computeColliderMovement(col, want)
        const m = controller.computedMovement()
        if (controller.computedGrounded()) fall.current = 0
        const next = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z }
        rb.setNextKinematicTranslation(next)
        player.pos.set(next.x, next.y, next.z)
        if (moving) {
          // give up on a click target we cannot reach
          const progress = Math.hypot(m.x, m.z) / Math.max(1e-6, wanted)
          // a monk in the way soon steps aside, so wait longer before giving up
          s.stuck = progress > 0.2 ? 0 : s.stuck + (npcBlocked ? dt / 6 : dt)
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
      if (Math.abs(Math.atan2(Math.sin(player.arriveYaw - player.yaw), Math.cos(player.arriveYaw - player.yaw))) < 0.01) {
        // land exactly on it (e.g. facing the Buddha to bow)
        player.yaw = player.arriveYaw
        player.arriveYaw = null
      }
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
    poseVisitor(rig, a === 'none' ? (moving ? 'walk' : 'idle') : a, t - player.actionStart, s.phase)
    showFixedSticks(incense.current, heldSticks())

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
    <Monk kind="visitor" sitting={sitting} rig={rig} scale={0.98} robe={look === null ? undefined : robeMaterial(look)}>
      {/* incense held between the joined palms while lighting it */}
      <FixedIncense group={incense} />
    </Monk>
  )

  return (
    <>
      <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false} position={[player.pos.x, player.pos.y, player.pos.z]} enabledRotations={[false, false, false]}>
        <CapsuleCollider ref={collider} args={[CAPSULE.half, CAPSULE.radius]} position={[0, CAPSULE.half + CAPSULE.radius, 0]} />
      </RigidBody>
      <group ref={root}>
        {spec ? (
          <CharacterBoundary fallback={figure}>
            <Suspense fallback={figure}>
              <AnimatedCharacter spec={spec} getState={animState} fallback={figure} tint={look === null ? undefined : robeColor(look)} onPose={onPose} />
            </Suspense>
          </CharacterBoundary>
        ) : (
          figure
        )}
        {held.node}
      </group>
      <TargetMarker />
    </>
  )
}
