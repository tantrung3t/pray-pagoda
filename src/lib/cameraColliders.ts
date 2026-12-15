// Solid volumes the third-person camera must not end up behind or inside: walls at their full height,
// lintels over doorways, roofs and the hall's ceiling. Separate from the walking colliders (lib/colliders.ts),
// which are only footprints 3 m tall and leave out everything overhead. Axis-aligned boxes, so a sphere
// cast against them is a few slab tests per frame.
import { BELL_TOWER, GATE_Z, HALL } from './layout'
import { HALL_COLUMNS, HALL_COLUMN_R, HALL_INTERIOR as IN, HALL_LANTERNS } from './hallLayout'

export interface Box {
  min: [number, number, number]
  max: [number, number, number]
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({ min: [x0, y0, z0], max: [x1, y1, z1] })

const F = HALL.floorY
const TOP = IN.ceiling
const FRONT_Z0 = IN.maxZ
const FRONT_Z1 = IN.maxZ + 0.3
/** Front wall pieces between the three doorways (x ranges), and the doorways' tops. */
const FRONT_PIECES: [number, number][] = [
  [-7.5, -4.9],
  [-3.2, -1.2],
  [1.2, 3.2],
  [4.9, 7.5],
]
const DOOR_TOP = F + 3

export const CAMERA_BOXES: Box[] = [
  // main hall: back and side walls to the ceiling, the front wall's pieces and the lintels over the doors
  box(HALL.x - 7.5, HALL.x + 7.5, 0, TOP + 0.3, IN.minZ - 0.3, IN.minZ),
  box(IN.minX - 0.3, IN.minX, 0, TOP + 0.3, IN.minZ - 0.3, FRONT_Z1),
  box(IN.maxX, IN.maxX + 0.3, 0, TOP + 0.3, IN.minZ - 0.3, FRONT_Z1),
  ...FRONT_PIECES.map(([a, b]) => box(HALL.x + a, HALL.x + b, 0, TOP + 0.3, FRONT_Z0, FRONT_Z1)),
  box(HALL.x - 7.5, HALL.x + 7.5, DOOR_TOP, TOP + 0.3, FRONT_Z0, FRONT_Z1),
  // its ceiling (from inside) and lower roof with the eaves over the veranda (from outside)
  box(IN.minX - 0.3, IN.maxX + 0.3, TOP, TOP + 0.4, IN.minZ - 0.3, FRONT_Z1),
  box(HALL.x - 9.7, HALL.x + 9.7, F + 4.45, F + 9, HALL.z - 6.9, HALL.z + 6.9),
  // the platform the hall stands on
  box(HALL.x - HALL.halfW, HALL.x + HALL.halfW, 0, F, HALL.z - HALL.halfD, HALL.z + HALL.halfD),
  // gate (tam quan): side blocks, the beam and roof over the central passage, the side roofs and pillars
  box(-3.1, 3.1, 3.75, 6.2, GATE_Z - 2, GATE_Z + 2),
  ...[-1, 1].flatMap((s) => [
    box(s * 4 + s * 0.85 - 0.35, s * 4 + s * 0.85 + 0.35, 0, 2.8, GATE_Z - 0.6, GATE_Z + 0.6),
    box(s * 4 - 1.8, s * 4 + 1.8, 2.2, 4.2, GATE_Z - 1.3, GATE_Z + 1.3),
    box(s * 6.4 - 0.5, s * 6.4 + 0.5, 0, 5.4, GATE_Z + 0.3 - 0.5, GATE_Z + 0.3 + 0.5),
  ]),
  // boundary walls (1.6 m with their coping)
  box(-20.3, -7, 0, 1.9, GATE_Z - 0.3, GATE_Z + 0.3),
  box(7, 20.3, 0, 1.9, GATE_Z - 0.3, GATE_Z + 0.3),
  box(-20.3, 20.3, 0, 1.9, -24.3, -23.7),
  box(-20.3, -19.7, 0, 1.9, -24.3, 17.3),
  box(19.7, 20.3, 0, 1.9, -24.3, 17.3),
  // bell tower: its plinth and roof
  box(BELL_TOWER.x - 2.3, BELL_TOWER.x + 2.3, 0, 0.6, BELL_TOWER.z - 2.3, BELL_TOWER.z + 2.3),
  box(BELL_TOWER.x - 2.8, BELL_TOWER.x + 2.8, 4.25, 6.2, BELL_TOWER.z - 2.8, BELL_TOWER.z + 2.8),
]

/** Thin things the camera is pushed out of, but which do not pull it in front of them (x, z, radius, y range). */
export interface Post {
  x: number
  z: number
  r: number
  y0: number
  y1: number
}

export const CAMERA_POSTS: Post[] = [
  // the hall's interior and veranda columns
  ...HALL_COLUMNS.map(([x, z]): Post => ({ x, z, r: HALL_COLUMN_R + 0.05, y0: F, y1: TOP })),
  ...[-6.75, -4.05, -1.35, 1.35, 4.05, 6.75].map((x): Post => ({ x: HALL.x + x, z: HALL.z + 5.2, r: 0.25, y0: F, y1: F + 4.4 })),
  // the hanging lanterns inside the hall
  ...HALL_LANTERNS.map(([x, z]): Post => ({ x, z, r: 0.3, y0: F + 2.55, y1: TOP })),
  // gate and bell tower columns
  ...[-1.6, 1.6].flatMap((x) => [-0.9, 0.9].map((z): Post => ({ x, z: GATE_Z + z, r: 0.25, y0: 0, y1: 4 }))),
  ...[-1.6, 1.6].flatMap((x) => [-1.6, 1.6].map((z): Post => ({ x: BELL_TOWER.x + x, z: BELL_TOWER.z + z, r: 0.22, y0: 0, y1: 4.3 }))),
]
