// Graphics quality presets.
export type Quality = 'high' | 'medium' | 'low'

export interface QualityPreset {
  label: string
  /**
   * Device pixel ratio range. With `adaptiveDpr` the resolution moves within it as the frame rate
   * allows (PerformanceMonitor in SceneCanvas.tsx); otherwise the canvas renders at the upper bound
   * (or the screen's own ratio, if lower). Phone screens report 2.5-3.5: rendering that many pixels
   * through the post chain is the largest cost on a phone GPU.
   */
  dpr: [number, number]
  adaptiveDpr: boolean
  /** size of the sun/moon shadow map */
  shadowMap: number
  /** whether shrubs and ferns cast shadows (hundreds of thousands of triangles in the shadow pass) */
  undergrowthShadows: boolean
  ao: 'full' | 'half' | 'off'
  bloom: boolean
  /** number of real (unshadowed) point lights shared by the lamps closest to the view, see LampLights.tsx */
  lamps: number
  /** camera distances (m) at which trees switch to their lighter LOD1 and LOD2 models */
  treeLod: [number, number]
  /** clear-coat layer on the water (a second specular lobe and normal map) */
  waterClearcoat: boolean
  /** faint incense haze drifting under the main hall's ceiling (transparent overdraw) */
  hallHaze: boolean
  /**
   * sunlight through the main hall's round windows (WindowSunlight.tsx): lattice patches on the floor
   * and walls always; 'beams' adds the light shafts, 'full' also the dust glinting in them
   */
  windowSun: 'full' | 'beams' | 'patches'
}

export const QUALITY: Record<Quality, QualityPreset> = {
  high: { label: 'Cao', dpr: [1, 1.75], adaptiveDpr: false, shadowMap: 4096, undergrowthShadows: true, ao: 'full', bloom: true, lamps: 8, treeLod: [30, 60], waterClearcoat: true, hallHaze: true, windowSun: 'full' },
  medium: { label: 'Trung bình', dpr: [1, 1.5], adaptiveDpr: true, shadowMap: 2048, undergrowthShadows: false, ao: 'half', bloom: true, lamps: 4, treeLod: [24, 45], waterClearcoat: true, hallHaze: true, windowSun: 'beams' },
  low: { label: 'Thấp', dpr: [0.85, 1.25], adaptiveDpr: true, shadowMap: 1024, undergrowthShadows: false, ao: 'off', bloom: false, lamps: 3, treeLod: [18, 34], waterClearcoat: false, hallHaze: false, windowSun: 'patches' },
}

/** Phones and tablets start on medium. */
export function defaultQuality(): Quality {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'
}
