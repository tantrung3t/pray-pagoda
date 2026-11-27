// Mutable state of the player character, updated every frame outside React.
import * as THREE from 'three'

export type PlayerAction = 'none' | 'pray' | 'bow' | 'sit' | 'crouch' | 'toss' | 'ring'

export const player = {
  pos: new THREE.Vector3(0, 0, 24),
  /** facing angle around Y; 0 = +z, PI = -z */
  yaw: Math.PI,
  target: null as THREE.Vector3 | null,
  /** yaw to turn to once the walk target is reached */
  arriveYaw: null as number | null,
  onArrive: null as (() => void) | null,
  moving: false,
  action: 'none' as PlayerAction,
  actionStart: 0,
  actionUntil: 0,
  /** bumped on teleport so the camera can snap behind the player */
  teleportNonce: 0,
}

export const now = () => performance.now() / 1000

export function walkTo(x: number, z: number, opts: { yaw?: number; onArrive?: () => void } = {}) {
  if (player.action === 'sit') clearAction()
  player.target = new THREE.Vector3(x, 0, z)
  player.arriveYaw = opts.yaw ?? null
  player.onArrive = opts.onArrive ?? null
}

export function stopWalking() {
  player.target = null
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
