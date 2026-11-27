import type { ThreeEvent } from '@react-three/fiber'
import { isWalkable } from '../lib/navigation'
import { walkTo } from '../lib/player'

/** Click/tap on a walkable surface: walk the player there (ignored when the user was dragging the camera). */
export function onGroundClick(e: ThreeEvent<MouseEvent>) {
  if (e.delta > 6) return
  e.stopPropagation()
  const { x, z } = e.point
  if (isWalkable(x, z)) walkTo(x, z)
}
