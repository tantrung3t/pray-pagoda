import * as THREE from 'three'

/** A turned (lathe) shape from a radius/height profile, bottom to top. */
export function lathe(profile: [r: number, y: number][], segments = 16) {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  )
}
