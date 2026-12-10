// Materials of the main hall's interior. They are shared module-level objects, so StaticMerge merges
// every static mesh that uses one of them into a single draw call.
import * as THREE from 'three'
import { atlasColor, atlasOrm } from './hallAtlas'

/**
 * Gilding (thep vang) and bronze inside the hall. They differ from the shared outdoor M.gold and
 * M.bronze only in reflecting the small studio environment (set by HallEnv) instead of the sky,
 * which made indoor gold look grey-blue.
 */
export const hallGold = new THREE.MeshStandardMaterial({ color: '#cf9e42', metalness: 1, roughness: 0.32 })
export const hallBronze = new THREE.MeshStandardMaterial({ color: '#8a6232', metalness: 1, roughness: 0.4 })

/** Everything painted from the shared atlas: boards, wall paintings, carpet, drapes, fruit, cushions... */
export const hallArt = new THREE.MeshStandardMaterial({
  map: atlasColor,
  roughnessMap: atlasOrm,
  metalnessMap: atlasOrm,
  roughness: 1,
  metalness: 1,
})

/** Red paper of the hanging lanterns; its glow follows the lamps (HallLanterns). */
export const lanternPaper = new THREE.MeshStandardMaterial({ color: '#c42a1c', emissive: '#ff3412', emissiveIntensity: 0.2, roughness: 0.6 })

/** Candle and oil-lamp flames: unlit and brighter than white, so the bloom gives them a halo. */
export const flameMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8), toneMapped: false })
