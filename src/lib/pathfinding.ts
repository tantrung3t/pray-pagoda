// Navigation mesh (Recast/Detour via recast-navigation) built from the same shapes as the physics,
// so click-to-walk follows a path around walls, trees and water instead of a straight line.
import * as THREE from 'three'
import { init, NavMeshQuery, type NavMesh } from 'recast-navigation'
import { generateSoloNavMesh } from 'recast-navigation/generators'
import { floorShapes, obstacleShapes, type Shape } from './colliders'
import { PLAY_AREA } from './navigation'

const CS = 0.2 // cell size (m)
const CH = 0.05 // cell height (m)

let query: NavMeshQuery | null = null
let navMesh: NavMesh | null = null

function shapeGeometry(s: Shape) {
  const g =
    s.kind === 'box'
      ? new THREE.BoxGeometry(s.hx * 2, s.hy * 2, s.hz * 2)
      : new THREE.CylinderGeometry(s.r, s.r, s.hh * 2, 10)
  if (s.kind === 'box' && s.rotY) g.rotateY(s.rotY)
  g.translate(s.x, s.y, s.z)
  return g
}

function buildInput() {
  const geoms: THREE.BufferGeometry[] = []
  // ground limited to the play area
  const ground = new THREE.PlaneGeometry(PLAY_AREA.maxX - PLAY_AREA.minX, PLAY_AREA.maxZ - PLAY_AREA.minZ)
  ground.rotateX(-Math.PI / 2)
  ground.translate((PLAY_AREA.minX + PLAY_AREA.maxX) / 2, 0, (PLAY_AREA.minZ + PLAY_AREA.maxZ) / 2)
  geoms.push(ground)
  for (const s of [...floorShapes(), ...obstacleShapes()]) geoms.push(shapeGeometry(s))
  const positions: number[] = []
  const indices: number[] = []
  for (const g of geoms) {
    const base = positions.length / 3
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) positions.push(p.getX(i), p.getY(i), p.getZ(i))
    const idx = g.index!
    for (let i = 0; i < idx.count; i++) indices.push(base + idx.getX(i))
    g.dispose()
  }
  return { positions, indices }
}

/** Builds the navigation mesh (a few hundred ms); safe to call more than once. */
export async function initPathfinding() {
  if (query) return
  await init()
  const { positions, indices } = buildInput()
  const result = generateSoloNavMesh(positions, indices, {
    cs: CS,
    ch: CH,
    walkableRadius: Math.ceil(0.32 / CS),
    walkableHeight: Math.ceil(1.7 / CH),
    // steps are 0.27 m; voxel rounding needs some headroom (the character controller climbs 0.32 m)
    walkableClimb: Math.floor(0.36 / CH),
    walkableSlopeAngle: 45,
    maxEdgeLen: 12 / CS,
    maxSimplificationError: 1.2,
    minRegionArea: 8,
    mergeRegionArea: 20,
    detailSampleDist: 6 * CS,
    detailSampleMaxError: CH,
  })
  if (!result.success) {
    console.warn('Navigation mesh could not be built; walking in straight lines', result.error)
    return
  }
  navMesh = result.navMesh
  query = new NavMeshQuery(navMesh)
  if (import.meta.env.DEV) {
    const w = window as unknown as Record<string, unknown>
    w.__navQuery = query
  }
}

/**
 * Path from `from` to `to` along the walkable area, as a list of corner points (excluding the start).
 * Returns null when the navigation mesh is not ready or no path exists.
 */
export function findPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] | null {
  if (!query) return null
  const ext = { x: 1.5, y: 2, z: 1.5 }
  const start = query.findClosestPoint(from, { halfExtents: ext })
  const end = query.findClosestPoint(to, { halfExtents: ext })
  if (!start.success || !end.success) return null
  const { success, path } = query.computePath(start.point, end.point, { halfExtents: ext })
  if (!success || path.length < 2) return null
  return path.slice(1).map((p) => new THREE.Vector3(p.x, p.y, p.z))
}
