import * as THREE from 'three'

/**
 * Trạng thái môi trường thay đổi mỗi khung hình (giờ trong ngày, hướng mặt trời...).
 * Để ngoài React state để tránh re-render 60 lần/giây.
 */
export const world = {
  hour: 9,
  /** 0 = ban ngày, 1 = đêm hẳn */
  night: 0,
  /** 0..1 mức "giờ vàng" lúc bình minh/hoàng hôn */
  golden: 0,
  sunDir: new THREE.Vector3(0.5, 0.8, -0.3),
  /** 0..1 độ tròn của trăng (1 = rằm) */
  moonFull: 1,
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
  // 6h mọc, 18h lặn
  const a = ((hour - 6) / 12) * Math.PI
  const elev = Math.sin(a)
  world.sunDir.set(Math.cos(a) * 0.85, elev, -0.45).normalize()
  world.night = smooth(0.12, -0.18, elev)
  world.golden = (1 - smooth(0.0, 0.35, Math.abs(elev))) * (1 - world.night)
}
