// Geometry of the river that flows past the front of the pagoda (west → east, +x).

export const RIVER = {
  width: 10,
  xMin: -160,
  xMax: 160,
  waterY: -0.35,
  bedY: -1.5,
}

/** Centre line of the river (z) at a given x: a gentle meander. */
export const riverZ = (x: number) => 56 + 3 * Math.sin(x * 0.045) + 1.5 * Math.sin(x * 0.11 + 1)

/** Near (pagoda-side) bank at x. */
export const nearBankZ = (x: number) => riverZ(x) - RIVER.width / 2

/** Speed of the current (m/s, downstream = +x): carries the flower lanterns and scrolls the water ripples. */
export const RIVER_FLOW = 0.3

export const DOCK = { x: 0, z: nearBankZ(0) }

/** Position of a flower lantern `t` seconds after release (drifts downstream, +x). */
export function lanternPosition(t: number, seed: number, out: { x: number; z: number }) {
  // gentle push-off from the dock, then the current carries it
  const ease = Math.min(1, t / 6)
  const x = DOCK.x + 0.6 + RIVER_FLOW * t * ease + Math.sin(seed * 9) * 0.4
  const offset = 1.6 + 2.6 * Math.min(1, t / 30) + Math.sin(t * 0.21 + seed * 5) * 0.35
  out.x = x
  out.z = nearBankZ(x) + offset
  return out
}
