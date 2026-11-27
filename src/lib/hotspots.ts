// Places the player can quick-travel to: where they appear and which way they face.
import { BANYAN, WISH_FRONT, WISH_TREE } from './layout'
import { DOCK } from './river'
import { zoneById } from './zones'

export interface Place {
  key: string
  label: string
  icon: string
  x: number
  z: number
  yaw: number
}

const spot = (id: Parameters<typeof zoneById>[0]) => zoneById(id).spot!

export const PLACES: Place[] = [
  { key: 'gate', label: 'Cổng chùa', icon: '⛩️', x: 0, z: 21, yaw: Math.PI },
  { key: 'courtyard', label: 'Sân chùa', icon: '🌳', x: 0, z: 6, yaw: Math.PI },
  { key: 'incense', label: 'Lư hương', icon: '🪔', ...spot('incense') },
  { key: 'hall', label: 'Chính điện', icon: '🛕', ...spot('altar') },
  { key: 'banyan', label: 'Gốc đa', icon: '🍂', x: -6.2, z: 9.8, yaw: Math.atan2(BANYAN.x + 6.2, BANYAN.z - 9.8) },
  { key: 'wish', label: 'Cây ước nguyện', icon: '🎋', x: WISH_TREE.x + WISH_FRONT.x * 2.4, z: WISH_TREE.z + WISH_FRONT.z * 2.4, yaw: spot('wish').yaw },
  { key: 'pond', label: 'Hồ sen', icon: '🪷', ...spot('pond') },
  { key: 'bell', label: 'Lầu chuông', icon: '🔔', ...spot('bell') },
  { key: 'river', label: 'Bến sông', icon: '🏮', x: DOCK.x, z: DOCK.z + 1.4, yaw: 0 },
]
