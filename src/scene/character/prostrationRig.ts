// The prostration ("Lạy Phật", src/lib/prostration.ts for the timing) on a skinned Mixamo character, on top
// of praying.fbx's kneeling pose: the hips sit back towards the heels around the knees, the back bends
// forward until the forehead rests on the cushion (measured on the head's own vertices, so a big chibi head
// touches without sinking in), the legs are solved again so the knees and feet stay where the clip put
// them, and both hands go flat on the floor beside the head, palms down. The joined palms before the chest
// and the forehead come from the incense rite's arm rig (riteRig.ts). Applied every frame after the clip by
// AnimatedCharacter, which restores every bone it turns (`bones`, and the hips' position) before the next.
import * as THREE from 'three'
import { surfaceAt, type ProstrationPose } from '../../lib/prostration'
import type { RiteRig } from './riteRig'
import { findBone } from './handGrips'

/** Backward lean of the thighs from upright at the deepest point (rad): the hips sink towards the heels. */
const THIGH_BACK = 0.75
/** Forward pitch of the hips, then of the back (shared over the spine), then of the neck and head (rad). */
const HIP_PITCH = 1.1
const SPINE_PITCH: [string, number][] = [
  ['Spine', 0.2],
  ['Spine1', 0.25],
  ['Spine2', 0.25],
]
const HEAD_PITCH: [string, number][] = [
  ['Neck', 0.2],
  ['Head', 0.25],
]
/** How much the kneeling body is raised where the knees rest on the cushion, so they sink in only a little (m). */
const KNEE_LIFT = 0.025
/** How much the hips' pitch may be changed (either way, rad) to bring the forehead down onto the surface. */
const PITCH_RANGE: [number, number] = [-0.4, 0.5]
/** How far the forehead may be pulled down or pushed up onto the surface by moving the hips (m). */
const CONTACT_RANGE = 0.12
/** Hands on the floor: beside the head (sideways from its contact point, m), a little behind it, wrist height. */
const HAND_SIDE = 0.24
const HAND_BACK = 0.0
const WRIST_UP = 0.028
/** At most this many head vertices are kept to find the head's lowest point. */
const HEAD_POINTS = 360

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
const _qp = new THREE.Quaternion()
const _qm = new THREE.Quaternion()
const _m = new THREE.Matrix4()
const _m2 = new THREE.Matrix4()

const clampDot = (x: number) => Math.min(1, Math.max(-1, x))
const angleBetween = (u: THREE.Vector3, v: THREE.Vector3) => Math.acos(clampDot(u.dot(v) / (u.length() * v.length() || 1)))
const ease = (x: number, a: number, b: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

function setWorldQuat(bone: THREE.Object3D, q: THREE.Quaternion) {
  bone.parent!.getWorldQuaternion(_qp)
  bone.quaternion.copy(_qp.invert().multiply(q))
}

function rotateWorld(bone: THREE.Object3D, r: THREE.Quaternion) {
  bone.getWorldQuaternion(_q2)
  setWorldQuat(bone, _q2.premultiply(r))
}

function setWorldPos(bone: THREE.Object3D, p: THREE.Vector3) {
  bone.position.copy(bone.parent!.worldToLocal(_v.copy(p)))
}

/**
 * Two-bone IK: turns `upper` and `mid` so the joint `end` reaches `goal`, the middle joint (elbow, knee)
 * towards `pole`. World matrices must be current; they are on return.
 */
function twoBone(upper: THREE.Object3D, mid: THREE.Object3D, end: THREE.Object3D, goal: THREE.Vector3, pole: THREE.Vector3) {
  const a = upper.getWorldPosition(_a)
  const b = mid.getWorldPosition(_b)
  const c = end.getWorldPosition(_c)
  const lab = b.distanceTo(a)
  const lcb = c.distanceTo(b)
  const lat = THREE.MathUtils.clamp(goal.distanceTo(a), Math.abs(lab - lcb) + 1e-4, lab + lcb - 1e-4)
  const ca = _v.copy(c).sub(a)
  const ba = _w.copy(b).sub(a)
  const ta = _n.copy(goal).sub(a)
  const acab0 = angleBetween(ca, ba)
  const babc0 = angleBetween(_ax1.copy(a).sub(b), _ax0.copy(c).sub(b))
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
  rotateWorld(mid, r1)
  rotateWorld(upper, r2.multiply(r0))
  upper.updateMatrixWorld(true)
  // twist about the root-to-end line so the middle joint points towards the pole
  const a2 = upper.getWorldPosition(_a)
  const c2 = end.getWorldPosition(_c)
  const n = _n.copy(c2).sub(a2).normalize()
  const e = mid.getWorldPosition(_b).sub(a2)
  const p = _v.copy(pole).sub(a2)
  e.addScaledVector(n, -e.dot(n))
  p.addScaledVector(n, -p.dot(n))
  if (e.lengthSq() > 1e-8 && p.lengthSq() > 1e-8) {
    const ang = Math.atan2(_w.crossVectors(e, p).dot(n), e.dot(p))
    rotateWorld(upper, _q.setFromAxisAngle(n, ang))
    upper.updateMatrixWorld(true)
  }
}

interface Leg {
  up: THREE.Object3D
  knee: THREE.Object3D
  foot: THREE.Object3D
  /** the clip's ankle position and foot rotation (world), this frame */
  ankle: THREE.Vector3
  footQ: THREE.Quaternion
  kneeAt: THREE.Vector3
}

interface Arm {
  upper: THREE.Object3D
  fore: THREE.Object3D
  hand: THREE.Object3D
  /** +1 for the left arm (the model's +x side), -1 for the right */
  out: number
  /** the hand's frame in its own space: finger direction and palm normal, as basis columns (x: fingers, y: palm normal, z: across) */
  basis: THREE.Matrix4
}

/** Head vertices in the head bone's frame, per skinned mesh, to find the head's lowest point. */
interface HeadCloud {
  mesh: THREE.SkinnedMesh
  pts: Float32Array
}

export class ProstrationRig {
  readonly ok: boolean
  /** every bone this rig turns, besides the incense rite's arm bones (restored each frame by AnimatedCharacter) */
  readonly bones: THREE.Object3D[] = []
  readonly hips?: THREE.Object3D
  private spine: [THREE.Object3D, number][] = []
  private neck: [THREE.Object3D, number][] = []
  private head?: THREE.Object3D
  private legs: Leg[] = []
  private arms: Arm[] = []
  private clouds: HeadCloud[] = []
  /** the lowest point of the head found by the last apply (world), for checks */
  readonly contact = new THREE.Vector3()

  /** `model`: the skinned model in its rest pose (T-pose, palms down). */
  constructor(private model: THREE.Object3D) {
    this.hips = findBone(model, 'Hips')
    this.head = findBone(model, 'Head')
    for (const [n, w] of SPINE_PITCH) {
      const b = findBone(model, n)
      if (b) this.spine.push([b, w])
    }
    for (const [n, w] of HEAD_PITCH) {
      const b = findBone(model, n)
      if (b) this.neck.push([b, w])
    }
    for (const side of SIDES) {
      const up = findBone(model, `${side}UpLeg`)
      const knee = findBone(model, `${side}Leg`)
      const foot = findBone(model, `${side}Foot`)
      if (up && knee && foot) this.legs.push({ up, knee, foot, ankle: new THREE.Vector3(), footQ: new THREE.Quaternion(), kneeAt: new THREE.Vector3() })
    }
    model.updateMatrixWorld(true)
    model.getWorldQuaternion(_qm).invert()
    for (const side of SIDES) {
      const upper = findBone(model, `${side}Arm`)
      const fore = findBone(model, `${side}ForeArm`)
      const hand = findBone(model, `${side}Hand`)
      const knuckles = findBone(model, `${side}HandMiddle1`)
      if (!upper || !fore || !hand || !knuckles) continue
      // fingers along the middle finger's bone; the palm faces down in the rest pose (model frame)
      const fingers = knuckles.position.clone().normalize()
      const qHand = hand.getWorldQuaternion(new THREE.Quaternion()).premultiply(_qm)
      const palm = new THREE.Vector3(0, -1, 0).applyQuaternion(qHand.invert())
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize()
      const across = new THREE.Vector3().crossVectors(fingers, palm)
      this.arms.push({ upper, fore, hand, out: side === 'Left' ? 1 : -1, basis: new THREE.Matrix4().makeBasis(fingers, palm, across) })
    }
    if (this.head) this.collectHead(this.head)
    if (this.hips) this.bones.push(this.hips)
    for (const [b] of [...this.spine, ...this.neck]) this.bones.push(b)
    for (const l of this.legs) this.bones.push(l.up, l.knee, l.foot)
    for (const a of this.arms) this.bones.push(a.upper, a.fore, a.hand)
    this.ok = !!this.hips && !!this.head && this.spine.length > 0 && this.legs.length === 2 && this.arms.length === 2 && this.clouds.length > 0
  }

  /** The vertices bound (almost) only to the head, in the head bone's frame, at most HEAD_POINTS of them. */
  private collectHead(head: THREE.Object3D) {
    const found: { mesh: THREE.SkinnedMesh; list: number[] }[] = []
    let total = 0
    this.model.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh
      if (!mesh.isSkinnedMesh) return
      const idx = mesh.skeleton.bones.indexOf(head as THREE.Bone)
      const g = mesh.geometry
      const si = g.getAttribute('skinIndex')
      const sw = g.getAttribute('skinWeight')
      const pos = g.getAttribute('position')
      if (idx < 0 || !si || !sw || !pos) return
      const list: number[] = []
      for (let i = 0; i < pos.count; i++) {
        let w = 0
        for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === idx) w += sw.getComponent(i, k)
        if (w > 0.9) list.push(i)
      }
      if (list.length) {
        found.push({ mesh, list })
        total += list.length
      }
    })
    const stride = Math.max(1, Math.ceil(total / HEAD_POINTS))
    for (const { mesh, list } of found) {
      const pos = mesh.geometry.getAttribute('position')
      const idx = mesh.skeleton.bones.indexOf(head as THREE.Bone)
      // bind-pose vertex -> the head bone's frame
      _m.multiplyMatrices(mesh.skeleton.boneInverses[idx], mesh.bindMatrix)
      const pts: number[] = []
      for (let j = 0; j < list.length; j += stride) {
        _v.fromBufferAttribute(pos, list[j]).applyMatrix4(_m)
        pts.push(_v.x, _v.y, _v.z)
      }
      this.clouds.push({ mesh, pts: new Float32Array(pts) })
    }
  }

  /** The head's lowest point (world) in `out`; world matrices must be current. */
  private lowestHead(out: THREE.Vector3) {
    let best = Infinity
    for (const { mesh, pts } of this.clouds) {
      // world = meshWorld * bindMatrixInverse * headWorld * p (the first two cancel in the default "attached" mode)
      _m2.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse).multiply(this.head!.matrixWorld)
      const e = _m2.elements
      for (let i = 0; i < pts.length; i += 3) {
        const x = pts[i]
        const y = pts[i + 1]
        const z = pts[i + 2]
        const wy = e[1] * x + e[5] * y + e[9] * z + e[13]
        if (wy < best) {
          best = wy
          out.set(e[0] * x + e[4] * y + e[8] * z + e[12], wy, e[2] * x + e[6] * y + e[10] * z + e[14])
        }
      }
    }
    return out
  }

  /** Pitches the hips (the whole body above the legs) forward by `angle` about the point `pivot`. */
  private pitchHips(pivot: THREE.Vector3, angle: number, left: THREE.Vector3) {
    const hips = this.hips!
    _q.setFromAxisAngle(left, angle)
    const p = hips.getWorldPosition(new THREE.Vector3()).sub(pivot).applyQuaternion(_q).add(pivot)
    rotateWorld(hips, _q)
    setWorldPos(hips, p)
    this.model.updateMatrixWorld(true)
  }

  /** Pitches bones forward (about the model's left-right axis), sharing `angle` out by weight. */
  private pitch(list: [THREE.Object3D, number][], angle: number, left: THREE.Vector3) {
    for (const [bone, share] of list) rotateWorld(bone, _q.setFromAxisAngle(left, angle * share))
    this.model.updateMatrixWorld(true)
  }

  /**
   * Applies the pose on top of the clip (praying.fbx kneeling, already played). `rite` joins the palms and
   * raises them to the forehead. World matrices must be current.
   */
  apply(pose: ProstrationPose, rite: RiteRig | null) {
    if (!this.ok) return
    const model = this.model
    // for automated checks in development: the rig in use (its `contact`) from the model; not enumerable, so copies of userData skip it
    if (import.meta.env.DEV && model.userData.prostrationRig !== this) Object.defineProperty(model.userData, 'prostrationRig', { value: this, configurable: true })
    const floor = model.getWorldPosition(_t).y
    model.getWorldQuaternion(_qm)
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(_qm)
    fwd.y = 0
    fwd.normalize()
    const up = new THREE.Vector3(0, 1, 0)
    const left = new THREE.Vector3().crossVectors(up, fwd)
    const down = pose.down
    const hips = this.hips!
    // kneeling on the cushion (praying.fbx: 0.4 s standing, 2.0 s kneeling)
    const kneel = THREE.MathUtils.clamp((pose.body - 0.4) / 1.6, 0, 1)

    if (down > 1e-3 || kneel > 1e-3) {
      // the clip's knees and feet (they stay put)
      const knees = new THREE.Vector3()
      for (const l of this.legs) {
        l.foot.getWorldPosition(l.ankle)
        l.foot.getWorldQuaternion(l.footQ)
        l.knee.getWorldPosition(l.kneeAt)
        knees.addScaledVector(l.kneeAt, 0.5)
      }
      // 1. the hip joints swing back and down around the knees, as the thighs lean back towards the heels
      const u0 = this.legs[0].up.getWorldPosition(new THREE.Vector3()).add(this.legs[1].up.getWorldPosition(_v)).multiplyScalar(0.5)
      const rel = u0.clone().sub(knees)
      // the whole kneeling body a little higher on the cushion
      knees.y += KNEE_LIFT * kneel * Math.min(1, surfaceAt(knees.x, knees.z) / 0.05)
      const along = rel.dot(fwd)
      const rise = rel.y
      const side = rel.clone().addScaledVector(fwd, -along)
      side.y = 0
      const len = Math.hypot(along, rise)
      const phi0 = Math.atan2(-along, rise)
      const phi = phi0 + (Math.max(phi0, THIGH_BACK) - phi0) * down
      const u = knees.clone().add(side).addScaledVector(fwd, -Math.sin(phi) * len).addScaledVector(up, Math.cos(phi) * len)
      setWorldPos(hips, hips.getWorldPosition(new THREE.Vector3()).add(u).sub(u0))
      model.updateMatrixWorld(true)
      // 2. the body pitches forward about the hip joints (so the thighs keep their length to the knees), the back rounds, the head bows
      this.pitchHips(u, HIP_PITCH * down, left)
      this.pitch(this.spine, down, left)
      this.pitch(this.neck, down, left)
      // 3. the forehead onto the cushion or the floor: never into it, and touching it when all the way down.
      // First pitch the body further about the hip joints (a few Newton steps: a point ahead of them drops by
      // its distance times the angle), then move the body up or down for what is left.
      const want = () => {
        const low = this.lowestHead(this.contact)
        const gap = floor + surfaceAt(low.x, low.z) + 0.004 - low.y
        // gap > 0: the head would sink in; gap < 0: it is above the surface, lowered onto it near the bottom
        return gap > 0 ? gap : gap * ease(down, 0.6, 1)
      }
      let extra = 0
      for (let i = 0; i < 4; i++) {
        const w = want()
        const lever = Math.max(0.15, _w.copy(this.contact).sub(u).dot(fwd))
        const step = THREE.MathUtils.clamp(-w / lever, PITCH_RANGE[0] - extra, PITCH_RANGE[1] - extra)
        if (Math.abs(step) < 0.002) break
        extra += step
        this.pitchHips(u, step, left)
      }
      const corr = THREE.MathUtils.clamp(want(), -CONTACT_RANGE, CONTACT_RANGE)
      if (Math.abs(corr) > 1e-4) {
        setWorldPos(hips, hips.getWorldPosition(new THREE.Vector3()).addScaledVector(up, corr))
        model.updateMatrixWorld(true)
        this.contact.y += corr
      }
      // 4. the legs reach the clip's feet again, knees forward
      for (const l of this.legs) {
        const pole = l.kneeAt.clone().addScaledVector(fwd, 0.5)
        twoBone(l.up, l.knee, l.foot, l.ankle, pole)
        setWorldQuat(l.foot, l.footQ)
      }
      model.updateMatrixWorld(true)
    }

    // 5. palms joined before the chest, or raised to the forehead
    rite?.apply({ body: pose.body, arms: pose.arms, raise: pose.raise, reach: 0, lift: 0, upright: 0, bend: 0, nod: 0 }, null, 1)

    // 6. both hands flat on the floor beside the head
    const k = pose.hands
    if (k <= 1e-3) return
    model.updateMatrixWorld(true)
    const low = down > 1e-3 ? this.contact : this.lowestHead(this.contact)
    // level with the forehead, either side of the body's middle line
    const root = model.getWorldPosition(new THREE.Vector3())
    const mid = root.addScaledVector(fwd, _w.copy(low).sub(root).dot(fwd) - HAND_BACK)
    for (const arm of this.arms) {
      const target = mid.clone().addScaledVector(left, HAND_SIDE * arm.out)
      target.y = floor + surfaceAt(target.x, target.z) + WRIST_UP
      const wrist = arm.hand.getWorldPosition(new THREE.Vector3())
      const goal = wrist.lerp(target, k)
      // elbows out to the side and down, so the forearms lie along the floor
      const pole = arm.upper.getWorldPosition(new THREE.Vector3()).addScaledVector(left, 0.5 * arm.out).addScaledVector(up, -0.35).addScaledVector(fwd, -0.1)
      const handQ = arm.hand.getWorldQuaternion(new THREE.Quaternion())
      twoBone(arm.upper, arm.fore, arm.hand, goal, pole)
      // palm down, fingers forward (turned in a little)
      const fingers = fwd.clone().addScaledVector(left, -0.25 * arm.out).normalize()
      const palm = new THREE.Vector3(0, -1, 0)
      const across = new THREE.Vector3().crossVectors(fingers, palm)
      _m.makeBasis(fingers, palm, across).multiply(_m2.copy(arm.basis).invert())
      const flat = new THREE.Quaternion().setFromRotationMatrix(_m)
      setWorldQuat(arm.hand, handQ.slerp(flat, k))
      arm.hand.updateMatrixWorld(true)
    }
  }
}
