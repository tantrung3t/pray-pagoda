// Live positions of the NPCs and a way to make them talk (used by activity prompts).
import * as THREE from 'three'
import { READER_POS } from './layout'

export type NpcId = 'abbot' | 'sweeper' | 'reader'

export const npcPositions: Record<NpcId, THREE.Vector3> = {
  abbot: new THREE.Vector3(0, 0, -3.6),
  sweeper: new THREE.Vector3(-7.2, 0, 5.6),
  reader: new THREE.Vector3(...READER_POS),
}

export const npcTalk: Partial<Record<NpcId, () => void>> = {}
