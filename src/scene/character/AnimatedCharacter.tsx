// Skinned, animated characters (e.g. from Mixamo), described by public/characters/characters.json.
// Models and animation clips may be .fbx (as downloaded from Mixamo) or .glb. When the manifest or a
// character entry is missing, callers fall back to the procedural figures.
import { Component, use, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { assetManager, ktx2Loader } from '../pbr'
import { assetUrl } from '../../lib/assetUrl'
import type { IncenseHold } from './HeldIncense'
import { ARM_BONE, RiteRig } from './riteRig'
import { ritePose } from '../../lib/incenseRite'
import { ProstrationRig } from './prostrationRig'
import { fadePose, prostrationPose, type ProstrationPose } from '../../lib/prostration'

/** Animation states used by the game. */
export type AnimState = 'idle' | 'walk' | 'pray' | 'bow' | 'sit' | 'crouch' | 'toss' | 'ring' | 'talk' | 'sweep' | 'read'

export interface CharacterSpec {
  /** model file, relative to /characters/ */
  model: string
  /** height in metres the model is scaled to */
  height?: number
  /** extra rotation around Y (radians) if the model does not face +z */
  rotateY?: number
  /** ground speed (m/s) the walk clip covers at normal playback, used to match steps to movement (default 0.97 x height) */
  walkSpeed?: number
  /** height (m) the third-person camera looks at, for the player character (default 1.3) */
  eye?: number
  /**
   * cel shading: the model's materials become MeshToonMaterial (same colour, texture, vertex colours and
   * sidedness) with a small three-tone gradient, e.g. for the chibi visitor
   */
  toon?: boolean
  /** per-model fine tuning of the incense sticks held while lighting incense (players only) */
  incense?: IncenseHold
  /**
   * animation state -> clip file (relative to /characters/), or "file.glb#clipName" for a named clip. A clip
   * may hold its arms in another clip's pose: "idle.fbx+arms:praying.fbx@3.7" plays idle.fbx with the
   * shoulders, arms and hands (fingers included) fixed in the pose praying.fbx has 3.7 s in, e.g. palms
   * joined while standing.
   */
  animations: Partial<Record<AnimState, string>>
}

export type CharacterManifest = Partial<Record<'visitor' | 'visitor_chibi' | 'abbot' | 'novice', CharacterSpec>>

/** The visitors' character (every player is the chibi): `visitor_chibi`, else a generic `visitor` entry. */
export function visitorSpec(m: CharacterManifest): CharacterSpec | undefined {
  return m.visitor_chibi ?? m.visitor
}

let toonRamp: THREE.DataTexture | null = null
/** Three-tone light ramp for MeshToonMaterial (shadow, mid, lit), sampled without filtering. */
function toonGradient() {
  if (!toonRamp) {
    toonRamp = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 210, 210, 210, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat)
    toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter
    toonRamp.generateMipmaps = false
    toonRamp.needsUpdate = true
  }
  return toonRamp
}

/** Replaces the standard materials of a loaded model by cel-shaded ones (CharacterSpec.toon). */
function toToon(root: THREE.Object3D) {
  const done = new Map<THREE.Material, THREE.Material>()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    const src = mesh.material as THREE.MeshStandardMaterial
    let t = done.get(src)
    if (!t) {
      t = new THREE.MeshToonMaterial({
        name: src.name,
        color: src.color,
        map: src.map,
        vertexColors: src.vertexColors,
        side: src.side,
        alphaTest: src.alphaTest,
        transparent: src.transparent,
        gradientMap: toonGradient(),
      })
      done.set(src, t)
    }
    mesh.material = t
  })
}

const BASE = `${import.meta.env.BASE_URL}characters/`

let manifestPromise: Promise<CharacterManifest> | null = null
/** The manifest, or {} when there is none (the procedural characters are used then). */
export function loadManifest() {
  // stable name, no version: always revalidated (and network-first in the service worker)
  manifestPromise ??= fetch(`${BASE}characters.json`, { cache: 'no-cache' })
    .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? r.json() : {}))
    .catch(() => ({}))
  return manifestPromise
}

type Loaded = { scene: THREE.Object3D; clips: THREE.AnimationClip[] }
const fileCache = new Map<string, Promise<Loaded>>()

function loadFile(file: string, gl: THREE.WebGLRenderer): Promise<Loaded> {
  let p = fileCache.get(file)
  if (!p) {
    const url = assetUrl(`characters/${file}`)
    if (/\.fbx$/i.test(file)) {
      p = new FBXLoader(assetManager).loadAsync(url).then((g) => ({ scene: g, clips: g.animations }))
    } else {
      const loader = new GLTFLoader(assetManager).setMeshoptDecoder(MeshoptDecoder)
      loader.setKTX2Loader(ktx2Loader(gl))
      p = loader.loadAsync(url).then((g) => ({ scene: g.scene, clips: g.animations }))
    }
    fileCache.set(file, p)
  }
  return p
}

/**
 * Removes horizontal root motion so clips play in place (the game moves the character itself): the hips
 * keep the horizontal position they have in the rest pose of `skeleton` (the file the clip came from), so
 * a clip that starts off-centre (e.g. Mixamo's "Praying" starts 30 cm back) does not shift the character.
 * FBXLoader and glTF exports of Mixamo rigs name the root bone "mixamorigHips" (the ":" of
 * "mixamorig:Hips" is stripped by PropertyBinding.sanitizeNodeName), so the track is "mixamorigHips.position".
 */
function inPlace(clip: THREE.AnimationClip, skeleton: THREE.Object3D) {
  const c = clip.clone()
  for (const t of c.tracks) {
    if (!/hips\.position$/i.test(t.name)) continue
    const v = t.values
    const rest = skeleton.getObjectByName(THREE.PropertyBinding.parseTrackName(t.name).nodeName)?.position
    const x0 = rest ? rest.x : v[0]
    const z0 = rest ? rest.z : v[2]
    for (let i = 0; i < v.length; i += 3) {
      v[i] = x0
      v[i + 2] = z0
    }
  }
  return c
}

const restQuat = (o: THREE.Object3D) => o.getWorldQuaternion(new THREE.Quaternion())

/**
 * Converts a clip made for the skeleton in `src` to the skeleton of the model `dst`, bone by bone (by
 * name). Both skeletons must share the rest pose (T-pose) but their bones may have different local
 * axes, e.g. a Mixamo FBX clip on a model that went through Blender or another converter. With
 * C = srcRestWorld^-1 * dstRestWorld per bone, the target local rotation is C(parent)^-1 * local * C(bone);
 * for an identical skeleton C is the identity and the clip is unchanged. Hips positions are rotated the
 * same way and scaled by the ratio of the two rest hip heights.
 */
function retarget(clip: THREE.AnimationClip, src: THREE.Object3D, dst: THREE.Object3D) {
  src.updateMatrixWorld(true)
  dst.updateMatrixWorld(true)
  const conv = new Map<string, { bone: THREE.Quaternion; parentInv: THREE.Quaternion; scale: number } | null>()
  const lookup = (name: string) => {
    if (!conv.has(name)) {
      const a = src.getObjectByName(name)
      const b = dst.getObjectByName(name)
      if (!a || !b || !a.parent || !b.parent) conv.set(name, null)
      else {
        const bone = restQuat(a).invert().multiply(restQuat(b))
        const parentInv = restQuat(a.parent).invert().multiply(restQuat(b.parent)).invert()
        const scale = b.position.length() / (a.position.length() || 1)
        conv.set(name, { bone, parentInv, scale })
      }
    }
    return conv.get(name)
  }
  const q = new THREE.Quaternion()
  const v = new THREE.Vector3()
  const tracks: THREE.KeyframeTrack[] = []
  for (const track of clip.tracks) {
    const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name)
    const c = lookup(nodeName)
    if (!c) continue // bone missing in the model
    const t = track.clone()
    const vals = t.values
    if (propertyName === 'quaternion') {
      for (let i = 0; i < vals.length; i += 4) {
        q.fromArray(vals, i).premultiply(c.parentInv).multiply(c.bone).toArray(vals, i)
      }
    } else if (propertyName === 'position' && /hips$/i.test(nodeName)) {
      for (let i = 0; i < vals.length; i += 3) {
        v.fromArray(vals, i).applyQuaternion(c.parentInv).multiplyScalar(c.scale).toArray(vals, i)
      }
    } else continue // other bones keep the model's bone lengths and scale
    tracks.push(t)
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks)
}

/** `base` with the arm bones' rotations replaced by constant tracks: `arms` sampled at time `at` (s). */
function withArmsPose(base: THREE.AnimationClip, arms: THREE.AnimationClip, at: number) {
  const isArm = (t: THREE.KeyframeTrack) => ARM_BONE.test(THREE.PropertyBinding.parseTrackName(t.name).nodeName)
  const held = arms.tracks
    .filter((t) => isArm(t) && t instanceof THREE.QuaternionKeyframeTrack)
    .map((t) => {
      const q = t.InterpolantFactoryMethodLinear(new Float32Array(4)).evaluate(Math.min(at, arms.duration))
      return new THREE.QuaternionKeyframeTrack(t.name, [0], Array.from(q))
    })
  const heldNames = new Set(held.map((t) => t.name))
  return new THREE.AnimationClip(base.name, base.duration, [...base.tracks.filter((t) => !heldNames.has(t.name)), ...held])
}

type Asset = { scene: THREE.Object3D; clips: Partial<Record<AnimState, THREE.AnimationClip>> }
const assetCache = new Map<string, Promise<Asset | null>>()

/** Loads a character and its clips; resolves to null when the model itself cannot be loaded. */
function loadCharacter(spec: CharacterSpec, gl: THREE.WebGLRenderer) {
  const key = JSON.stringify(spec)
  let p = assetCache.get(key)
  if (!p) {
    p = (async (): Promise<Asset | null> => {
      let model: Loaded
      try {
        model = await loadFile(spec.model, gl)
      } catch (err) {
        // resolve rather than reject: an error thrown inside the canvas is reported as uncaught even when a boundary catches it
        console.warn(`[characters] could not load the model ${spec.model}; using the procedural figure`, err)
        return null
      }
      if (spec.toon) toToon(model.scene)
      const clips: Partial<Record<AnimState, THREE.AnimationClip>> = {}
      /** one clip reference ("file" or "file#name"), in place and retargeted to the model */
      const clipOf = async (ref: string, state: string) => {
        const [file, name] = ref.split('#')
        const src = file === spec.model ? model : await loadFile(file, gl)
        const clip = name ? src.clips.find((c) => c.name === name) : src.clips[0]
        if (!clip) {
          console.warn(`[characters] no clip ${name ?? '(first)'} in ${file}; "${state}" falls back`)
          return null
        }
        return src === model ? inPlace(clip, src.scene) : retarget(inPlace(clip, src.scene), src.scene, model.scene)
      }
      await Promise.all(
        Object.entries(spec.animations).map(async ([state, ref]) => {
          const [baseRef, armsRef] = ref!.split('+arms:')
          const file = baseRef.split('#')[0]
          try {
            const base = await clipOf(baseRef, state)
            if (base && armsRef) {
              const [aRef, at] = armsRef.split('@')
              const arms = await clipOf(aRef, state)
              if (arms) clips[state as AnimState] = withArmsPose(base, arms, Number(at) || 0)
            } else if (base) clips[state as AnimState] = base
          } catch (err) {
            // a broken or missing clip only disables that state (it falls back to a related clip)
            console.warn(`[characters] could not load ${file} for "${state}"; it falls back`, err)
          }
        }),
      )
      return { scene: model.scene, clips }
    })()
    assetCache.set(key, p)
  }
  return p
}

/** Safety net: shows `fallback` (e.g. the procedural figure) if the character throws while rendering. */
export class CharacterBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: unknown) {
    console.warn('[characters] the character failed; using the procedural figure', err)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * Looping states. The others are one-shot gestures that hold their last pose (e.g. kneeling down,
 * throwing). `bow` loops: the game plays it for several prostrations in a row.
 */
/** Related clips to use when a state has none of its own (before falling back to idle). */
const FALLBACK: Partial<Record<AnimState, AnimState[]>> = { ring: ['bow', 'pray'] }

const LOOPING = new Set<AnimState>(['idle', 'walk', 'sit', 'talk', 'bow', 'sweep', 'read'])

/**
 * Default for CharacterSpec.walkSpeed, per metre of height (about 1.6 m/s at 1.65 m), as for Mixamo's
 * "Walking". Clips that differ set `walkSpeed` in the manifest, measured from the planted foot: the
 * shared walking.fbx covers 1.55 m/s on the male visitor, 1.40 m/s on the female one, 1.55 m/s on
 * the abbot (the male visitor's body) and 1.54 m/s on the chibi.
 */
const WALK_CLIP_SPEED_PER_M = 0.97

export interface CharacterState {
  state: AnimState
  /** ground speed in m/s while walking; the walk clip's playback rate follows it */
  speed?: number
  /** how long the state lasts in seconds, if known: clips are retimed to fit it */
  duration?: number
  /** forward bend of the upper body in radians, added on top of the clip (e.g. a small bow) */
  bend?: number
  /** forward tilt of the head in radians, added on top of the clip (e.g. a nod) */
  nod?: number
  /**
   * the incense rite (src/lib/incenseRite.ts), with `state` 'pray': `t` seconds into it, `plant` the world
   * point on the ash where the sticks go in. Plays praying.fbx at the rite's pace with the arms posed on top.
   */
  rite?: { t: number; plant: THREE.Vector3 | null }
  /**
   * the prostration before the Buddha (src/lib/prostration.ts), with `state` 'bow': `t` seconds into it. Plays
   * praying.fbx at its pace (stand, kneel, stand) with the body, legs and arms posed on top (prostrationRig.ts).
   */
  prostrate?: { t: number }
}

/** How long the prostration's pose takes to fade out when the visitor walks off mid-way (s). */
const PROSTRATION_FADE = 0.35

/** Bones that carry the procedural bend and nod, and each one's share of it. */
const BEND_BONES: [string, number][] = [
  ['Spine', 0.25],
  ['Spine1', 0.35],
  ['Spine2', 0.4],
]
const NOD_BONES: [string, number][] = [
  ['Neck', 0.4],
  ['Head', 0.6],
]
/** A bone's rotation (and, for the hips, position) as the clip left it, restored before the next frame. */
type Saved = { bone: THREE.Object3D; q: THREE.Quaternion; p?: THREE.Vector3 }

const _q = new THREE.Quaternion()
const _qRoot = new THREE.Quaternion()
const _qParent = new THREE.Quaternion()
const _axis = new THREE.Vector3()

/**
 * Tilts bones forward on top of the current animation: a rotation about the model's left-right axis
 * (+x, the model faces +z), shared out over the bones. Expects up-to-date world matrices. The tilt is
 * applied to the bones' current rotation, so the caller must hand it the clip's pose every frame (see
 * the restore in SkinnedCharacter's frame loop): the mixer leaves a bone untouched while its value does
 * not change, e.g. a held single-frame pose, and the tilts would otherwise add up frame after frame.
 */
function addPitch(root: THREE.Object3D, bones: [THREE.Bone, number][], angle: number) {
  root.getWorldQuaternion(_qRoot)
  for (const [bone, share] of bones) {
    if (!bone.parent) continue
    // the model's x axis in the parent's frame (rotations about it leave it unchanged, so the order does not matter)
    bone.parent.getWorldQuaternion(_qParent)
    _axis.set(1, 0, 0).applyQuaternion(_qRoot).applyQuaternion(_qParent.invert())
    bone.quaternion.premultiply(_q.setFromAxisAngle(_axis, angle * share))
  }
}

/**
 * Playback rate so a clip fits an action of `duration` seconds: one-shot clips are sped up (at most
 * 2x) to finish in time, looping clips play a whole number of cycles. Endless states play at 1x.
 */
function fitTimeScale(clip: THREE.AnimationClip, loop: boolean, duration?: number) {
  if (!duration || !Number.isFinite(duration) || clip.duration < 0.1) return 1
  if (!loop) return THREE.MathUtils.clamp(clip.duration / duration, 1, 2)
  const cycles = Math.max(1, Math.round(duration / clip.duration))
  return THREE.MathUtils.clamp((clip.duration * cycles) / duration, 0.6, 1.6)
}

interface Props {
  spec: CharacterSpec
  /** called every frame: which state to show */
  getState: () => CharacterState
  /** shown instead when the model cannot be loaded */
  fallback?: ReactNode
  /** colour multiplied into the clothing material (the mesh named "shirt"), e.g. a visitor's robe colour online */
  tint?: string
  /**
   * called every frame once the pose is final (after the clip, bend and nod): place props by the bones, e.g.
   * a broom between the hands. `model` is the skinned model (bones by name: model.getObjectByName(...)).
   */
  onPose?: (model: THREE.Object3D) => void
}

/** A skinned character driven by an AnimationMixer, cross-fading between states. Suspends while loading. */
export function AnimatedCharacter({ spec, getState, fallback = null, tint, onPose }: Props) {
  const gl = useThree((s) => s.gl)
  const asset = use(useMemo(() => loadCharacter(spec, gl), [spec, gl]))
  return asset ? <SkinnedCharacter spec={spec} asset={asset} getState={getState} tint={tint} onPose={onPose} /> : fallback
}

/** Tinted copies of a clothing material, shared by all characters wearing the same colour (textures stay shared). */
const tinted = new Map<string, THREE.Material>()
function tintedMaterial(m: THREE.Material, tint: string) {
  const key = `${m.uuid}|${tint}`
  let t = tinted.get(key)
  if (!t) {
    t = m.clone()
    ;(t as THREE.MeshStandardMaterial).color?.set(tint)
    tinted.set(key, t)
  }
  return t
}

/** Model height (bounding box of the bind pose), measured once per loaded model. */
const heights = new WeakMap<THREE.Object3D, number>()

function SkinnedCharacter({ spec, asset, getState, tint, onPose }: { spec: CharacterSpec; asset: Asset; getState: () => CharacterState; tint?: string; onPose?: (model: THREE.Object3D) => void }) {
  const { object, scale } = useMemo(() => {
    // SkeletonUtils.clone shares geometry, materials and textures; only the bones are new
    const object = cloneSkinned(asset.scene)
    object.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.castShadow = true
        // cel-shaded models skip received shadows: self-shadowing (hair on the face) breaks into hard bands and acne
        m.receiveShadow = !spec.toon
        m.frustumCulled = false // skinned bounds do not follow the animation
        if (tint && m.name === 'shirt' && !Array.isArray(m.material)) m.material = tintedMaterial(m.material, tint)
      }
    })
    let h = heights.get(asset.scene)
    if (h === undefined) {
      object.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(object, true)
      h = box.max.y - box.min.y || 1
      heights.set(asset.scene, h)
    }
    return { object, scale: (spec.height ?? 1.65) / h }
  }, [asset, spec.height, spec.toon, tint])

  const mixer = useMemo(() => new THREE.AnimationMixer(object), [object])
  const actions = useMemo(() => {
    const out: Partial<Record<AnimState, THREE.AnimationAction>> = {}
    for (const [state, clip] of Object.entries(asset.clips)) {
      const a = mixer.clipAction(clip!)
      // one-shot gestures hold their last pose until the state changes
      if (!LOOPING.has(state as AnimState)) {
        a.setLoop(THREE.LoopOnce, 1)
        a.clampWhenFinished = true
      }
      out[state as AnimState] = a
    }
    return out
  }, [mixer, asset])
  // bones for the procedural bend and nod (Mixamo names, with or without the "mixamorig" prefix)
  const pitchBones = useMemo(() => {
    const byName = new Map<string, THREE.Bone>()
    object.traverse((o) => {
      if ((o as THREE.Bone).isBone) byName.set(o.name.replace(/^mixamorig:?/, ''), o as THREE.Bone)
    })
    const pick = (list: [string, number][]) => list.flatMap(([n, w]): [THREE.Bone, number][] => (byName.has(n) ? [[byName.get(n)!, w]] : []))
    const bend = pick(BEND_BONES)
    const nod = pick(NOD_BONES)
    // each tilted bone's rotation as the clip left it, saved before the tilt so the next frame can restore it
    const saved = (bone: THREE.Object3D): Saved => ({ bone, q: new THREE.Quaternion() })
    const clipPose = [...bend, ...nod].map(([bone]) => saved(bone))
    // the incense rite's arms (built in the rest pose, before the mixer has run); its bones are restored too
    const rite = new RiteRig(object, asset.clips.pray)
    const ritePose = [...clipPose, ...rite.bones.map(saved)]
    // the prostration: hips (rotation and position), back, legs and arms, on top of the rite's arm bones
    const pro = new ProstrationRig(object)
    const proPose = [...ritePose, ...pro.bones.filter((b) => !ritePose.some((s) => s.bone === b)).map(saved)]
    for (const s of proPose) if (s.bone === pro.hips) s.p = new THREE.Vector3()
    return { bend, nod, clipPose, rite, ritePose, pro, proPose }
  }, [object, asset])
  /** the saved bones that carry last frame's tilt (null: none); tied to them so a new model is never restored from an old one */
  const tilted = useRef<Saved[] | null>(null)
  const current = useRef<AnimState | null>(null)
  useEffect(() => {
    // (re)start from scratch after mounting, e.g. after React StrictMode's test unmount
    current.current = null
    return () => {
      mixer.stopAllAction()
      // release the mixer's bindings and cached actions (a remote visitor who left); an action played again
      // after StrictMode's test unmount is bound anew
      mixer.uncacheRoot(object)
    }
  }, [mixer, object])

  /** whether the incense rite or the prostration drove the 'pray' clip last frame */
  const riteOn = useRef(false)
  /** the prostration's last pose and its weight, fading out after the visitor walks off mid-way */
  const proFade = useRef<{ pose: ProstrationPose | null; w: number }>({ pose: null, w: 0 })

  useFrame((_, dt) => {
    const st = getState()
    const { state, speed = 1, duration } = st
    const rite = st.rite && state === 'pray' && actions.pray && pitchBones.rite.ok ? ritePose(st.rite.t) : null
    const proOn = !!st.prostrate && state === 'bow' && !!actions.pray && pitchBones.pro.ok && pitchBones.rite.ok
    // the prostration's pose, or what is left of it fading out after it was cut short
    const fade = proFade.current
    if (proOn) {
      fade.pose = prostrationPose(st.prostrate!.t)
      fade.w = 1
    } else if (fade.pose) {
      fade.w -= dt / PROSTRATION_FADE
      if (fade.w <= 0 || state === 'bow' || state === 'pray') fade.pose = null
    }
    const pro = fade.pose ? (proOn ? fade.pose : fadePose(fade.pose, fade.w)) : null
    const bend = rite ? rite.bend : pro ? pro.bend : (st.bend ?? 0)
    const nod = rite ? rite.nod : pro ? pro.nod : (st.nod ?? 0)
    // entering or leaving the rite or the prostration restarts the clip (they set its time themselves)
    const scrub = !!rite || proOn
    if (scrub !== riteOn.current) {
      riteOn.current = scrub
      if (current.current === 'pray') current.current = null
    }
    // the prostration plays praying.fbx (kneel, hold, stand); otherwise fall back to a related clip when the exact one was not supplied
    const resolved: AnimState = proOn ? 'pray' : actions[state] ? state : (FALLBACK[state]?.find((f) => actions[f]) ?? (state === 'walk' || !actions.idle ? state : 'idle'))
    if (resolved !== current.current) {
      const next = actions[resolved]
      const prev = current.current ? actions[current.current] : undefined
      if (next) {
        // retime to the action's length, unless idle merely stands in for a missing clip
        const timed = resolved === state || resolved !== 'idle'
        next.timeScale = fitTimeScale(next.getClip(), next.loop !== THREE.LoopOnce, timed ? duration : undefined)
        next.reset().fadeIn(0.25).play()
        prev?.fadeOut(0.25)
      }
      current.current = resolved
    }
    const walk = actions.walk
    const clipSpeed = spec.walkSpeed ?? WALK_CLIP_SPEED_PER_M * (spec.height ?? 1.65)
    if (walk) walk.timeScale = resolved === 'walk' ? THREE.MathUtils.clamp(speed / clipSpeed, 0.25, 2) : 1
    // Undo last frame's bend and nod before the mixer runs. The mixer only writes a bone when its
    // animated value changes, so a constant track (the single-frame sitting pose of the reading novice,
    // a held arm pose) leaves the tilted rotation in place, and tilting it again would spin the bone.
    if (tilted.current) {
      for (const { bone, q, p } of tilted.current) {
        bone.quaternion.copy(q)
        if (p) bone.position.copy(p)
      }
      tilted.current = null
    }
    const scrubTo = rite ? rite.body : proOn ? pro!.body : null
    if (scrubTo !== null && actions.pray) {
      // praying.fbx scrubbed by the rite or the prostration: kneel down, hold, stand up again
      actions.pray.timeScale = 0
      actions.pray.time = scrubTo
    }
    mixer.update(dt)
    if (bend || nod || rite || pro) {
      const saved = pro ? pitchBones.proPose : rite ? pitchBones.ritePose : pitchBones.clipPose
      for (const { bone, q, p } of saved) {
        q.copy(bone.quaternion)
        if (p) p.copy(bone.position)
      }
      tilted.current = saved
      object.updateMatrixWorld(true)
      if (bend) addPitch(object, pitchBones.bend, bend)
      if (nod) addPitch(object, pitchBones.nod, nod)
      if (rite) {
        object.updateMatrixWorld(true)
        pitchBones.rite.apply(rite, st.rite!.plant)
      } else if (pro) {
        object.updateMatrixWorld(true)
        pitchBones.pro.apply(pro, pitchBones.rite)
      }
    }
    onPose?.(object)
  })

  return (
    <group rotation={[0, spec.rotateY ?? 0, 0]} scale={scale}>
      <primitive object={object} />
    </group>
  )
}
