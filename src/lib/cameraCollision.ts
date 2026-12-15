// Keeps the third-person camera in front of walls and out of columns: a sphere cast from the player's
// head towards where the camera wants to be, against the boxes in cameraColliders.ts.
import * as THREE from 'three'
import { CAMERA_BOXES, CAMERA_POSTS, type Box } from './cameraColliders'
import { HALL_INTERIOR as IN } from './hallLayout'

/** Radius of the sphere swept from the head to the camera (keeps the near plane off the walls). */
export const CAMERA_RADIUS = 0.22

/**
 * Distance along `dir` (unit) from `from` at which a sphere of radius `r` first touches a box, or
 * `max` when nothing is in the way. A box whose padded volume already holds the start point (the
 * player stands right against a wall) is tested without the padding, so it only stops a camera that
 * would go through it.
 */
export function sphereCast(from: THREE.Vector3, dir: THREE.Vector3, max: number, r = CAMERA_RADIUS, boxes: Box[] = CAMERA_BOXES) {
  let best = max
  const o = [from.x, from.y, from.z]
  const d = [dir.x, dir.y, dir.z]
  for (const b of boxes) {
    let pad = r
    if (inside(o, b, r)) {
      if (inside(o, b, 0)) continue
      pad = 0
    }
    let t0 = 0
    let t1 = best
    for (let k = 0; k < 3 && t0 <= t1; k++) {
      const lo = b.min[k] - pad
      const hi = b.max[k] + pad
      if (Math.abs(d[k]) < 1e-9) {
        if (o[k] < lo || o[k] > hi) t0 = Infinity
        continue
      }
      let ta = (lo - o[k]) / d[k]
      let tb = (hi - o[k]) / d[k]
      if (ta > tb) [ta, tb] = [tb, ta]
      t0 = Math.max(t0, ta)
      t1 = Math.min(t1, tb)
    }
    if (t0 <= t1 && t0 < best) best = t0
  }
  return best
}

function inside(o: number[], b: Box, pad: number) {
  return o[0] > b.min[0] - pad && o[0] < b.max[0] + pad && o[1] > b.min[1] - pad && o[1] < b.max[1] + pad && o[2] > b.min[2] - pad && o[2] < b.max[2] + pad
}

/** Moves `p` sideways out of any column or hanging lantern it is inside. */
export function pushOutOfPosts(p: THREE.Vector3, r = CAMERA_RADIUS) {
  for (const post of CAMERA_POSTS) {
    if (p.y < post.y0 - r || p.y > post.y1 + r) continue
    const dx = p.x - post.x
    const dz = p.z - post.z
    const d = Math.hypot(dx, dz)
    const min = post.r + r
    if (d >= min) continue
    const k = d > 1e-6 ? min / d : 0
    p.x = post.x + (d > 1e-6 ? dx * k : min)
    p.z = post.z + dz * k
  }
}

/**
 * Is the point inside the main hall? With hysteresis: once inside (`was`), the doorway's threshold
 * still counts, so walking slowly through the door does not flick the camera back and forth.
 */
export function inHall(p: THREE.Vector3, was: boolean) {
  const front = was ? IN.maxZ + 0.45 : IN.maxZ - 0.3
  const side = was ? 0.2 : -0.1
  return p.x > IN.minX - side && p.x < IN.maxX + side && p.z > IN.minZ - side && p.z < front && p.y > IN.floor - 0.4 && p.y < IN.ceiling
}
