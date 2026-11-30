// Skinned, animated characters (e.g. from Mixamo), described by public/characters/characters.json.
// Models and animation clips may be .fbx (as downloaded from Mixamo) or .glb. When the manifest or a
// character entry is missing, callers fall back to the procedural figures.
import { use, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ktx2Loader } from '../pbr'

/** Animation states used by the game. */
export type AnimState = 'idle' | 'walk' | 'pray' | 'bow' | 'sit' | 'crouch' | 'toss' | 'ring' | 'talk' | 'sweep' | 'read'

export interface CharacterSpec {
  /** model file, relative to /characters/ */
  model: string
  /** height in metres the model is scaled to */
  height?: number
  /** extra rotation around Y (radians) if the model does not face +z */
  rotateY?: number
  /** animation state -> clip file (relative to /characters/), or "file.glb#clipName" for a named clip */
  animations: Partial<Record<AnimState, string>>
}

export type CharacterManifest = Partial<Record<'visitor' | 'abbot' | 'novice', CharacterSpec>>

const BASE = `${import.meta.env.BASE_URL}characters/`

let manifestPromise: Promise<CharacterManifest> | null = null
/** The manifest, or {} when there is none (the procedural characters are used then). */
export function loadManifest() {
  manifestPromise ??= fetch(`${BASE}characters.json`)
    .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? r.json() : {}))
    .catch(() => ({}))
  return manifestPromise
}

type Loaded = { scene: THREE.Object3D; clips: THREE.AnimationClip[] }
const fileCache = new Map<string, Promise<Loaded>>()

function loadFile(file: string, gl: THREE.WebGLRenderer): Promise<Loaded> {
  let p = fileCache.get(file)
  if (!p) {
    const url = BASE + file
    if (/\.fbx$/i.test(file)) {
      p = new FBXLoader().loadAsync(url).then((g) => ({ scene: g, clips: g.animations }))
    } else {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      loader.setKTX2Loader(ktx2Loader(gl))
      p = loader.loadAsync(url).then((g) => ({ scene: g.scene, clips: g.animations }))
    }
    fileCache.set(file, p)
  }
  return p
}

/** Removes horizontal root motion so clips play in place (the game moves the character itself). */
function inPlace(clip: THREE.AnimationClip) {
  const c = clip.clone()
  for (const t of c.tracks) {
    if (!/hips\.position$/i.test(t.name)) continue
    const v = t.values
    const x0 = v[0]
    const z0 = v[2]
    for (let i = 0; i < v.length; i += 3) {
      v[i] = x0
      v[i + 2] = z0
    }
  }
  return c
}

const assetCache = new Map<string, Promise<{ scene: THREE.Object3D; clips: Partial<Record<AnimState, THREE.AnimationClip>> }>>()

function loadCharacter(spec: CharacterSpec, gl: THREE.WebGLRenderer) {
  const key = JSON.stringify(spec)
  let p = assetCache.get(key)
  if (!p) {
    p = (async () => {
      const model = await loadFile(spec.model, gl)
      const clips: Partial<Record<AnimState, THREE.AnimationClip>> = {}
      await Promise.all(
        Object.entries(spec.animations).map(async ([state, ref]) => {
          const [file, name] = ref!.split('#')
          const src = file === spec.model ? model : await loadFile(file, gl)
          const clip = name ? src.clips.find((c) => c.name === name) : src.clips[0]
          if (clip) clips[state as AnimState] = inPlace(clip)
        }),
      )
      return { scene: model.scene, clips }
    })()
    assetCache.set(key, p)
  }
  return p
}

interface Props {
  spec: CharacterSpec
  /** called every frame: which state to show, and the playback speed for walking */
  getState: () => { state: AnimState; speed?: number }
}

/** A skinned character driven by an AnimationMixer, cross-fading between states. */
export function AnimatedCharacter({ spec, getState }: Props) {
  const gl = useThree((s) => s.gl)
  const asset = use(useMemo(() => loadCharacter(spec, gl), [spec, gl]))
  const { object, scale } = useMemo(() => {
    const object = cloneSkinned(asset.scene)
    object.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.castShadow = true
        m.receiveShadow = true
        m.frustumCulled = false // skinned bounds do not follow the animation
      }
    })
    object.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(object, true)
    const h = box.max.y - box.min.y || 1
    return { object, scale: (spec.height ?? 1.65) / h }
  }, [asset, spec.height])

  const mixer = useMemo(() => new THREE.AnimationMixer(object), [object])
  const actions = useMemo(() => {
    const out: Partial<Record<AnimState, THREE.AnimationAction>> = {}
    for (const [state, clip] of Object.entries(asset.clips)) {
      const a = mixer.clipAction(clip!)
      // one-shot gestures hold their last pose until the state changes
      if (['pray', 'bow', 'crouch', 'toss', 'ring'].includes(state)) {
        a.setLoop(THREE.LoopOnce, 1)
        a.clampWhenFinished = true
      }
      out[state as AnimState] = a
    }
    return out
  }, [mixer, asset])
  const current = useRef<AnimState | null>(null)
  useEffect(() => {
    // (re)start from scratch after mounting, e.g. after React StrictMode's test unmount
    current.current = null
    return () => {
      mixer.stopAllAction()
    }
  }, [mixer])

  useFrame((_, dt) => {
    const { state, speed = 1 } = getState()
    // fall back to a related clip when the exact one was not supplied
    const resolved: AnimState = actions[state] ? state : state === 'ring' && actions.pray ? 'pray' : state === 'walk' || !actions.idle ? state : 'idle'
    if (resolved !== current.current) {
      const next = actions[resolved]
      const prev = current.current ? actions[current.current] : undefined
      if (next) {
        next.reset().fadeIn(0.25).play()
        prev?.fadeOut(0.25)
      }
      current.current = resolved
    }
    const walk = actions.walk
    if (walk) walk.timeScale = resolved === 'walk' ? THREE.MathUtils.clamp(speed, 0.4, 1.6) : 1
    mixer.update(dt)
  })

  return (
    <group rotation={[0, spec.rotateY ?? 0, 0]} scale={scale}>
      <primitive object={object} />
    </group>
  )
}
