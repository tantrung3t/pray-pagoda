import * as THREE from 'three'

/**
 * Environment state that changes every frame (time of day, sun direction...).
 * Kept outside React state to avoid re-rendering 60 times per second.
 */
export const world = {
  hour: 9,
  /** 0 = day, 1 = full night */
  night: 0,
  /** 0..1 golden-hour amount at sunrise/sunset */
  golden: 0,
  sunDir: new THREE.Vector3(0.5, 0.8, -0.3),
  /** 0..1 moon fullness (1 = full moon) */
  moonFull: 1,
  /** 0 = lamps off, 1 = lamps fully lit; they come on at dusk, before `night` rises */
  lamps: 0,
  /** colour and intensity of the direct sunlight (0 at night), as given to the sun light */
  sunColor: new THREE.Color('#ffffff'),
  sunLight: 0,
}

export type TimeMode = 'auto' | 'dawn' | 'day' | 'dusk' | 'night'

export const TIME_PRESETS: Record<Exclude<TimeMode, 'auto'>, number> = {
  dawn: 6.2,
  day: 10.5,
  dusk: 17.6,
  night: 21.5,
}

export function targetHour(mode: TimeMode) {
  if (mode === 'auto') {
    const d = new Date()
    return d.getHours() + d.getMinutes() / 60
  }
  return TIME_PRESETS[mode]
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function updateWorld(hour: number) {
  world.hour = hour
  // sunrise at 6h, sunset at 18h
  const a = ((hour - 6) / 12) * Math.PI
  const elev = Math.sin(a)
  // the sun crosses the sky in front of the main hall, so its facade is lit from the side
  world.sunDir.set(Math.cos(a) * 0.85, elev, 0.55).normalize()
  world.night = smooth(0.12, -0.18, elev)
  world.golden = (1 - smooth(0.0, 0.35, Math.abs(elev))) * (1 - world.night)
  // lamps are lit while the sun is still a little above the horizon (about half strength at the dusk preset)
  world.lamps = smooth(0.24, -0.02, elev)
}
