// Graphics quality presets.
export type Quality = 'high' | 'medium' | 'low'

export const QUALITY: Record<Quality, { label: string; dpr: [number, number]; shadowMap: number; ao: 'full' | 'half' | 'off'; bloom: boolean }> = {
  high: { label: 'Cao', dpr: [1, 1.75], shadowMap: 4096, ao: 'full', bloom: true },
  medium: { label: 'Trung bình', dpr: [1, 1.5], shadowMap: 2048, ao: 'half', bloom: true },
  low: { label: 'Thấp', dpr: [1, 1], shadowMap: 1024, ao: 'off', bloom: false },
}

/** Phones and tablets start on medium. */
export function defaultQuality(): Quality {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'
}
