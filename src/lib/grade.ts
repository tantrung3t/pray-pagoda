// Colour grading presets applied after tone mapping. The default is 'natural' (see store.ts).
export type Grade = 'current' | 'vivid' | 'natural' | 'cinematic'

export interface GradeSpec {
  label: string
  toneMapping: 'aces' | 'neutral'
  saturation: number // -1..1
  contrast: number // -1..1
  brightness: number // -1..1
  /** RGB multiplier for a colour cast (1 = none) */
  tint: [number, number, number]
  /** scales the daytime haze */
  haze: number
}

export const GRADES: Record<Grade, GradeSpec> = {
  current: { label: 'Hiện tại', toneMapping: 'aces', saturation: 0, contrast: 0, brightness: 0, tint: [1, 1, 1], haze: 1 },
  vivid: { label: 'Rực rỡ', toneMapping: 'aces', saturation: 0.16, contrast: 0.1, brightness: 0.01, tint: [1, 1, 1], haze: 0.7 },
  natural: { label: 'Tự nhiên đậm', toneMapping: 'neutral', saturation: 0.02, contrast: 0.08, brightness: -0.02, tint: [0.98, 1, 1.02], haze: 0.8 },
  cinematic: { label: 'Điện ảnh ấm', toneMapping: 'aces', saturation: 0.1, contrast: 0.16, brightness: -0.02, tint: [1.03, 1.0, 0.94], haze: 0.5 },
}

/** `?grade=` in the URL overrides the saved choice (used for previews). */
export function gradeOverride(): Grade | null {
  const q = new URLSearchParams(location.search).get('grade')
  return q && q in GRADES ? (q as Grade) : null
}
