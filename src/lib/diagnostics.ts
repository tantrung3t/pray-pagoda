// Rendering diagnostics switched on from the URL, so rendering problems can be narrowed down on a
// particular device without a new build. Documented in README.md ("Rendering diagnostics").
//
//   ?off=ao,bloom,grade,smaa,vignette   switch off post effects (any subset)
//   ?shadows=off|basic|pcf|pcfsafe|vsm  shadow filtering (default pcf); pcfsafe filters like pcf but
//                                       without hardware depth comparison (sampler2DShadow)
//   ?env=off                            no sky environment lighting (scene.environment)
//   ?normalmaps=off                     ignore normal maps (triplanar and model materials)
//   ?orm=off                            ignore ambient-occlusion/roughness maps
//   ?sanitize=off                       disable the NaN/negative colour guards (and the limits below)
//   ?limits=off                         disable the lighting limits (environment radiance, specular
//                                       highlights, minimum roughness, sky brightness in the env map)
//   ?debug=nan                          paint invalid pixels: NaN/Inf magenta, negative yellow,
//                                       extremely bright cyan (disables the colour guards)
//   ?debug=guarded                      the same detector, but after the colour guards (should
//                                       show nothing; checks that the guards are in place)
//   ?ao=off|half|full                   ambient occlusion mode, overriding the quality preset
//   ?debug=shadow                       lit surfaces show the raw sun/moon shadow value as grey
//                                       (white = lit, black = shadowed, magenta = NaN/Inf)
//   ?debug=nanraw                       magenta where a material's lighting is NaN/Inf before any
//                                       guard (cyan where the shadow lookup itself is NaN/Inf)
//   ?debug=nantest                      inject NaN into every lit surface in shadow (tests that
//                                       the guards turn it black, not white)
//   ?debug=hot[&hot=4]                  paint pixels whose radiance before tone mapping is above the
//                                       threshold: orange above it, red above 8x it; the rest grey
//   ?aa=smaa|fxaa|off                   anti-aliasing (default smaa, guarded); smaa-raw is the
//                                       unguarded original, for comparison
//   ?debug=post                         paint the post stage after which a pixel first became invalid
//                                       (NaN/Inf, negative, or above 1 after tone mapping)
//   ?debug=preencode                    paint the value that reaches the final sRGB encoding of the
//                                       post chain: NaN/Inf magenta, negative yellow (should show nothing)
//   ?postguard=off                      the former post chain: stock (unclamped) brightness/contrast,
//                                       saturation and tint, no final guard (for comparison)
//   ?smaazero                           force SMAA's blending weights to zero (tests the blend guard;
//                                       combine with ?debug=post and ?aa=smaa-raw for the unguarded one)
//   ?debug=env                          lit surfaces show only the environment (sky) reflection
//   ?debug=direct                       lit surfaces show only the direct light (sun/moon, lamps)
//   ?quality=high|medium|low            pin the graphics quality preset for this visit: the stored
//                                       choice is ignored, and neither the adaptive resolution nor
//                                       the automatic step-down is active
//   ?stats                              expose window.__three = { gl, scene, camera } for automated
//                                       measurements (renderer.info, scene traversal)
//
// With any of hot/env/direct, window.__hdrStats() and window.__envStats() measure the HDR image and
// the environment map (see src/scene/HdrProbe.tsx).

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')
const list = (name: string) => new Set((params.get(name) ?? '').split(',').map((x) => x.trim()).filter(Boolean))

export type ShadowMode = 'off' | 'basic' | 'pcf' | 'pcfsafe' | 'vsm'
export type AAMode = 'smaa' | 'smaa-raw' | 'fxaa' | 'off'

const shadowParam = params.get('shadows')
const aoParam = params.get('ao')
const debug = params.get('debug')
const hotParam = Number(params.get('hot'))
const aaParam = params.get('aa')
const qualityParam = params.get('quality')

export const DIAG = {
  /** post effects to leave out */
  off: list('off'),
  shadows: (['off', 'basic', 'pcf', 'pcfsafe', 'vsm'].includes(shadowParam ?? '') ? shadowParam : 'pcf') as ShadowMode,
  env: params.get('env') !== 'off',
  /** ambient occlusion override (null: as the quality preset says) */
  ao: (aoParam === 'off' || aoParam === 'half' || aoParam === 'full' ? aoParam : null) as 'off' | 'half' | 'full' | null,
  normalMaps: params.get('normalmaps') !== 'off',
  orm: params.get('orm') !== 'off',
  /** paint invalid pixels (with ?debug=nan the colour guards are off, with ?debug=guarded they stay on) */
  debugNaN: debug === 'nan' || debug === 'guarded',
  sanitize: params.get('sanitize') !== 'off' && debug !== 'nan',
  /** bounds on the lighting terms and on the environment sky */
  lightLimits: params.get('limits') !== 'off' && params.get('sanitize') !== 'off' && debug !== 'nan',
  /** paint over-bright pixels before tone mapping */
  hot: debug === 'hot',
  /** luminance above which ?debug=hot paints a pixel */
  hotThreshold: Number.isFinite(hotParam) && hotParam > 0 ? hotParam : 4,
  /** show a single lighting term on every lit surface */
  lightTerm: (debug === 'env' || debug === 'direct' ? debug : null) as 'env' | 'direct' | null,
  /** material-level views: raw shadow value, raw NaN detector, injected NaN */
  materialDebug: (debug === 'shadow' || debug === 'nanraw' || debug === 'nantest' ? debug : null) as 'shadow' | 'nanraw' | 'nantest' | null,
  /** HDR measurements (window.__hdrStats / __envStats) are available */
  probe: debug === 'hot' || debug === 'env' || debug === 'direct',
  /** anti-aliasing (?off=smaa also switches it off) */
  aa: (['smaa', 'smaa-raw', 'fxaa', 'off'].includes(aaParam ?? '') ? aaParam : 'smaa') as AAMode,
  /** paint the post stage where a pixel first became invalid */
  post: debug === 'post',
  /** force SMAA's blending weights to zero */
  smaaZero: params.has('smaazero'),
  /** flag NaN/negative values right before the post chain's sRGB encoding */
  preEncode: debug === 'preencode',
  /** clamped grade effect and final guard in the post chain */
  postGuard: params.get('postguard') !== 'off',
  /** quality preset pinned from the URL (null: the stored choice, stepped down automatically) */
  quality: (qualityParam === 'high' || qualityParam === 'medium' || qualityParam === 'low' ? qualityParam : null) as 'high' | 'medium' | 'low' | null,
  /** expose the renderer and scene on window.__three */
  stats: params.has('stats'),
}
