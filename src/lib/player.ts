// Mutable state of the player character, updated every frame outside React.
import * as THREE from 'three'
import { findPath } from './pathfinding'

export type PlayerAction = 'none' | 'pray' | 'bow' | 'sit' | 'crouch' | 'toss' | 'ring'

export const player = {
  pos: new THREE.Vector3(0, 0, 24),
  /** facing angle around Y; 0 = +z, PI = -z */
  yaw: Math.PI,
  target: null as THREE.Vector3 | null,
  /** remaining corners of the current path after `target` */
  waypoints: [] as THREE.Vector3[],
  /** yaw to turn to once the walk target is reached */
  arriveYaw: null as number | null,
  onArrive: null as (() => void) | null,
  moving: false,
  action: 'none' as PlayerAction,
  actionStart: 0,
  actionUntil: 0,
  /** bumped on teleport so the camera can snap behind the player */
  teleportNonce: 0,
  /** height above the feet the camera looks at (CharacterSpec.eye of the player's model) */
  eye: 1.3,
  /** incense sticks the visitor holds while lighting incense (the 'pray' action), until they are planted */
  incenseCount: 3,
  /** the incense rite under way (the 'pray' action; src/lib/incenseRite.ts), until its sticks are planted and it ends */
  rite: null as IncenseRite | null,
}

export interface IncenseRite {
  /** where the sticks are planted, relative to the burner's centre (x, z) */
  plant: [number, number]
  planted: boolean
  /** puts the sticks in the burner: at RITE_PLANT, or at once when the visitor walks off before */
  onPlant: () => void
}

export const now = () => performance.now() / 1000

export function walkTo(x: number, z: number, opts: { yaw?: number; onArrive?: () => void } = {}) {
  // sitting or prostrating: get up and go (the incense rite finishes first)
  if (player.action === 'sit' || player.action === 'bow') clearAction()
  // follow the navigation mesh around obstacles; fall back to a straight line
  const path = findPath(player.pos, new THREE.Vector3(x, player.pos.y, z))
  if (path && path.length) {
    // keep the exact requested end point (the mesh is shrunk by the walker's radius)
    const last = path[path.length - 1]
    if (Math.hypot(last.x - x, last.z - z) < 0.6) last.set(x, last.y, z)
    player.target = path[0]
    player.waypoints = path.slice(1)
  } else {
    player.target = new THREE.Vector3(x, 0, z)
    player.waypoints = []
  }
  player.arriveYaw = opts.yaw ?? null
  player.onArrive = opts.onArrive ?? null
}

export function stopWalking() {
  player.target = null
  player.waypoints = []
  player.onArrive = null
  player.arriveYaw = null
}

/** Play an action animation; `seconds = Infinity` keeps it until clearAction(). */
export function doAction(action: PlayerAction, seconds: number) {
  stopWalking()
  player.action = action
  player.actionStart = now()
  player.actionUntil = player.actionStart + seconds
}

export function clearAction() {
  player.action = 'none'
}

/**
 * How the camera may frame the player's current ritual, for CameraRig: a three-quarter view `angle` radians
 * round from straight behind (on the side the camera is already on), `dist` metres away (clamped) and
 * `height` above the look-at point. Null when nothing is framed (the user is free to turn the camera anyway).
 */
export interface RitualFraming {
  angle: number
  dist: [min: number, max: number]
  height: number
}
export function ritualFraming(): RitualFraming | null {
  // the incense rite: the kneeling, the bows and the hands over the burner
  if (player.action === 'pray' && player.rite) return { angle: 0.8, dist: [2.6, 4], height: 1.1 }
  // the prostration: more from the side, so the forehead and the hands on the floor are seen
  if (player.action === 'bow') return { angle: 1.25, dist: [2.6, 3.6], height: 0.9 }
  return null
}

export function teleport(x: number, z: number, yaw: number) {
  stopWalking()
  clearAction()
  player.pos.set(x, player.pos.y, z)
  player.yaw = yaw
  player.teleportNonce++
}

/** Keys currently held for keyboard movement. */
export const heldKeys = new Set<string>()

/** Virtual joystick on touch screens: x = right, y = forward, each in -1..1. */
export const joystick = { x: 0, y: 0, active: false }
