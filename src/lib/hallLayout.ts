// Positions inside the main hall (chanh dien), in world coordinates, shared by the scene and the
// colliders. The hall's interior spans x -7.2..7.2 and z -17.2..-8.15 above a floor at y 0.8; the
// visitor bows and chants at (0, -12.3), facing the altar.
import { HALL } from './layout'

/** Height of the wooden ceiling above the hall floor (the top of the walls). */
export const HALL_CEILING = 4.2

/** The four interior columns (cot cai): the back pair frames the altar. */
export const HALL_COLUMNS: [x: number, z: number][] = [
  [-2.7, -10.3],
  [2.7, -10.3],
  [-2.7, -14.6],
  [2.7, -14.6],
]
export const HALL_COLUMN_R = 0.18

/** Side altars in the back corners: Quan Am (Avalokitesvara) on the left, Dia Tang (Ksitigarbha) on the right, as seen from the door. */
export const SIDE_ALTARS = [
  { name: 'Quan Âm', x: -5.3, z: -16.3 },
  { name: 'Địa Tạng', x: 5.3, z: -16.3 },
] as const
export const SIDE_ALTAR_SIZE = { w: 2.0, d: 1.2 }

/** Where the visitor stands to bow and to chant (world x, z): on the runner, just behind the bowing cushion. */
export const BOW_SPOT = { x: HALL.x, z: HALL.z - 0.3 }
/** Profile of a meditation cushion (bồ đoàn), [radius, height] from the bottom up (m), turned on a lathe. */
export const CUSHION_PROFILE: [r: number, y: number][] = [[0.001, 0], [0.24, 0], [0.27, 0.018], [0.275, 0.038], [0.26, 0.058], [0.2, 0.07], [0.001, 0.074]]
/**
 * The bowing cushion in front of BOW_SPOT, on which the visitor kneels and rests the forehead: centre (world
 * x, z), lift above the hall floor (it lies on the runner) and the scale of CUSHION_PROFILE (wider and flatter
 * than the other cushions).
 */
export const BOW_CUSHION_PLACE = { x: BOW_SPOT.x, z: BOW_SPOT.z - 0.25, y: 0.016, scaleXZ: 1.1, scaleY: 0.8 }

/** Ritual instruments beside the bowing spot: the wooden fish (mo) on the left, the bowl bell (chuong gia tri) on the right. */
export const MO_STAND = { x: -1.9, z: -12.7 }
export const BELL_STAND = { x: 1.9, z: -12.7 }
export const STAND_R = 0.3

/** Hanging lanterns. */
export const HALL_LANTERNS: [x: number, z: number][] = [
  [-4.05, -10.3],
  [4.05, -10.3],
  [-4.05, -14.0],
  [4.05, -14.0],
]

/** World to hall-floor local coordinates (MainHall's children are placed relative to its floor). */
export const local = (x: number, z: number): [number, number] => [x - HALL.x, z - HALL.z]

/** Thickness of the hall's walls. */
export const HALL_WALL_T = 0.3

/** Round windows in the end bays of the front wall: x along the wall, y above the hall floor. */
export const FRONT_WINDOWS = [-6.4, 6.4].map((x) => ({ x, y: 2.2, r: 0.48 }))
/** Round windows along each side wall: x from the middle of the wall (z = -0.75 in hall coordinates). */
export const SIDE_WINDOWS = [-2.6, 0, 2.6].map((x) => ({ x, y: 2.3, r: 0.42 }))
/** Middle of the side walls along z, in hall coordinates. */
export const SIDE_WALL_Z = -0.75

export interface HallWindow {
  /** centre of the opening, in the middle of the wall's thickness (world coordinates) */
  c: [x: number, y: number, z: number]
  /** outward normal of the wall (horizontal) */
  n: [x: number, z: number]
  r: number
}

/** Every round window of the hall in world coordinates (for the sunlight falling through them). */
export const HALL_WINDOWS: HallWindow[] = [
  ...[-1, 1].flatMap((s) =>
    SIDE_WINDOWS.map((w): HallWindow => ({ c: [HALL.x + s * 7.35, HALL.floorY + w.y, HALL.z + SIDE_WALL_Z - w.x], n: [s, 0], r: w.r })),
  ),
  ...FRONT_WINDOWS.map((w): HallWindow => ({ c: [HALL.x + w.x, HALL.floorY + w.y, HALL.z + 4], n: [0, 1], r: w.r })),
]

/** The hall's interior box in world coordinates: inner faces of the walls, the floor and the ceiling. */
export const HALL_INTERIOR = {
  minX: HALL.x - 7.2,
  maxX: HALL.x + 7.2,
  minZ: HALL.z - 5.2,
  maxZ: HALL.z + 3.85,
  floor: HALL.floorY,
  ceiling: HALL.floorY + HALL_CEILING,
}
