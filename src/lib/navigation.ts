// Walkable ground, heights and static obstacles for the player character.
import * as THREE from 'three'
import { BANYAN, BELL_TOWER, BURNER, FALLS, HALL, POND, READER_POS, WISH_FRONT, WISH_TREE } from './layout'
import { DOCK, RIVER, riverZ } from './river'

export const PLAYER_RADIUS = 0.3
/** Highest step the player can climb in one go (stairs are ramps, ledges are not). */
const MAX_STEP = 0.35

type Circle = [x: number, z: number, r: number]
type Box = [minX: number, maxX: number, minZ: number, maxZ: number]

const VERANDA_Z = HALL.z + 5.2
const circles: Circle[] = [
  [BURNER.x, BURNER.z, 0.8],
  ...[-6.75, -4.05, -1.35, 1.35, 4.05, 6.75].map((x): Circle => [x, VERANDA_Z, 0.25]),
  [-1.6, 16.1, 0.28], [1.6, 16.1, 0.28], [-1.6, 17.9, 0.28], [1.6, 17.9, 0.28],
  [BANYAN.x, BANYAN.z, 1.45],
  [BANYAN.x + 1.4, BANYAN.z + 0.8, 0.35], [BANYAN.x - 1.1, BANYAN.z + 1.3, 0.35], [BANYAN.x + 0.3, BANYAN.z - 1.6, 0.35],
  [READER_POS[0], READER_POS[2], 0.45],
  [WISH_TREE.x, WISH_TREE.z, 0.5],
  [WISH_TREE.x + WISH_FRONT.x * 1.7, WISH_TREE.z + WISH_FRONT.z * 1.7, 0.15],
  [7.5, -18, 0.5], [-9, -18, 0.5],
  [-17.5, -21, 1], [17.5, -21, 1], [-17.5, 14, 1], [17.8, 13.5, 1],
  [18.2, 7, 0.7], [17.6, 8.3, 0.45], [7.6, -1.2, 0.5], [10, 8.2, 0.4], [-15.5, 6, 0.5], [-10.5, -4, 0.35],
  [FALLS.x, FALLS.z - 0.6, 1.5],
  // stone lanterns along the approach and the courtyard
  ...[21, 26, 31, 36, 13.5, 4, -4].flatMap((z): Circle[] => (z > 17 ? [-2.4, 2.4] : [-7.2, 7.2]).map((x): Circle => [x, z, 0.35])),
  [DOCK.x - 1.6, DOCK.z - 2.4, 0.2],
]

const boxes: Box[] = [
  // boundary walls; the gate's central passage (|x| < 1.35) is left open
  [-20.3, -19.7, -24.3, 17.6], [19.7, 20.3, -24.3, 17.6], [-20.3, 20.3, -24.3, -23.7],
  [-20.3, -1.35, 16.4, 17.6], [1.35, 20.3, 16.4, 17.6],
  // main hall walls (front wall has three doorways) and the altar
  [-7.5, 7.5, -17.55, -17.15], [-7.55, -7.15, -17.5, -8], [7.15, 7.55, -17.5, -8],
  [-7.5, -4.9, -8.15, -7.85], [-3.2, -1.2, -8.15, -7.85], [1.2, 3.2, -8.15, -7.85], [4.9, 7.5, -8.15, -7.85],
  [-1.8, 1.8, -16.7, -13.1],
]

/** Dynamic obstacles (NPCs), updated by their components. */
export const dynamicObstacles = new Map<string, { x: number; z: number; r: number }>()

const STEPS = { halfW: 2.5, z0: HALL.z + HALL.halfD, z1: HALL.z + HALL.halfD + 1.2 }

/** Ground height at (x, z), or NaN where the player cannot stand (water). */
export function heightAt(x: number, z: number): number {
  // wooden landing on the river
  if (Math.abs(x - DOCK.x) < 1.25 && z > DOCK.z - 3 && z < DOCK.z + 2) return 0.26
  if (Math.abs(z - riverZ(x)) < RIVER.width / 2 + 0.2) return NaN
  const px = (x - POND.x) / (POND.rx + 0.45)
  const pz = (z - POND.z) / (POND.rz + 0.45)
  if (px * px + pz * pz < 1) return NaN
  // main hall platform and its front stairs (as a ramp)
  if (Math.abs(x - HALL.x) < HALL.halfW && z > HALL.z - HALL.halfD && z <= STEPS.z0) return HALL.floorY
  if (Math.abs(x - HALL.x) < STEPS.halfW && z > STEPS.z0 && z < STEPS.z1) return HALL.floorY * (1 - (z - STEPS.z0) / (STEPS.z1 - STEPS.z0))
  // bell tower plinth (too high to climb)
  if (Math.abs(x - BELL_TOWER.x) < 2.3 && Math.abs(z - BELL_TOWER.z) < 2.3) return 0.6
  return 0
}

function blocked(x: number, z: number) {
  if (x < -45 || x > 45 || z < -23.6 || z > 75) return true
  const r = PLAYER_RADIUS
  for (const [cx, cz, cr] of circles) {
    const dx = x - cx
    const dz = z - cz
    if (dx * dx + dz * dz < (cr + r) * (cr + r)) return true
  }
  for (const [x0, x1, z0, z1] of boxes) if (x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r) return true
  for (const o of dynamicObstacles.values()) {
    const dx = x - o.x
    const dz = z - o.z
    if (dx * dx + dz * dz < (o.r + r) * (o.r + r)) return true
  }
  return false
}

function canStand(x: number, z: number, fromH: number) {
  const h = heightAt(x, z)
  return !Number.isNaN(h) && Math.abs(h - fromH) <= MAX_STEP && !blocked(x, z)
}

/** Move `pos` by (dx, dz), sliding along obstacles. Returns false if it could not move at all. */
export function tryMove(pos: THREE.Vector3, dx: number, dz: number) {
  const h0 = heightAt(pos.x, pos.z)
  const from = Number.isNaN(h0) ? 0 : h0
  let moved = true
  if (canStand(pos.x + dx, pos.z + dz, from)) {
    pos.x += dx
    pos.z += dz
  } else if (Math.abs(dx) > 1e-5 && canStand(pos.x + dx, pos.z, from)) pos.x += dx
  else if (Math.abs(dz) > 1e-5 && canStand(pos.x, pos.z + dz, from)) pos.z += dz
  else moved = false
  const h = heightAt(pos.x, pos.z)
  if (!Number.isNaN(h)) pos.y = h
  return moved
}

/** Is (x, z) a valid place to stand (used for click targets)? */
export function isWalkable(x: number, z: number) {
  return !Number.isNaN(heightAt(x, z)) && !blocked(x, z)
}
