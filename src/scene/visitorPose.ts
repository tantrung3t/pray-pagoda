// Poses of the procedural visitor figure (npc/Monk.tsx, kind "visitor"), shared by the local player
// (Player.tsx) and the other visitors seen online (RemotePlayers.tsx).
import type * as THREE from 'three'
import type { MonkRig } from './npc/Monk'
import { ritePose } from '../lib/incenseRite'
import { prostrationPose } from '../lib/prostration'

/** idle, walk, or one of the player actions (src/lib/player.ts) */
export type VisitorAnim = 'idle' | 'walk' | 'pray' | 'bow' | 'sit' | 'crouch' | 'toss' | 'ring'

/** Bend the body forward around the hips instead of the feet. */
function bend(body: THREE.Group, angle: number, sink = 0) {
  const hip = 0.85
  body.rotation.x = angle
  // keep the hip joint fixed: p' = pivot - R * pivot
  body.position.y = hip - hip * Math.cos(angle) - sink
  body.position.z = -hip * Math.sin(angle)
}

const JOINED_L: [number, number, number] = [-1.25, 0, 0.65]
const JOINED_R: [number, number, number] = [-1.25, 0, -0.65]

/**
 * Poses the rig for one frame.
 * @param a      animation state
 * @param k      seconds since the current action started
 * @param phase  walk cycle phase (advance by ~7.5 rad per metre-ish of walking, see Player.tsx)
 */
export function poseVisitor(rig: MonkRig, a: VisitorAnim, k: number, phase: number) {
  const moving = a === 'walk'
  const body = rig.body
  if (body) {
    body.rotation.set(0, 0, 0)
    body.position.set(0, 0, 0)
  }
  const walkSwing = moving ? Math.sin(phase) : 0
  if (rig.footL) rig.footL.position.z = 0.12 + walkSwing * 0.14
  if (rig.footR) rig.footR.position.z = 0.12 - walkSwing * 0.14
  if (body && moving) body.position.y = Math.abs(Math.cos(phase)) * 0.03
  let armL: [number, number, number] = [walkSwing * 0.4, 0, 0.06]
  let armR: [number, number, number] = [-walkSwing * 0.4, 0, -0.06]

  if (a === 'pray') {
    // the incense rite: raise the incense, bow three times, lean over the burner to plant it
    armL = JOINED_L
    armR = JOINED_R
    if (body) bend(body, ritePose(k).bend)
  } else if (a === 'bow') {
    // the prostration (src/lib/prostration.ts): kneel (the body sinks), bend deep with the hands forward to
    // the floor three times, stand, a small bow
    const p = prostrationPose(k)
    const kneel = (p.body - 0.4) / 1.6
    armL = [JOINED_L[0] - 0.5 * p.hands, 0, JOINED_L[2] * (1 - p.hands)]
    armR = [JOINED_R[0] - 0.5 * p.hands, 0, JOINED_R[2] * (1 - p.hands)]
    if (body) bend(body, p.down * 1.3 + p.bend, kneel * 0.4 + p.down * 0.15)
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
    armL = JOINED_L
    armR = JOINED_R
    if (body) bend(body, Math.sin(Math.min(1, k / 1.6) * Math.PI) * 0.3)
  }
  rig.armL?.rotation.set(...armL)
  rig.armR?.rotation.set(...armR)
}
