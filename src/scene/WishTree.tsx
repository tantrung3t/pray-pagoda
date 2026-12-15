import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { Plaque } from './Architecture'
import { RealTree } from './Vegetation'
import { SpeechBubble } from './SpeechBubble'
import { WISH_SLOTS, useStore } from '../store'
import { softChime } from '../lib/audio'
import { WISH_TREE, WISH_FRONT } from '../lib/layout'
import { ribbonPlaces, useShared } from '../net/shared'

const FRONT = WISH_FRONT

const BRANCHES = 6
const PER_BRANCH = WISH_SLOTS / BRANCHES
const FACE_YAW = Math.atan2(FRONT.x, FRONT.z)
const RIBBON_W = 0.15
const RIBBON_H = 0.75
const FLIGHT = 1.5 // seconds the ribbon flies before catching on the branch

function branchDir(b: number) {
  const a = (b / BRANCHES) * Math.PI * 2 + 0.4
  return { a, height: 2.45 + (b % 3) * 0.28, len: 2.1 + (b % 2) * 0.3 }
}

/** Point under a branch where a ribbon hangs (tree-local coordinates). */
function hangPoint(branch: number, along: number) {
  const { a, height, len } = branchDir(branch)
  const d = 0.45 + along * (len - 0.55)
  // branches rise slightly towards their tips
  return new THREE.Vector3(Math.cos(a) * d, height + d * 0.18 - 0.04, Math.sin(a) * d)
}

const slotPoint = (slot: number) => hangPoint(Math.floor(slot / PER_BRANCH), (slot % PER_BRANCH) / (PER_BRANCH - 1))

/**
 * Where a ribbon hangs: slots 0…WISH_SLOTS-1, then extra places between them, a little lower, used by
 * other visitors' ribbons once the slots are taken (see ribbonPlaces in src/net/shared.ts).
 */
function placePoint(place: number) {
  if (place < WISH_SLOTS) return slotPoint(place)
  const n = place - WISH_SLOTS
  return hangPoint(n % BRANCHES, Math.max(0, (Math.floor(n / BRANCHES) + 0.5) / (PER_BRANCH - 1) - 0.06)).add(new THREE.Vector3(0, -0.15, 0))
}

/** A ribbon tied by a visitor: the visitor's own (with the wish written on it) or another visitor's (plain). */
interface TiedRibbon {
  at: number
  from?: [number, number, number]
  /** the wish written on the cloth (own ribbons only) */
  text?: string
  /** shown in a bubble when clicked */
  bubble: string
  /** another visitor's ribbon: no writing, no tassel, the chime comes from the tree */
  remote?: boolean
}

/** Two plane halves sharing one texture: the top half pivots at the knot, the bottom at the middle. */
const halfGeoms = (() => {
  const make = (v0: number) => {
    const g = new THREE.PlaneGeometry(RIBBON_W, RIBBON_H / 2)
    g.translate(0, -RIBBON_H / 4, 0)
    const uv = g.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * 0.5)
    return g
  }
  return { top: make(0.5), bottom: make(0) }
})()

const plainCloth = new THREE.MeshStandardMaterial({ color: '#b3221a', roughness: 0.8, side: THREE.DoubleSide })

function wishTexture(text: string) {
  const W = 96
  const H = 496
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#b3221a'
  g.fillRect(0, 0, W, H)
  g.strokeStyle = '#e8c15e'
  g.lineWidth = 3
  g.strokeRect(5, 5, W - 10, H - 10)
  g.fillStyle = '#f6dc8a'
  g.font = '600 15px "Noto Serif", Georgia, serif'
  g.textAlign = 'center'
  // wrap words to the narrow strip
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const tryLine = line ? `${line} ${word}` : word
    if (g.measureText(tryLine).width > W - 18 && line) {
      lines.push(line)
      line = word
    } else line = tryLine
  }
  if (line) lines.push(line)
  lines.slice(0, 22).forEach((l, i) => g.fillText(l, W / 2, 30 + i * 20))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Ribbon({ point, seed, wish }: { point: THREE.Vector3; seed: number; wish?: TiedRibbon }) {
  const group = useRef<THREE.Group>(null)
  const top = useRef<THREE.Group>(null)
  const bottom = useRef<THREE.Group>(null)
  const [bubble, setBubble] = useState(false)
  const material = useMemo(
    () => (wish?.text ? new THREE.MeshStandardMaterial({ map: wishTexture(wish.text), roughness: 0.8, side: THREE.DoubleSide }) : plainCloth),
    [wish?.text],
  )
  // a wish's own material and canvas texture are freed with the ribbon (the plain cloth is shared)
  useEffect(
    () => () => {
      if (material === plainCloth) return
      material.map?.dispose()
      material.dispose()
    },
    [material],
  )
  // the flight starts in front of the tree, at chest height of a visitor
  const start = useMemo(() => (wish?.from ? new THREE.Vector3(...wish.from) : FRONT.clone().multiplyScalar(3.4).setY(1.4)), [wish?.from])
  const apex = useMemo(() => point.clone().lerp(start, 0.4).setY(point.y + 1.3), [point.x, point.y, point.z, start])
  const chimed = useRef(!wish || Date.now() - wish.at > FLIGHT * 1000)
  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock }) => {
    const g = group.current
    if (!g || !top.current || !bottom.current) return
    const t = clock.elapsedTime
    const age = wish ? (Date.now() - wish.at) / 1000 : 999
    let swingBoost = 0
    if (age < FLIGHT) {
      // tossed up along a curve, the cloth fluttering as it tumbles
      const k = age / FLIGHT
      const a = 1 - k
      tmp.copy(start).multiplyScalar(a * a).addScaledVector(apex, 2 * a * k).addScaledVector(point, k * k)
      g.position.copy(tmp)
      g.rotation.set(Math.sin(k * 7) * 0.8, FACE_YAW + k * 5, Math.cos(k * 6) * 0.6)
      top.current.scale.y = 1
      bottom.current.scale.y = 1
      top.current.rotation.x = Math.sin(age * 14) * 0.4
      bottom.current.rotation.x = Math.sin(age * 14 - 1.2) * 0.9
      return
    }
    if (!chimed.current) {
      chimed.current = true
      if (wish?.remote) softChime({ x: WISH_TREE.x + point.x, y: point.y, z: WISH_TREE.z + point.z, ref: 4 })
      else softChime()
    }
    g.position.copy(point)
    // face the visitors so the writing can be read
    g.rotation.set(0, FACE_YAW + Math.sin(seed * 12) * 0.35, 0)
    top.current.scale.y = 1
    bottom.current.scale.y = 1
    // a big swing when it first catches, then the breeze
    swingBoost = Math.exp(-(age - FLIGHT) * 0.9) * 0.9 * Math.sin((age - FLIGHT) * 5)
    const wind = Math.sin(t * 1.1 + seed * 13) * 0.1 + Math.sin(t * 2.7 + seed * 7) * 0.04
    top.current.rotation.x = wind + swingBoost
    top.current.rotation.z = Math.sin(t * 0.8 + seed * 5) * 0.06
    bottom.current.rotation.x = Math.sin(t * 1.1 + seed * 13 - 0.9) * 0.16 + swingBoost * 0.6
  })

  return (
    <group
      ref={group}
      userData={{ dynamic: true }}
      position={point}
      onClick={(e) => {
        if (!wish) return
        e.stopPropagation()
        setBubble((b) => !b)
      }}
    >
      <mesh material={wish ? M.gold : M.stub}>
        <sphereGeometry args={[wish ? 0.035 : 0.025, 8, 6]} />
      </mesh>
      <group ref={top}>
        <mesh geometry={halfGeoms.top} material={material} castShadow />
        <group ref={bottom} position={[0, -RIBBON_H / 2, 0]}>
          <mesh geometry={halfGeoms.bottom} material={material} castShadow />
          {wish && !wish.remote && (
            // gold tassel marks the visitor's own ribbons
            <mesh position={[0, -RIBBON_H / 2 - 0.05, 0]} material={M.gold}>
              <coneGeometry args={[0.025, 0.1, 6]} />
            </mesh>
          )}
        </group>
      </group>
      {wish && (
        <SpeechBubble
          text={bubble ? wish.bubble : null}
          position={[0, 0.25, 0]}
          onClose={() => setBubble(false)}
        />
      )}
    </group>
  )
}

export function WishTree() {
  const wishes = useStore((s) => s.wishes)
  const ribbons = useShared((s) => s.ribbons)
  // other visitors' ribbons fill the places the visitor's own leave free
  const remote = useMemo(() => {
    const places = ribbonPlaces(
      wishes.map((w) => w.slot),
      ribbons,
    )
    return ribbons.flatMap((r) => {
      const place = places.get(r.e)
      if (place === undefined) return []
      const ribbon: TiedRibbon = { at: r.at, from: r.from, bubble: r.name ? `Lời nguyện của ${r.name}` : 'Lời nguyện', remote: true }
      return [{ key: `r${r.e}`, point: placePoint(place), seed: (r.at % 997) / 97, ribbon }]
    })
  }, [wishes, ribbons])
  const [, force] = useState(0)
  // decorative ribbons left by earlier visitors, placed between the wish slots
  const decor = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const b = i % BRANCHES
        const along = Math.min(1, (Math.floor(i / BRANCHES) + 0.5) / (PER_BRANCH - 1) + 0.05)
        return { point: hangPoint(b, along), seed: i * 0.37 }
      }),
    [],
  )
  useEffect(() => {
    const id = setInterval(() => force((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])
  const branches = useMemo(() => Array.from({ length: BRANCHES }, (_, b) => branchDir(b)), [])

  return (
    <group position={WISH_TREE}>
      <mesh position={[0, 1.6, 0]} material={M.trunk} castShadow receiveShadow>
        <cylinderGeometry args={[0.26, 0.42, 3.2, 8]} />
      </mesh>
      {branches.map((b, i) => (
        <group key={i} position={[0, b.height, 0]} rotation={[0, -b.a, 0]}>
          <mesh position={[b.len / 2, b.len * 0.09, 0]} rotation={[0, 0, -Math.PI / 2 + 0.18]} material={M.trunk} castShadow>
            <cylinderGeometry args={[0.05, 0.12, b.len, 6]} />
          </mesh>
        </group>
      ))}
      <RealTree position={[0, 0, 0]} size={7.5} seed={9} />
      {decor.map((d, i) => (
        <Ribbon key={`d${i}`} point={d.point} seed={d.seed} />
      ))}
      {wishes.map((w) => (
        <Ribbon
          key={w.id}
          point={slotPoint(w.slot)}
          seed={(Number(w.id) % 997) / 97}
          wish={{ at: w.at, from: w.from, text: w.text, bubble: w.name ? `${w.text}\n— ${w.name}` : w.text }}
        />
      ))}
      {remote.map((r) => (
        <Ribbon key={r.key} point={r.point} seed={r.seed} wish={r.ribbon} />
      ))}
      {/* sign */}
      <group position={FRONT.clone().multiplyScalar(1.7)} rotation={[0, FACE_YAW, 0]}>
        <mesh position={[0, 0.55, -0.03]} material={M.darkWood} castShadow>
          <boxGeometry args={[0.08, 1.1, 0.08]} />
        </mesh>
        <Plaque text="CÂY ƯỚC NGUYỆN" position={[0, 1.15, 0.02]} width={1.3} height={0.32} />
      </group>
    </group>
  )
}
