// The main hall's interior (chanh dien): structure, altar furnishings and atmosphere. Rendered inside
// MainHall (hall floor coordinates), so StaticMerge batches its static meshes per material.
import { useFrame, useThree } from '@react-three/fiber'
import { useStore } from '../../store'
import { QUALITY } from '../../lib/quality'
import { world } from '../../lib/world'
import { studioEnvironment } from '../buddha/studioEnv'
import { ALTAR_FLAMES } from '../Altar'
import { HallStructure } from './HallStructure'
import { HallFurnishings, IncenseHaze, SIDE_ALTAR_FLAMES } from './HallFurnishings'
import { HallFlames } from './HallFlames'
import { hallArt, hallBronze, hallGold } from './hallMaterials'

const FLAMES = [...ALTAR_FLAMES, ...SIDE_ALTAR_FLAMES]

/**
 * Indoor reflections: the hall's metals reflect the small studio environment the statue uses, rather
 * than the sky. It does not darken with the sky, so it is turned down at night, when the candles and
 * lamps (real lights) give the gold its highlights.
 */
function HallEnv() {
  const gl = useThree((s) => s.gl)
  const env = studioEnvironment(gl)
  for (const m of [hallGold, hallBronze, hallArt]) {
    if (m.envMap !== env) {
      m.envMap = env
      m.needsUpdate = true
    }
  }
  useFrame(() => {
    const day = 1 - world.night * 0.8
    hallGold.envMapIntensity = 0.95 * day
    hallBronze.envMapIntensity = 0.8 * day
    hallArt.envMapIntensity = 0.55 * day
  })
  return null
}

export function HallInterior() {
  const haze = QUALITY[useStore((s) => s.quality)].hallHaze
  return (
    <group>
      <HallEnv />
      <HallStructure />
      <HallFurnishings />
      <group userData={{ dynamic: true }}>
        <HallFlames spots={FLAMES} />
        {haze && <IncenseHaze />}
      </group>
    </group>
  )
}
