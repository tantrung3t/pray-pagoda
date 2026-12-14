// The incense rite on a skinned Mixamo character (see src/lib/incenseRite.ts for the timing): the palms joined
// around the sticks (the arm pose praying.fbx has 3.0 s in), raised before the face, then moved over the
// burner's bowl by a two-bone IK of both arms, the hands turned so the fingers (and the sticks) point up.
// Applied every frame after the clip and the body's bend, by AnimatedCharacter.
import * as THREE from 'three'
import type { RitePose } from '../../lib/incenseRite'
import { STICK_BELOW } from '../../lib/incenseRite'
import { findBone } from './handGrips'

/** Bones of the shoulders, arms and hands (fingers included), as track node names ("mixamorigLeftForeArm"). */
export const ARM_BONE = /(Left|Right)(Shoulder|Arm|ForeArm|Hand\w*)$/
/** Time in praying.fbx whose arm pose is used: palms joined before the chest. */
const JOINED_AT = 3.0

const SIDES = ['Left', 'Right'] as const

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _t = new THREE.Vector3()
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const _n = new THREE.Vector3()
const _ax0 = new THREE.Vector3()
const _ax1 = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _qa = new THREE.Quaternion()
const _qb = new THREE.Quaternion()
const _qp = new THREE.Quaternion()
const _qr = new THREE.Quaternion()
const _qc = new THREE.Quaternion()

const clampDot = (x: number) => Math.min(1, Math.max(-1, x))
const angleBetween = (u: THREE.Vector3, v: THREE.Vector3) => Math.acos(clampDot(u.dot(v) / (u.length() * v.length() || 1)))

/** Sets a bone's rotation so that its world rotation is `q` (its parent's world matrix must be current). */
function setWorldQuat(bone: THREE.Object3D, q: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(_qp)
  bone.quaternion.copy(_qp.invert().multiply(q))
}

/** Rotates a bone by the world rotation `r` (premultiplied), keeping its position. */
function rotateWorld(bone: THREE.Object3D, r: THREE.Quaternion) {
  bone.getWorldQuaternion(_q2)
  setWorldQuat(bone, _q2.premultiply(r))
}

interface Arm {
  upper: THREE.Object3D
  fore: THREE.Object3D
  hand: THREE.Object3D
  knuckles: THREE.Object3D
  /** +1 for the left arm (the model's +x side), -1 for the right */
  out: number
}

export class RiteRig {
  private held: [THREE.Object3D, THREE.Quaternion][] = []
  private arms: Arm[] = []
  private chest?: THREE.Object3D
  private head?: THREE.Object3D
  private headTop?: THREE.Object3D
  /** the chest's rest rotation in the model's frame (inverted) */
  private chestRestInv = new THREE.Quaternion()
  /** every bone the rite turns (restored to the clip's pose each frame by AnimatedCharacter) */
  readonly bones: THREE.Object3D[] = []
  readonly ok: boolean

  /** `model`: the skinned model in its rest pose; `pray`: praying.fbx, retargeted to it. */
  constructor(
    private model: THREE.Object3D,
    pray: THREE.AnimationClip | undefined,
  ) {
    for (const t of pray?.tracks ?? []) {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name)
      const bone = propertyName === 'quaternion' && ARM_BONE.test(nodeName) ? model.getObjectByName(nodeName) : undefined
      if (!bone) continue
      const q = t.InterpolantFactoryMethodLinear(new Float32Array(4)).evaluate(Math.min(JOINED_AT, pray!.duration))
      this.held.push([bone, new THREE.Quaternion().fromArray(q)])
      this.bones.push(bone)
    }
    for (const side of SIDES) {
      const upper = findBone(model, `${side}Arm`)
      const fore = findBone(model, `${side}ForeArm`)
      const hand = findBone(model, `${side}Hand`)
      const knuckles = findBone(model, `${side}HandMiddle1`)
      if (upper && fore && hand && knuckles) this.arms.push({ upper, fore, hand, knuckles, out: side === 'Left' ? 1 : -1 })
    }
    this.chest = findBone(model, 'Spine2')
    this.head = findBone(model, 'Head')
    this.headTop = findBone(model, 'HeadTop_End')
    if (this.chest) {
      model.updateMatrixWorld(true)
      model.getWorldQuaternion(_qr)
      this.chest.getWorldQuaternion(this.chestRestInv)
      this.chestRestInv.premultiply(_qr.invert()).invert()
    }
    this.ok = this.held.length > 0 && this.arms.length === 2 && !!this.chest && !!this.head
  }

  /** World grip of an arm: halfway between the wrist and the knuckles. */
  private grip(arm: Arm, out: THREE.Vector3) {
    arm.hand.getWorldPosition(out)
    return out.add(arm.knuckles.getWorldPosition(_w)).multiplyScalar(0.5)
  }

  /**
   * Applies the rite's arm pose on top of the clip (and the body's bend, already applied). `plant`: the world
   * point on the ash where the sticks go in. `brow` (0–1) raises the joined hands to the forehead instead of
   * before the face (the prostration, no sticks). Expects up-to-date world matrices.
   */
  apply(pose: RitePose, plant: THREE.Vector3 | null, brow = 0) {
    if (!this.ok || pose.arms <= 0) return
    const model = this.model
    // 1. palms joined around the sticks
    for (const [bone, q] of this.held) bone.quaternion.slerp(q, pose.arms)
    model.updateMatrixWorld(true)
    const ik = Math.max(pose.raise, pose.reach) * pose.arms
    if (ik <= 1e-3) return
    // the chest's frame (the model faces +z, +x is its left), bent with the body
    this.chest!.getWorldQuaternion(_qc).multiply(this.chestRestInv)
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(_qc)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(_qc)
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(_qc)
    // 2. where the joined hands go: before the face, or over the bowl
    const head = this.head!.getWorldPosition(new THREE.Vector3())
    const size = this.headTop ? this.headTop.getWorldPosition(_v).distanceTo(head) : 0.2
    const raised = head.clone().addScaledVector(fwd, 0.85 * size + 0.1).addScaledVector(up, -0.05 * size)
    if (brow > 0) raised.lerp(_v.copy(head).addScaledVector(fwd, 0.75 * size + 0.05).addScaledVector(up, 0.45 * size), brow)
    const target = raised
    if (plant && pose.reach > 0) {
      const over = plant.clone()
      over.y += pose.lift + STICK_BELOW
      target.lerp(over, pose.reach)
    }
    const [L, R] = this.arms
    const gl = this.grip(L, new THREE.Vector3())
    const gr = this.grip(R, new THREE.Vector3())
    const mid = gl.clone().add(gr).multiplyScalar(0.5)
    target.lerp(mid, 1 - ik)
    // out of reach (a short-armed model): draw the joined hands back towards the shoulders, so they stay joined
    let excess = 0
    const shoulders = new THREE.Vector3()
    for (const arm of this.arms) {
      const sh = arm.upper.getWorldPosition(_a)
      shoulders.addScaledVector(sh, 0.5)
      const wrist = arm.hand.getWorldPosition(_b)
      const reach = sh.distanceTo(arm.fore.getWorldPosition(_c)) + _c.distanceTo(wrist) + this.grip(arm, _v).distanceTo(wrist) - 0.015
      const goal = (arm === L ? gl : gr).clone().sub(mid).add(target)
      excess = Math.max(excess, goal.distanceTo(sh) - reach)
    }
    if (excess > 0) target.addScaledVector(_t.copy(shoulders).sub(target).normalize(), excess)
    // fingers (and sticks) upright, leaning forwards a little; straight up over the bowl
    const fingers = up.clone().addScaledVector(fwd, 0.3).normalize()
    fingers.lerp(_v.set(0, 1, 0).addScaledVector(fwd, 0.2).normalize(), pose.reach).normalize()
    for (const arm of this.arms) {
      // keep the hands' offsets from their middle, so the palms stay joined
      const g = arm === L ? gl : gr
      const goal = g.clone().sub(mid).add(target)
      const pole = arm.upper.getWorldPosition(new THREE.Vector3()).addScaledVector(up, -0.5).addScaledVector(left, 0.45 * arm.out).addScaledVector(fwd, -0.15)
      this.solve(arm, goal, pole)
      // turn the hand so the fingers point `fingers`, then reach again with the hand turned
      const dir = arm.knuckles.getWorldPosition(_a).sub(arm.hand.getWorldPosition(_b)).normalize()
      _q.setFromUnitVectors(dir, fingers)
      _qa.identity().slerp(_q, ik)
      arm.hand.getWorldQuaternion(_qb).premultiply(_qa)
      const want = _qb.clone()
      setWorldQuat(arm.hand, want)
      arm.hand.updateMatrixWorld(true)
      this.solve(arm, goal, pole)
      arm.fore.updateMatrixWorld(true)
      setWorldQuat(arm.hand, want)
      arm.hand.updateMatrixWorld(true)
    }
  }

  /** Two-bone IK: turns the upper arm and forearm so the grip reaches `goal`, the elbow towards `pole`. */
  private solve(arm: Arm, goal: THREE.Vector3, pole: THREE.Vector3) {
    const { upper, fore, hand } = arm
    const a = upper.getWorldPosition(_a)
    const b = fore.getWorldPosition(_b)
    const wrist = hand.getWorldPosition(_c)
    // the wrist's goal: the grip's goal minus the grip's offset from the wrist
    const t = _t.copy(goal).sub(this.grip(arm, _v)).add(wrist)
    const lab = b.distanceTo(a)
    const lcb = wrist.distanceTo(b)
    const lat = THREE.MathUtils.clamp(t.distanceTo(a), Math.abs(lab - lcb) + 1e-4, lab + lcb - 1e-4)
    const ca = _v.copy(wrist).sub(a)
    const ba = _w.copy(b).sub(a)
    const ta = _n.copy(t).sub(a)
    const acab0 = angleBetween(ca, ba)
    const babc0 = angleBetween(_ax1.copy(a).sub(b), _ax0.copy(wrist).sub(b))
    const acat0 = angleBetween(ca, ta)
    const acab1 = Math.acos(clampDot((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat)))
    const babc1 = Math.acos(clampDot((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb)))
    const axis0 = _ax0.crossVectors(ca, ba)
    if (axis0.lengthSq() < 1e-10) axis0.crossVectors(ca, _ax1.copy(pole).sub(a))
    axis0.normalize()
    const axis1 = _ax1.crossVectors(ca, ta)
    const r0 = new THREE.Quaternion().setFromAxisAngle(axis0, acab1 - acab0)
    const r1 = new THREE.Quaternion().setFromAxisAngle(axis0, babc1 - babc0)
    const r2 = axis1.lengthSq() > 1e-10 ? new THREE.Quaternion().setFromAxisAngle(axis1.normalize(), acat0) : new THREE.Quaternion()
    // forearm first (in the original frame), then the upper arm carries it
    rotateWorld(fore, r1)
    rotateWorld(upper, r2.multiply(r0))
    upper.updateMatrixWorld(true)
    // twist about the shoulder-to-wrist line so the elbow points towards the pole
    const a2 = upper.getWorldPosition(_a)
    const w2 = hand.getWorldPosition(_c)
    const n = _n.copy(w2).sub(a2).normalize()
    const e = fore.getWorldPosition(_b).sub(a2)
    const p = _v.copy(pole).sub(a2)
    e.addScaledVector(n, -e.dot(n))
    p.addScaledVector(n, -p.dot(n))
    if (e.lengthSq() > 1e-8 && p.lengthSq() > 1e-8) {
      const ang = Math.atan2(_w.crossVectors(e, p).dot(n), e.dot(p)) // signed angle about n
      rotateWorld(upper, _q.setFromAxisAngle(n, ang))
      upper.updateMatrixWorld(true)
    }
  }
}
