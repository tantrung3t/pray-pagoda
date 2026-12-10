// Static obstacles of the pagoda grounds and the walkable area; colliders are built from these in scene/PhysicsWorld.tsx.
import { BACK_TREES, BANYAN, BURNER, FALLS, HALL, POND, READER_POS, STONE_LANTERNS, WISH_FRONT, WISH_TREE } from './layout'
import { DOCK, RIVER, riverZ } from './river'
import { BELL_STAND, HALL_COLUMN_R, HALL_COLUMNS, MO_STAND, SIDE_ALTARS, SIDE_ALTAR_SIZE, STAND_R } from './hallLayout'

type Circle = [x: number, z: number, r: number]
type Box = [minX: number, maxX: number, minZ: number, maxZ: number]

const VERANDA_Z = HALL.z + 5.2
const circles: Circle[] = [
  // the burner's pedestal is 1.5 m square; a visitor stands 1.05 m from its centre to plant incense
  [BURNER.x, BURNER.z, 0.7],
  ...[-6.75, -4.05, -1.35, 1.35, 4.05, 6.75].map((x): Circle => [x, VERANDA_Z, 0.25]),
  [-1.6, 16.1, 0.28], [1.6, 16.1, 0.28], [-1.6, 17.9, 0.28], [1.6, 17.9, 0.28],
  [BANYAN.x, BANYAN.z, 1.45],
  [BANYAN.x + 1.4, BANYAN.z + 0.8, 0.35], [BANYAN.x - 1.1, BANYAN.z + 1.3, 0.35], [BANYAN.x + 0.3, BANYAN.z - 1.6, 0.35],
  [READER_POS[0], READER_POS[2], 0.45],
  [WISH_TREE.x, WISH_TREE.z, 0.5],
  [WISH_TREE.x + WISH_FRONT.x * 1.7, WISH_TREE.z + WISH_FRONT.z * 1.7, 0.15],
  ...BACK_TREES.map(([x, z]): Circle => [x, z, 0.5]),
  // inside the main hall: the four columns, and the stands of the wooden fish and the bell beside the bowing spot
  ...HALL_COLUMNS.map(([x, z]): Circle => [x, z, HALL_COLUMN_R + 0.1]),
  [MO_STAND.x, MO_STAND.z, STAND_R], [BELL_STAND.x, BELL_STAND.z, STAND_R],
  [-17.5, -21, 1], [17.5, -21, 1], [-17.5, 14, 1], [17.8, 13.5, 1],
  [18.2, 7, 0.7], [17.6, 8.3, 0.45], [7.6, -1.2, 0.5], [10, 8.2, 0.4], [-15.5, 6, 0.5], [-10.5, -4, 0.35],
  [FALLS.x, FALLS.z - 0.6, 1.5],
  // stone lanterns along the approach and the courtyard
  ...STONE_LANTERNS.map(([x, z]): Circle => [x, z, 0.35]),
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
  // the side altars in the hall's back corners
  ...SIDE_ALTARS.map((a): Box => [a.x - SIDE_ALTAR_SIZE.w / 2 - 0.05, a.x + SIDE_ALTAR_SIZE.w / 2 + 0.05, a.z - SIDE_ALTAR_SIZE.d / 2 - 0.05, a.z + SIDE_ALTAR_SIZE.d / 2 + 0.05]),
]

/** Walking NPCs, updated by their components; the player's movement keeps out of them (they have no colliders). */
export const dynamicObstacles = new Map<string, { x: number; z: number; r: number }>()

/** Static obstacles: upright cylinders and wall boxes (used to build the physics colliders). */
export const OBSTACLES = { circles, boxes }

export const PLAY_AREA = { minX: -45, maxX: 45, minZ: -23.6, maxZ: 75 }

/** Is (x, z) worth walking to? (not water, inside the play area). Collisions are left to physics. */
export function isWalkable(x: number, z: number) {
  if (x < PLAY_AREA.minX || x > PLAY_AREA.maxX || z < PLAY_AREA.minZ || z > PLAY_AREA.maxZ) return false
  if (Math.abs(x - DOCK.x) < 1.25 && z > DOCK.z - 3 && z < DOCK.z + 2) return true
  if (Math.abs(z - riverZ(x)) < RIVER.width / 2 + 0.2) return false
  const px = (x - POND.x) / (POND.rx + 0.45)
  const pz = (z - POND.z) / (POND.rz + 0.45)
  return px * px + pz * pz >= 1
}
