import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { MainHall, Gate, BoundaryWall } from './Architecture'
import { Altar } from './Altar'
import { IncenseBurner } from './IncenseBurner'
import { LotusPond } from './LotusPond'
import { BellTower } from './BellTower'
import { Tree, Bamboo, Mountains, Fireflies, Rocks, Banyan } from './Nature'
import { River, WaterSound } from './River'
import { WishTree } from './WishTree'
import { Npcs } from './npc/Npcs'
import { Ground } from './Ground'
import { DayNightEnvironment } from './Environment'
import { CameraRig } from './CameraRig'
import { Player } from './Player'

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

export function Experience() {
  return (
    <>
      <DayNightEnvironment />
      <CameraRig />
      <Player />

      <Ground />
      <Mountains />
      <BoundaryWall />

      <MainHall position={[0, 0, -12]}>
        <Altar position={[0, 0, -3.2]} />
      </MainHall>
      <Gate position={[0, 0, 17]} />
      <IncenseBurner position={[0, 0, -1.5]} />
      <BellTower position={[-13, 0, 2]} />
      <LotusPond />

      <Banyan />
      <WishTree />
      <Npcs />
      <River />
      <WaterSound />
      {/* trees in the back corners of the courtyard */}
      <Tree position={[7.5, 0, -18]} scale={1.05} seed={22} dark />
      <Tree position={[-9, 0, -18]} scale={1.1} seed={23} />
      {OUTER_TREES.map(([x, z, s, seed]) => (
        <Tree key={seed} position={[x, 0, z]} scale={s} seed={seed} dark={seed % 3 === 0} />
      ))}
      <Bamboo position={[-17.5, 0, -21]} count={11} seed={1} />
      <Bamboo position={[17.5, 0, -21]} count={10} seed={2} />
      <Bamboo position={[-17.5, 0, 14]} count={8} seed={3} />
      <Bamboo position={[17.8, 0, 13.5]} count={8} seed={4} />
      <Rocks items={[[18.2, 7, 0.7], [17.6, 8.3, 0.45], [7.6, -1.2, 0.5], [10, 8.2, 0.4], [-15.5, 6, 0.5], [-10.5, -4, 0.35]]} />

      <Fireflies center={[13, 0, 3]} radius={7} count={50} />
      <Fireflies center={[-4, 0, 6]} radius={10} count={30} />
      <Fireflies center={[0, 0, 52]} radius={14} count={45} />

      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur intensity={0.65} luminanceThreshold={0.95} luminanceSmoothing={0.2} />
        <Vignette offset={0.25} darkness={0.55} />
      </EffectComposer>
    </>
  )
}
