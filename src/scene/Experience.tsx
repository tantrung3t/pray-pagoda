import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { GRADES, gradeOverride } from '../lib/grade'
import { TintEffect } from './TintEffect'
import { GradeEffect } from './GradeEffect'
import { ToneMappingMode } from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import { guardN8AOPass } from './n8aoSafety'

// N8AO encodes its output to sRGB by default ("gammaCorrection"), which is only right when it is the
// last pass. Here tone mapping and grading come after it, so it must output linear colour, otherwise
// the image is gamma-corrected twice and looks washed out. Enforce it inside the pass itself, because
// the React wrapper offers no prop for it.
const renderAO = N8AOPostPass.prototype.render
N8AOPostPass.prototype.render = function (this: { configuration: { gammaCorrection: boolean } }, ...args: Parameters<typeof renderAO>) {
  if (this.configuration.gammaCorrection) this.configuration.gammaCorrection = false
  // NaN-proof its shaders (see n8aoSafety.ts); N8AO may recreate materials, so check every frame
  guardN8AOPass(this)
  return renderAO.apply(this, args)
}
import { useStore } from '../store'
import { QUALITY } from '../lib/quality'
import { MainHall, Gate, BoundaryWall, StoneLantern } from './Architecture'
import { Altar } from './Altar'
import { HallInterior } from './hall/HallInterior'
import { WindowSunlight } from './hall/WindowSunlight'
import { IncenseBurner } from './IncenseBurner'
import { LotusPond } from './LotusPond'
import { BellTower } from './BellTower'
import { Tree, Bamboo, Mountains, Fireflies, Rocks, Banyan } from './Nature'
import { River, WaterSound } from './River'
import { WishTree } from './WishTree'
import { Npcs } from './npc/Npcs'
import { StaticMerge } from './StaticMerge'
import { TreeGrove, Undergrowth, type ModelName } from './Vegetation'
import { BACK_TREES, POND, STONE_LANTERNS } from '../lib/layout'
import { LampLights } from './LampLights'
import { Ground } from './Ground'
import { DayNightEnvironment } from './Environment'
import { CameraRig } from './CameraRig'
import { Player } from './Player'
import { RemotePlayers } from './RemotePlayers'
import { Physics } from '@react-three/rapier'
import { PhysicsWorld } from './PhysicsWorld'
import { SanitizePass } from './SanitizePass'
import { AntiAliasing, FinalGuard, PostProbe } from './postSafety'
import { HdrProbe } from './HdrProbe'
import { DIAG } from '../lib/diagnostics'

// trees outside the walls: no shadows, drawn instanced (see TreeGrove)
const OUTER_TREES: [number, number, number, number][] = [
  // x, z, scale, seed
  [-26, -18, 1.4, 1], [-28, -4, 1.2, 2], [-25, 9, 1.5, 3], [-30, 20, 1.3, 4],
  [26, -20, 1.5, 5], [29, -6, 1.2, 6], [25, 10, 1.4, 7], [30, 22, 1.2, 8],
  [-12, -30, 1.6, 9], [0, -32, 1.3, 10], [13, -30, 1.5, 11],
  [-8, 26, 1.1, 12], [9, 27, 1.2, 13], [-14, 34, 1.4, 14], [15, 36, 1.3, 15],
  [-36, -30, 1.8, 16], [38, -28, 1.7, 17], [-40, 8, 1.6, 18], [40, 12, 1.8, 19],
  // along the river banks
  [-12, 46, 1.3, 20], [14, 46.5, 1.2, 24], [-22, 68, 1.6, 25], [10, 68, 1.5, 26], [33, 66, 1.7, 27], [-40, 64, 1.5, 28],
]
// a Tree of `scale` 1 is about 9 m tall
const GROVE = OUTER_TREES.map(([x, z, s, seed]) => ({ position: [x, 0, z] as [number, number, number], size: 9 * s, seed }))

/** Shrubs and ferns: along the walls, beside the main hall, around the pond and under the banyan. */
const UNDERGROWTH: { name: ModelName; x: number; z: number; s: number }[] = (() => {
  const out: { name: ModelName; x: number; z: number; s: number }[] = []
  for (let x = -15; x <= 15; x += 3.2) out.push({ name: 'shrub_03', x, z: -22.6, s: 1.5 })
  for (const sx of [-19, 19]) for (let z = -18; z <= 12; z += 3.6) if (!(sx < 0 && z > -2 && z < 6)) out.push({ name: z % 2 ? 'shrub_03' : 'shrub_04', x: sx, z, s: z % 2 ? 1.4 : 2.2 })
  for (const sx of [-10.2, 10.2]) for (let z = -16.5; z <= -7.5; z += 2.2) out.push({ name: 'shrub_04', x: sx, z, s: 2.4 })
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * (1.05 + (i / 9) * 0.9)
    out.push({ name: i % 3 ? 'fern_02' : 'shrub_04', x: POND.x + Math.cos(a) * (POND.rx + 1.1), z: POND.z + Math.sin(a) * (POND.rz + 1.1), s: i % 3 ? 1.1 : 2 })
  }
  for (const [x, z] of [[-13, 14], [-14.5, 10], [-12.5, 8], [-8.2, 14.2], [-7.6, 12.4]]) out.push({ name: 'fern_02', x, z, s: 1.2 })
  for (const sx of [-1, 1]) for (const x of [3, 5, 7]) out.push({ name: 'shrub_03', x: sx * x, z: 15.6, s: 1.2 })
  return out
})()

/**
 * Post effects switched off from the URL, for diagnosing rendering problems on a particular device:
 * ?off=ao,bloom,grade,smaa,vignette (any subset). See lib/diagnostics.ts for the other switches.
 */
const OFF = DIAG.off

export function Experience() {
  const quality = useStore((s) => s.quality)
  const q = QUALITY[quality]
  // ?ao=off|half|full overrides the quality preset (diagnostics)
  const ao = DIAG.ao ?? q.ao
  const storedGrade = useStore((s) => s.grade)
  const g = GRADES[gradeOverride() ?? storedGrade]
  return (
    <>
      <DayNightEnvironment />
      {/* warm point lights shared by the lamps nearest the view, and painted light pools under every lamp */}
      <LampLights />
      {DIAG.probe && <HdrProbe />}
      <CameraRig />
      <Physics gravity={[0, -9.81, 0]} timeStep="vary">
        <PhysicsWorld />
        <Player />
      </Physics>
      {/* other visitors online (visual only, no physics) */}
      <RemotePlayers />

      <Ground />
      <Mountains />

      <StaticMerge>
        <BoundaryWall />
        <MainHall position={[0, 0, -12]}>
          <Altar />
          <HallInterior />
        </MainHall>
        <Gate position={[0, 0, 17]} />
        {/* stone lanterns along the approach and the courtyard */}
        {STONE_LANTERNS.map(([x, z]) => (
          <StoneLantern key={`${x},${z}`} position={[x, 0, z]} />
        ))}
      </StaticMerge>
      {/* sunlight through the main hall's round windows: lattice patches, shafts and dust */}
      <WindowSunlight />
      <IncenseBurner position={[0, 0, -1.5]} />
      <StaticMerge>
        <BellTower position={[-13, 0, 2]} />
      </StaticMerge>
      <LotusPond />

      <StaticMerge>
        <Banyan />
      </StaticMerge>
      <StaticMerge>
        <WishTree />
      </StaticMerge>
      <Npcs />
      <River />
      <WaterSound />
      {/* trees in the back corners of the courtyard, far enough from the main hall that no leaves reach through its walls */}
      <Tree position={[BACK_TREES[0][0], 0, BACK_TREES[0][1]]} scale={1.0} seed={22} dark />
      <Tree position={[BACK_TREES[1][0], 0, BACK_TREES[1][1]]} scale={1.0} seed={23} />
      <TreeGrove trees={GROVE} />
      <Bamboo position={[-17.5, 0, -21]} count={11} seed={1} />
      <Bamboo position={[17.5, 0, -21]} count={10} seed={2} />
      <Bamboo position={[-17.5, 0, 14]} count={8} seed={3} />
      <Bamboo position={[17.8, 0, 13.5]} count={8} seed={4} />
      <Undergrowth items={UNDERGROWTH} />
      <Rocks items={[[18.2, 7, 0.7], [17.6, 8.3, 0.45], [7.6, -1.2, 0.5], [10, 8.2, 0.4], [-15.5, 6, 0.5], [-10.5, -4, 0.35]]} />

      <Fireflies center={[13, 0, 3]} radius={7} count={50} />
      <Fireflies center={[-4, 0, 6]} radius={10} count={30} />
      <Fireflies center={[0, 0, 52]} radius={14} count={45} />

      {/* ambient occlusion, bloom on bright lights, filmic tone mapping, grading, guarded SMAA and a final guard */}
      <EffectComposer multisampling={0} key={`${quality}-${g.label}`}>
        {ao !== 'off' && !OFF.has('ao') ? (
          // half resolution (medium quality, phones): 16 AO samples with a lighter denoise (4 samples
          // per pass instead of 8), a quarter of the pixels of the full-resolution pass
          <N8AO
            halfRes={ao === 'half'}
            aoRadius={0.9}
            distanceFalloff={1}
            intensity={1.4}
            quality={ao === 'full' ? 'high' : 'low'}
          />
        ) : (
          <></>
        )}
        {/* no NaN, Inf or negative value may reach the bloom blur or the tone mapping */}
        {DIAG.sanitize || DIAG.hot ? <SanitizePass /> : <></>}
        {q.bloom && !OFF.has('bloom') ? <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1.6} luminanceSmoothing={0.4} /> : <></>}
        {/* ?debug=post: a probe after each stage (SMAA/FXAA always run first in their pass, see postSafety.tsx) */}
        {DIAG.post ? <PostProbe stage={0} /> : <></>}
        <ToneMapping mode={g.toneMapping === 'neutral' ? ToneMappingMode.NEUTRAL : ToneMappingMode.ACES_FILMIC} />
        {DIAG.post ? <PostProbe stage={1} /> : <></>}
        {OFF.has('grade') ? (
          <></>
        ) : DIAG.postGuard ? (
          // brightness/contrast, saturation and tint, NaN-checked and clamped to [0, 1] (see GradeEffect.tsx)
          <GradeEffect brightness={g.brightness} contrast={g.contrast} saturation={g.saturation} tint={g.tint} />
        ) : (
          // ?postguard=off: the former, unclamped stock effects (for comparison)
          <>
            <BrightnessContrast brightness={g.brightness} contrast={g.contrast} />
            <HueSaturation saturation={g.saturation} />
            <TintEffect tint={g.tint} />
          </>
        )}
        {DIAG.post ? <PostProbe stage={2} /> : <></>}
        <AntiAliasing mode={OFF.has('smaa') ? 'off' : DIAG.aa} forceZeroWeights={DIAG.smaaZero} />
        {!OFF.has('vignette') ? <Vignette offset={0.3} darkness={0.42} /> : <></>}
        {DIAG.post ? <PostProbe stage={3} /> : <></>}
        {/* last line of defence: NaN/Inf become 0 and the colour is clamped to [0, 1] before the sRGB encoding */}
        {DIAG.postGuard || DIAG.post ? <FinalGuard debugPost={DIAG.post} /> : <></>}
      </EffectComposer>
    </>
  )
}
