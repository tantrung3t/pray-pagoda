// Robe colours of visitors seen online: one shared material per colour, selected by a player's `look`.
import * as THREE from 'three'
import { LOOKS, lookIndex } from '../net/protocol'

/** Muted colours of lay Buddhists' robes (ao trang); index 0 is the default grey-blue of the local visitor. */
const COLORS = ['#5f7a9c', '#8a6f5a', '#b49a6a', '#7d8b6a', '#9a5b4f', '#d6d0c2', '#6f6a86', '#4f7f7a', '#a37a3c', '#5a5a5e']

const MATERIALS = Array.from({ length: LOOKS }, (_, i) => new THREE.MeshStandardMaterial({ color: COLORS[i % COLORS.length], roughness: 0.9 }))

export function robeMaterial(look: number) {
  return MATERIALS[lookIndex(look)]
}

export function robeColor(look: number) {
  return COLORS[lookIndex(look) % COLORS.length]
}
