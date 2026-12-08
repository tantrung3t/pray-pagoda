// Where a skinned Mixamo character holds things: bones by name and the grip point of each hand, for props
// placed by the pose every frame (the novice's broom and book, the incense sticks in a visitor's hands).
import * as THREE from 'three'

export type Side = 'Left' | 'Right'

const boneMaps = new WeakMap<THREE.Object3D, Map<string, THREE.Object3D>>()

/** A bone of a skinned model by its Mixamo base name ("RightHand"), with or without the "mixamorig" prefix. */
export function findBone(model: THREE.Object3D, name: string): THREE.Object3D | undefined {
  let map = boneMaps.get(model)
  if (!map) {
    map = new Map()
    const m = map
    model.traverse((o) => {
      if ((o as THREE.Bone).isBone) m.set(o.name.replace(/^mixamorig:?/, ''), o)
    })
    boneMaps.set(model, map)
  }
  return map.get(name)
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()

/**
 * World position of a hand's grip: halfway between the wrist (`Hand`) and the knuckles (`HandMiddle1`).
 * Returns false when the model has no such bones.
 */
export function gripPoint(model: THREE.Object3D, side: Side, out: THREE.Vector3) {
  const hand = findBone(model, `${side}Hand`)
  const knuckles = findBone(model, `${side}HandMiddle1`)
  if (!hand || !knuckles) return false
  hand.getWorldPosition(_a)
  knuckles.getWorldPosition(_b)
  out.copy(_a).add(_b).multiplyScalar(0.5)
  return true
}

/** World direction from the wrist to the knuckles of a hand (where the fingers point). */
export function fingerDirection(model: THREE.Object3D, side: Side, out: THREE.Vector3) {
  const hand = findBone(model, `${side}Hand`)
  const knuckles = findBone(model, `${side}HandMiddle1`)
  if (!hand || !knuckles) return false
  hand.getWorldPosition(_a)
  knuckles.getWorldPosition(out)
  out.sub(_a).normalize()
  return true
}

const _m = new THREE.Matrix4()
const _inv = new THREE.Matrix4()

/** Sets `obj`'s local transform (in its parent) so that in the world it has the axes x, y, z at `origin`. */
export function setWorldBasis(obj: THREE.Object3D, x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, origin: THREE.Vector3) {
  _m.makeBasis(x, y, z).setPosition(origin)
  if (obj.parent) {
    obj.parent.updateWorldMatrix(true, false)
    _m.premultiply(_inv.copy(obj.parent.matrixWorld).invert())
  }
  _m.decompose(obj.position, obj.quaternion, obj.scale)
}
