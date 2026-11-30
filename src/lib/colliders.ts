// One description of the solid world, used both for the Rapier colliders and the navigation mesh.
import { OBSTACLES, PLAY_AREA } from './navigation'
import { BELL_TOWER, HALL, POND } from './layout'
import { DOCK, RIVER, riverZ } from './river'

export type Shape =
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; rotY?: number }
  | { kind: 'cylinder'; x: number; y: number; z: number; r: number; hh: number }

const WALL_H = 1.5 // half height of invisible walls

function segmentWalls(points: [number, number][], closed: boolean): Shape[] {
  const out: Shape[] = []
  const n = closed ? points.length : points.length - 1
  for (let i = 0; i < n; i++) {
    const [x0, z0] = points[i]
    const [x1, z1] = points[(i + 1) % points.length]
    out.push({ kind: 'box', x: (x0 + x1) / 2, y: WALL_H, z: (z0 + z1) / 2, hx: Math.hypot(x1 - x0, z1 - z0) / 2 + 0.03, hy: WALL_H, hz: 0.1, rotY: -Math.atan2(z1 - z0, x1 - x0) })
  }
  return out
}

/** Floors you can stand on (the ground plus raised platforms and steps). */
export function floorShapes(): Shape[] {
  const stepZ0 = HALL.z + HALL.halfD
  return [
    { kind: 'box', x: HALL.x, y: HALL.floorY / 2, z: HALL.z, hx: HALL.halfW, hy: HALL.floorY / 2, hz: HALL.halfD },
    ...[0, 1, 2].map((i): Shape => {
      const top = 0.27 * (3 - i)
      return { kind: 'box', x: HALL.x, y: top / 2, z: stepZ0 + 0.2 + 0.4 * i, hx: 2.5, hy: top / 2, hz: 0.2 }
    }),
    { kind: 'box', x: DOCK.x, y: 0.13, z: DOCK.z - 0.5, hx: 1.3, hy: 0.13, hz: 2.5 },
  ]
}

/** Everything that blocks walking. */
export function obstacleShapes(): Shape[] {
  const shapes: Shape[] = []
  // bell tower plinth: too high to step onto
  shapes.push({ kind: 'box', x: BELL_TOWER.x, y: 0.3, z: BELL_TOWER.z, hx: 2.3, hy: 0.3, hz: 2.3 })
  // water around the landing
  for (const s of [-1, 1]) shapes.push({ kind: 'box', x: DOCK.x + s * 1.4, y: WALL_H, z: DOCK.z - 0.2, hx: 0.1, hy: WALL_H, hz: 2.2 })
  shapes.push({ kind: 'box', x: DOCK.x, y: WALL_H, z: DOCK.z + 2.05, hx: 1.5, hy: WALL_H, hz: 0.1 })
  for (const [x, z, r] of OBSTACLES.circles) shapes.push({ kind: 'cylinder', x, y: 1.25, z, r, hh: 1.25 })
  for (const [x0, x1, z0, z1] of OBSTACLES.boxes) shapes.push({ kind: 'box', x: (x0 + x1) / 2, y: 1.5, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: 1.5, hz: (z1 - z0) / 2 })
  // the lotus pond's edge
  const pond: [number, number][] = []
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    pond.push([POND.x + Math.cos(a) * (POND.rx + 0.45), POND.z + Math.sin(a) * (POND.rz + 0.45)])
  }
  shapes.push(...segmentWalls(pond, true))
  // the river's near bank, with a gap where the landing reaches into the water
  const edge = (x: number) => riverZ(x) - RIVER.width / 2 - 0.2
  let run: [number, number][] = []
  for (let x = PLAY_AREA.minX; x <= PLAY_AREA.maxX; x += 2) {
    if (x > DOCK.x - 1.3 && x < DOCK.x + 1.3) {
      if (run.length > 1) shapes.push(...segmentWalls(run, false))
      run = []
      continue
    }
    run.push([x, edge(x)])
  }
  if (run.length > 1) shapes.push(...segmentWalls(run, false))
  // edges of the play area
  shapes.push({ kind: 'box', x: PLAY_AREA.minX, y: WALL_H, z: 25, hx: 0.2, hy: WALL_H, hz: 55 })
  shapes.push({ kind: 'box', x: PLAY_AREA.maxX, y: WALL_H, z: 25, hx: 0.2, hy: WALL_H, hz: 55 })
  return shapes
}
