// Rendering diagnostics switched on from the URL, so rendering problems can be narrowed down on a
// particular device without a new build. Documented in README.md ("Rendering diagnostics").
//
//   ?off=ao,bloom,grade,smaa,vignette   switch off post effects (any subset)
//   ?shadows=off|basic|pcf|vsm          shadow filtering (default pcf)
//   ?env=off                            no sky environment lighting (scene.environment)
//   ?normalmaps=off                     ignore normal maps (triplanar and model materials)
//   ?orm=off                            ignore ambient-occlusion/roughness maps
//   ?sanitize=off                       disable the NaN/negative colour guards
//   ?debug=nan                          paint invalid pixels: NaN/Inf magenta, negative yellow,
//                                       extremely bright cyan (disables the colour guards)
//   ?debug=guarded                      the same detector, but after the colour guards (should
//                                       show nothing; checks that the guards are in place)

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')
const list = (name: string) => new Set((params.get(name) ?? '').split(',').map((x) => x.trim()).filter(Boolean))

export type ShadowMode = 'off' | 'basic' | 'pcf' | 'vsm'

const shadowParam = params.get('shadows')

export const DIAG = {
  /** post effects to leave out */
  off: list('off'),
  shadows: (['off', 'basic', 'pcf', 'vsm'].includes(shadowParam ?? '') ? shadowParam : 'pcf') as ShadowMode,
  env: params.get('env') !== 'off',
  normalMaps: params.get('normalmaps') !== 'off',
  orm: params.get('orm') !== 'off',
  /** paint invalid pixels (with ?debug=nan the colour guards are off, with ?debug=guarded they stay on) */
  debugNaN: params.get('debug') === 'nan' || params.get('debug') === 'guarded',
  sanitize: params.get('sanitize') !== 'off' && params.get('debug') !== 'nan',
}
