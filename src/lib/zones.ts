// Activity zones: when the player stands inside one, its actions are offered on screen.
import * as THREE from 'three'
import { RITE_STAND } from './incenseRite'
import { BOW_SPOT } from './hallLayout'
import { MAIN_BUDDHA, yawTowards } from './prostration'
import { BELL_TOWER, BURNER, HALL, POND, WISH_FRONT, WISH_TREE } from './layout'
import { DOCK } from './river'
import { npcPositions, type NpcId } from './npcs'

export type ZoneId = 'incense' | 'altar' | 'bell' | 'wish' | 'dock' | 'pond' | NpcId
export type ActionId = 'incense' | 'chant' | 'bow' | 'ring' | 'wish' | 'lantern' | 'sit' | 'talk'

export interface Spot {
  x: number
  z: number
  yaw: number
}

export interface Zone {
  id: ZoneId
  title: string
  icon: string
  radius: number
  center: () => { x: number; z: number }
  /** where the player stands to perform the activity */
  spot?: Spot
  actions: { id: ActionId; label: string; icon: string }[]
}

const yawTo = (fromX: number, fromZ: number, toX: number, toZ: number) => Math.atan2(toX - fromX, toZ - fromZ)
const wishSpot = { x: WISH_TREE.x + WISH_FRONT.x * 2.4, z: WISH_TREE.z + WISH_FRONT.z * 2.4 }

export const ZONES: Zone[] = [
  {
    id: 'incense',
    title: 'Lư hương',
    icon: '🪔',
    radius: 2.6,
    center: () => BURNER,
    // close enough to reach over the bowl (the incense rite)
    spot: { x: BURNER.x, z: BURNER.z + RITE_STAND, yaw: Math.PI },
    actions: [{ id: 'incense', label: 'Thắp nhang', icon: '🪔' }],
  },
  {
    id: 'altar',
    title: 'Bàn thờ Phật',
    icon: '🛕',
    radius: 3.2,
    center: () => ({ x: HALL.x, z: HALL.z - 0.6 }),
    // on the bowing cushion, facing the main statue
    spot: { ...BOW_SPOT, yaw: yawTowards(BOW_SPOT.x, BOW_SPOT.z, MAIN_BUDDHA.x, MAIN_BUDDHA.z) },
    actions: [
      { id: 'chant', label: 'Tụng kinh', icon: '📿' },
      { id: 'bow', label: 'Lạy Phật', icon: '🙏' },
    ],
  },
  {
    id: 'bell',
    title: 'Lầu chuông',
    icon: '🔔',
    radius: 3.8,
    center: () => BELL_TOWER,
    spot: { x: BELL_TOWER.x + 2.9, z: BELL_TOWER.z, yaw: -Math.PI / 2 },
    actions: [{ id: 'ring', label: 'Thỉnh chuông', icon: '🔔' }],
  },
  {
    id: 'wish',
    title: 'Cây ước nguyện',
    icon: '🎋',
    radius: 3.4,
    center: () => WISH_TREE,
    spot: { ...wishSpot, yaw: yawTo(wishSpot.x, wishSpot.z, WISH_TREE.x, WISH_TREE.z) },
    actions: [{ id: 'wish', label: 'Treo lời nguyện', icon: '🎋' }],
  },
  {
    id: 'dock',
    title: 'Bến sông',
    icon: '🏮',
    radius: 3.2,
    center: () => ({ x: DOCK.x, z: DOCK.z }),
    spot: { x: DOCK.x, z: DOCK.z + 1.4, yaw: 0 },
    actions: [{ id: 'lantern', label: 'Thả hoa đăng', icon: '🏮' }],
  },
  {
    id: 'pond',
    title: 'Hồ sen',
    icon: '🪷',
    radius: 2.2,
    center: () => ({ x: POND.x - POND.rx - 0.9, z: POND.z + 1.6 }),
    spot: { x: POND.x - POND.rx - 0.8, z: POND.z + 1.6, yaw: Math.PI / 2 },
    actions: [{ id: 'sit', label: 'Ngồi ngắm sen', icon: '🪷' }],
  },
  { id: 'abbot', title: 'Sư trụ trì', icon: '🧘', radius: 2.2, center: () => npcPositions.abbot, actions: [{ id: 'talk', label: 'Trò chuyện', icon: '💬' }] },
  { id: 'sweeper', title: 'Chú tiểu quét lá', icon: '🧹', radius: 2.0, center: () => npcPositions.sweeper, actions: [{ id: 'talk', label: 'Trò chuyện', icon: '💬' }] },
  { id: 'reader', title: 'Chú tiểu đọc kinh', icon: '📖', radius: 2.0, center: () => npcPositions.reader, actions: [{ id: 'talk', label: 'Trò chuyện', icon: '💬' }] },
]

export const zoneById = (id: ZoneId) => ZONES.find((z) => z.id === id)!

/** Nearest zone containing the point, or null. */
export function zoneAt(p: THREE.Vector3): ZoneId | null {
  let best: ZoneId | null = null
  let bestD = Infinity
  for (const z of ZONES) {
    const c = z.center()
    const d = Math.hypot(p.x - c.x, p.z - c.z)
    if (d < z.radius && d < bestD) {
      best = z.id
      bestD = d
    }
  }
  return best
}
