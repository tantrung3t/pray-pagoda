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
