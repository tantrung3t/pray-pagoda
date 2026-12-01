// Graphics quality presets.
export type Quality = 'high' | 'medium' | 'low'

// `lamps`: number of real (unshadowed) point lights shared by the lamps closest to the view, see LampLights.tsx
export const QUALITY: Record<Quality, { label: string; dpr: [number, number]; shadowMap: number; ao: 'full' | 'half' | 'off'; bloom: boolean; lamps: number }> = {
  high: { label: 'Cao', dpr: [1, 1.75], shadowMap: 4096, ao: 'full', bloom: true, lamps: 8 },
  medium: { label: 'Trung bình', dpr: [1, 1.5], shadowMap: 2048, ao: 'half', bloom: true, lamps: 6 },
  low: { label: 'Thấp', dpr: [1, 1], shadowMap: 1024, ao: 'off', bloom: false, lamps: 3 },
}

/** Phones and tablets start on medium. */
export function defaultQuality(): Quality {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'
}
