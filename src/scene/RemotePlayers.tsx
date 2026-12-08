// The other visitors seen online: the skinned character each one chose (shirt tinted with their robe
// colour), or the light procedural figure far away / while loading, with a name tag and chat bubbles. Visual only (no physics). Also reports the local player's state and shows the local
// player's own chat bubble.
import { Suspense, memo, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { Monk, newRig } from './npc/Monk'
import { SpeechBubble } from './SpeechBubble'
import { poseVisitor } from './visitorPose'
import { AnimatedCharacter, CharacterBoundary, loadManifest, visitorSpec, type AnimState, type CharacterManifest, type CharacterState } from './character/AnimatedCharacter'
import { robeColor, robeMaterial } from './robes'
import { useNet, hideBubble } from '../net/store'
import { remotes } from '../net/remotes'
import { sendState } from '../net/connection'
import { setListener } from '../lib/audio'
import { now, player } from '../lib/player'
import { INCENSE_PLANT_MS, lookModel, type Anim } from '../net/protocol'
import { heldIncense } from '../net/shared'
import { FixedIncense, showFixedSticks, useHeldIncense } from './character/HeldIncense'

const NAME_Y = 1.98
const BUBBLE_Y = 2.5
/** name tags are hidden beyond this distance (m) */
const TAG_RANGE = 40
/**
 * Beyond this distance (m) a visitor is drawn as the procedural figure instead of the skinned character
 * (no skinning, no mixer); the band around it keeps them from flipping back and forth.
 */
const SKINNED_RANGE = 35
const SKINNED_BAND = 3
const camPos = new THREE.Vector3()
const camDir = new THREE.Vector3()

/**
 * Incense sticks another visitor holds: from their `incense` event (sent when they light it) until the
 * sticks are planted. Clients before INCENSE_PLANT_MS send the event only when planting: while such a
 * visitor kneels with the incense, three sticks are shown.
 */
function heldSticks(id: string) {
  const r = remotes.get(id)
  if (!r || r.anim !== 'pray') return 0
  const h = heldIncense.get(id)
  const t = Date.now()
  if (h && t < h.until && t > h.until - INCENSE_PLANT_MS - 2000) return h.count
  return !h || t > h.until + 2000 ? (now() - r.actionStart < INCENSE_PLANT_MS / 1000 ? 3 : 0) : 0
}

function NameTag({ id, name, look, tag }: { id: string; name: string; look: number; tag: React.Ref<HTMLDivElement> }) {
  const muted = useNet((s) => !!s.muted[name])
  const toggleMute = useNet((s) => s.toggleMute)
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    if (!menu) return
    const id = setTimeout(() => setMenu(false), 5000)
    return () => clearTimeout(id)
  }, [menu])
  return (
    <Html position={[0, NAME_Y, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
      <div ref={tag} className="name-tag-wrap">
        <button
          className={muted ? 'name-tag muted' : 'name-tag'}
          style={{ borderColor: robeColor(look) }}
          onClick={(e) => {
            e.stopPropagation()
            setMenu((m) => !m)
          }}
          title={name}
        >
          {muted && <span aria-hidden>🔇 </span>}
          {name}
        </button>
        {menu && (
          <button
            className="name-tag-menu"
            onClick={(e) => {
              e.stopPropagation()
              toggleMute(name)
              if (!muted) hideBubble(id)
              setMenu(false)
            }}
          >
            {muted ? 'Bật tiếng' : 'Tắt tiếng'}
          </button>
        )}
      </div>
    </Html>
  )
}

function ChatBubble({ id }: { id: string }) {
  const bubble = useNet((s) => s.bubbles[id])
  return <SpeechBubble key={bubble?.key} text={bubble?.text ?? null} position={[0, BUBBLE_Y, 0]} onClose={() => hideBubble(id)} />
}

const RemotePlayer = memo(function RemotePlayer({ id, name, look }: { id: string; name: string; look: number }) {
  const root = useRef<THREE.Group>(null)
  const incense = useRef<THREE.Group>(null)
  const tag = useRef<HTMLDivElement>(null)
  const rig = useMemo(newRig, [])
  const [sitting, setSitting] = useState(false)
  // the model this visitor chose, driven by their replicated animation state
  const [manifest, setManifest] = useState<CharacterManifest>({})
  useEffect(() => {
    loadManifest().then(setManifest)
  }, [])
  const model = lookModel(look)
  const spec = useMemo(() => visitorSpec(manifest, model), [manifest, model])
  const [near, setNear] = useState(true)
  // incense sticks in their hands while they light incense
  const held = useHeldIncense(spec?.incense)
  const onPose = (model: THREE.Object3D) => held.place(model, heldSticks(id))
  const getState = useMemo(
    () => (): CharacterState => {
      const r = remotes.get(id)
      return r ? { state: r.anim as AnimState, speed: r.speed } : { state: 'idle' }
    },
    [id],
  )

  useFrame(({ camera }, dt) => {
    const r = remotes.get(id)
    const g = root.current
    if (!r || !g) return
    r.update(performance.now(), Math.min(dt, 0.25))
    g.position.set(r.x, r.y, r.z)
    g.rotation.y = r.yaw
    const anim = r.anim
    if ((anim === 'sit') !== sitting) setSitting(anim === 'sit')
    poseVisitor(rig, anim, now() - r.actionStart, r.phase)
    showFixedSticks(incense.current, heldSticks(id))
    const d = camera.getWorldPosition(camPos).distanceTo(g.position)
    if (near ? d > SKINNED_RANGE + SKINNED_BAND : d < SKINNED_RANGE - SKINNED_BAND) setNear(!near)
    // name tag: smaller with distance, hidden far away
    const el = tag.current
    if (el) {
      const s = Math.min(1.1, Math.max(0.55, 9 / Math.max(d, 1)))
      el.style.transform = `scale(${s.toFixed(3)})`
      el.style.opacity = d > TAG_RANGE ? '0' : d > TAG_RANGE * 0.75 ? '0.6' : '1'
      el.style.visibility = d > TAG_RANGE ? 'hidden' : 'visible'
    }
  })

  const figure = (
    <Monk kind="visitor" sitting={sitting} rig={rig} scale={0.98} robe={robeMaterial(look)}>
      <FixedIncense group={incense} />
    </Monk>
  )

  return (
    <group ref={root}>
      {spec && near ? (
        <CharacterBoundary key={model} fallback={figure}>
          <Suspense fallback={figure}>
            <AnimatedCharacter spec={spec} getState={getState} fallback={figure} tint={robeColor(look)} onPose={onPose} />
          </Suspense>
        </CharacterBoundary>
      ) : (
        figure
      )}
      {held.node}
      <NameTag id={id} name={name} look={look} tag={tag} />
      <ChatBubble id={id} />
    </group>
  )
})

/**
 * Sends the local player's state (only changes, ~8 Hz while moving) and shows its chat bubble. Also
 * places the audio listener at the camera, for the other visitors' positional sounds.
 */
function LocalPlayerNet() {
  const myId = useNet((s) => s.myId)
  const g = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    camera.getWorldPosition(camPos)
    camera.getWorldDirection(camDir)
    setListener(camPos.x, camPos.y, camPos.z, camDir.x, camDir.y, camDir.z)
    const p = player.pos
    g.current?.position.set(p.x, p.y, p.z)
    const a: Anim = player.action !== 'none' ? player.action : player.moving ? 'walk' : 'idle'
    sendState(now(), p.x, p.y, p.z, player.yaw, a, player.actionStart)
  })
  return <group ref={g}>{myId && <ChatBubble id={myId} />}</group>
}

export function RemotePlayers() {
  const status = useNet((s) => s.status)
  const players = useNet((s) => s.players)
  if (status !== 'online') return null
  return (
    <>
      <LocalPlayerNet />
      {Object.values(players).map((p) => (
        <RemotePlayer key={p.id} id={p.id} name={p.name} look={p.look} />
      ))}
    </>
  )
}
