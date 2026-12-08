// Other visitors' actions (multiplayer phase 3): their flower lanterns, wish ribbons and incense sticks,
// the bell they strike, their prostrations and chanting. Kept apart from the main store (src/store.ts):
// nothing here is persisted or counted as the visitor's own, and it is cleared when going solo.
//
// - Items carry the sender's event id `e`; adding one twice (a reconnect's `welcome`, a repeated relay)
//   does nothing, and the visitor's own items coming back from the room are recognised by their id.
// - Times are server times mapped onto this browser's clock (Date.now() scale), so lanterns drift at the
//   same place on every screen and late joiners see them where they are now.
import { create } from 'zustand'
import {
  EVENT_RULES,
  LANTERN_COLORS,
  LANTERN_LIFE_MS,
  INCENSE_PLANT_MS,
  STICK_STAGGER_MS,
  WISH_SLOTS,
  type EventData,
  type LanternColor,
  type SharedEvent,
} from './protocol'
import { useStore, MAX_STICKS, type IncenseStick } from '../store'
import { remotes } from './remotes'
import { knockMo, ringBell, softChime, soundLog, type SoundAt } from '../lib/audio'
import { BURNER } from '../lib/layout'
import { RIVER, lanternPosition } from '../lib/river'
import { HEART_SUTRA_WORDS } from '../lib/sutras'

export interface RemoteLantern {
  e: string
  /** release time, local clock (ms) */
  at: number
  color: LanternColor
  seed: number
  name: string
}

export interface RemoteRibbon {
  e: string
  at: number
  /** the branch slot the sender's ribbon took (preferred here too when free) */
  slot: number
  /** where it was thrown from, relative to the tree */
  from: [number, number, number]
  name: string
}

export interface RemoteIncense {
  e: string
  /** when the first stick was planted, local clock (ms) */
  at: number
  count: number
  name: string
}

interface SharedState {
  lanterns: RemoteLantern[]
  ribbons: RemoteRibbon[]
  incense: RemoteIncense[]
  /** bumped when another visitor strikes the big bell */
  bellNonce: number
}

export const useShared = create<SharedState>(() => ({ lanterns: [], ribbons: [], incense: [], bellNonce: 0 }))

// ---- server clock ----

/**
 * server clock - local clock (ms). Every server time stamp arrives a little after it was taken, so each
 * sample (stamp - arrival) is at most the true offset; the largest one seen is the best estimate.
 */
let serverOffset: number | null = null

/**
 * A server time stamp just received (`welcome.now`, an event or chat `at`); `arrival` is when the message
 * arrived (local clock, ms), which can be earlier than now when the page is busy.
 */
export function noteServerTime(at: number, fresh = false, arrival = Date.now()) {
  if (typeof at !== 'number' || !Number.isFinite(at)) return
  const sample = at - arrival
  serverOffset = fresh || serverOffset === null ? sample : Math.max(serverOffset, sample)
}

/** A server time on this browser's clock. */
export const toLocalTime = (at: number) => at - (serverOffset ?? 0)

// ---- own events ----

/** ids of the events this tab sent (the persisted store remembers them across reloads) */
const sentIds = new Set<string>()

export function markOwn(e: string) {
  sentIds.add(e)
}

function isOwn(e: string) {
  if (sentIds.has(e)) return true
  const s = useStore.getState()
  return s.lanterns.some((l) => l.eid === e) || s.wishes.some((w) => w.eid === e) || s.incense.some((i) => i.eid === e)
}

// ---- items ----

const keep = (k: 'lantern' | 'wish' | 'incense') => EVENT_RULES[k].keep ?? 0
const cap = (k: 'lantern' | 'wish' | 'incense') => EVENT_RULES[k].cap ?? 0

function lanternOf(ev: SharedEvent & { k: 'lantern' }, prev?: RemoteLantern): RemoteLantern {
  return prev ?? { e: ev.e, at: toLocalTime(ev.at), color: LANTERN_COLORS[ev.d.c] ?? 'pink', seed: ev.d.s, name: ev.n }
}
function ribbonOf(ev: SharedEvent & { k: 'wish' }, prev?: RemoteRibbon): RemoteRibbon {
  return prev ?? { e: ev.e, at: toLocalTime(ev.at), slot: ev.d.s, from: ev.d.f, name: ev.n }
}
function incenseOf(ev: SharedEvent & { k: 'incense' }, prev?: RemoteIncense, delay = 0): RemoteIncense {
  return prev ?? { e: ev.e, at: toLocalTime(ev.at) + delay, count: ev.d.c, name: ev.n }
}

/**
 * Incense other visitors hold between their palms before planting it: player id -> how many sticks, and
 * until when (local clock, ms). RemotePlayers.tsx shows them in their hands.
 */
export const heldIncense = new Map<string, { count: number; until: number }>()

/** Drops items that have left the river / burnt down / expired. */
export function pruneShared() {
  const now = Date.now()
  const s = useShared.getState()
  const lanterns = s.lanterns.filter((l) => now - l.at < LANTERN_LIFE_MS)
  const ribbons = s.ribbons.filter((r) => now - r.at < keep('wish'))
  const incense = s.incense.filter((i) => now - i.at < keep('incense'))
  if (lanterns.length !== s.lanterns.length || ribbons.length !== s.ribbons.length || incense.length !== s.incense.length) {
    useShared.setState({ lanterns, ribbons, incense })
  }
}

let pruneTimer: number | undefined
function schedulePrune() {
  if (pruneTimer !== undefined) return
  pruneTimer = window.setInterval(() => {
    pruneShared()
    const s = useShared.getState()
    if (!s.lanterns.length && !s.ribbons.length && !s.incense.length) {
      clearInterval(pruneTimer)
      pruneTimer = undefined
    }
  }, 10_000)
}

/** The room's active items, from `welcome`: replaces the lists, keeping items already shown. */
export function applySnapshot(list: SharedEvent[]) {
  const s = useShared.getState()
  const byId = <T extends { e: string }>(l: T[]) => new Map(l.map((x) => [x.e, x]))
  const ls = byId(s.lanterns)
  const rs = byId(s.ribbons)
  const is = byId(s.incense)
  const lanterns: RemoteLantern[] = []
  const ribbons: RemoteRibbon[] = []
  const incense: RemoteIncense[] = []
  for (const ev of list) {
    if (!ev || typeof ev !== 'object' || isOwn(ev.e)) continue
    if (ev.k === 'lantern') lanterns.push(lanternOf(ev, ls.get(ev.e)))
    else if (ev.k === 'wish') ribbons.push(ribbonOf(ev, rs.get(ev.e)))
    else if (ev.k === 'incense') incense.push(incenseOf(ev, is.get(ev.e)))
  }
  useShared.setState({ lanterns: lanterns.slice(-cap('lantern')), ribbons: ribbons.slice(-cap('wish')), incense: incense.slice(-cap('incense')) })
  pruneShared()
  schedulePrune()
}

/** Another visitor's action, relayed by the room (player id `i`). */
export function applyEvent(i: string, ev: SharedEvent) {
  if (isOwn(ev.e)) return
  const s = useShared.getState()
  switch (ev.k) {
    case 'lantern': {
      if (s.lanterns.some((l) => l.e === ev.e)) return
      const l = lanternOf(ev)
      useShared.setState({ lanterns: [...s.lanterns, l].slice(-cap('lantern')) })
      const p = lanternPosition(0, l.seed, { x: 0, z: 0 })
      softChime({ x: p.x, y: RIVER.waterY + 0.3, z: p.z, ref: 4 })
      break
    }
    case 'wish':
      if (s.ribbons.some((r) => r.e === ev.e)) return
      // the ribbon chimes itself when it catches on the branch (WishTree.tsx)
      useShared.setState({ ribbons: [...s.ribbons, ribbonOf(ev)].slice(-cap('wish')) })
      break
    case 'incense': {
      if (s.incense.some((x) => x.e === ev.e)) return
      // sent when the sticks are lit, planted INCENSE_PLANT_MS later; older clients send it when planting,
      // well into their 'pray' action by then
      const r = remotes.get(i)
      const late = r?.anim === 'pray' && performance.now() / 1000 - r.actionStart > 1.5
      const delay = late ? 0 : INCENSE_PLANT_MS
      if (!late) heldIncense.set(i, { count: ev.d.c, until: toLocalTime(ev.at) + delay })
      useShared.setState({ incense: [...s.incense, incenseOf(ev, undefined, delay)].slice(-cap('incense')) })
      if (late) knockMo(true, { x: BURNER.x, y: 1.4, z: BURNER.z, ref: 4 })
      else setTimeout(() => knockMo(true, { x: BURNER.x, y: 1.4, z: BURNER.z, ref: 4 }), delay)
      break
    }
    case 'bell':
      // BellTower.tsx swings the striker and rings the bell where it hangs
      useShared.setState({ bellNonce: s.bellNonce + 1 })
      break
    case 'bow':
      bow(i)
      break
    case 'chant':
      chant(i, ev.d)
      break
  }
  schedulePrune()
}

/** Forgets everything (going solo). */
export function clearShared() {
  for (const id of [...chants.keys()]) stopChant(id)
  useShared.setState({ lanterns: [], ribbons: [], incense: [] })
  heldIncense.clear()
}

/** A player left the room: their chanting stops (their items stay until they expire). */
export function playerLeft(i: string) {
  stopChant(i)
}

// ---- sounds of other visitors' actions ----

/** Where a remote player stands (sounds of their own body actions come from there). */
function playerSpot(i: string, ref = 4): SoundAt | null {
  const r = remotes.get(i)
  return r ? { x: r.x, y: r.y + 1, z: r.z, ref } : null
}

/** Start times of bell sounds still ringing out, to cap how many overlap. */
const bellVoices: number[] = []
const MAX_BELL_VOICES = 3
const BELL_RING_MS = 6000

/** Rings a bell for another visitor's action, unless too many are already ringing. */
export function remoteBell(strength: number, at: SoundAt) {
  const now = performance.now()
  while (bellVoices.length && now - bellVoices[0] > BELL_RING_MS) bellVoices.shift()
  if (bellVoices.length >= MAX_BELL_VOICES) return false
  bellVoices.push(now)
  ringBell(strength, at)
  return true
}

/** Three prostrations: the small altar bell, then the wooden fish once per bow (as activities.ts). */
function bow(i: string) {
  const at = playerSpot(i)
  if (!at) return
  remoteBell(0.5, at)
  for (let n = 0; n < 3; n++) setTimeout(() => knockMo(true, playerSpot(i) ?? at), 1500 + n * 3000)
}

/** Remote chanting: the wooden fish at the chanter's tempo, one knock per word, as in SutraPanel.tsx. */
const chants = new Map<string, number>()

function stopChant(i: string) {
  clearInterval(chants.get(i))
  chants.delete(i)
}

function chant(i: string, d: EventData['chant']) {
  stopChant(i)
  if (!d.on) return
  const spot = playerSpot(i)
  if (!spot) return
  if (d.w < 0) remoteBell(0.7, spot)
  let idx = d.w
  const timer = window.setInterval(() => {
    const r = remotes.get(i)
    // stopped chanting without a word (e.g. a lost `off`): they no longer sit
    if (!r || r.anim !== 'sit') return stopChant(i)
    idx++
    const at = playerSpot(i) ?? spot
    if (idx >= HEART_SUTRA_WORDS.length) {
      stopChant(i)
      remoteBell(0.8, at)
      return
    }
    knockMo(HEART_SUTRA_WORDS[idx].wi === 0, at)
  }, 60000 / d.bpm)
  chants.set(i, timer)
}

// ---- placing other visitors' items among the visitor's own ----

/**
 * Other visitors' incense sticks in the burner: they take the slots the visitor's own sticks leave
 * free, oldest offering first (sticks that do not fit are not shown).
 */
export function remoteSticks(own: IncenseStick[], incense: RemoteIncense[]): IncenseStick[] {
  const used = new Set(own.map((s) => s.slot))
  const out: IncenseStick[] = []
  let slot = 0
  for (const x of incense) {
    for (let n = 0; n < x.count; n++) {
      while (slot < MAX_STICKS && used.has(slot)) slot++
      if (slot >= MAX_STICKS) return out
      used.add(slot)
      out.push({ id: `${x.e}-${n}`, litAt: x.at + n * STICK_STAGGER_MS, slot, plantAt: x.at })
    }
  }
  return out
}

/** Burner slots other visitors' sticks occupy (the visitor's own new sticks avoid them). */
export function remoteStickSlots() {
  return new Set(remoteSticks(useStore.getState().incense, useShared.getState().incense).map((s) => s.slot))
}

/** Extra ribbon places for other visitors' ribbons once the WISH_SLOTS slots are taken. */
export const EXTRA_RIBBON_PLACES = 30

/**
 * Other visitors' ribbons on the wish tree: each takes the slot it has on its sender's tree when that is
 * free here, otherwise the next free slot, then one of the extra places between the slots
 * (WISH_SLOTS + n). Returns event id → place.
 */
export function ribbonPlaces(ownSlots: number[], ribbons: RemoteRibbon[]): Map<string, number> {
  const used = new Set(ownSlots)
  const out = new Map<string, number>()
  const total = WISH_SLOTS + EXTRA_RIBBON_PLACES
  for (const r of ribbons) {
    let p = used.has(r.slot) ? -1 : r.slot
    for (let n = 0; p < 0 && n < total; n++) {
      const c = (r.slot + n) % total
      if (!used.has(c)) p = c
    }
    if (p < 0) continue
    used.add(p)
    out.set(r.e, p)
  }
  return out
}

/** Wish-tree slots other visitors' ribbons occupy (the visitor's own new ribbon avoids them). */
export function remoteRibbonSlots() {
  const places = ribbonPlaces(
    useStore.getState().wishes.map((w) => w.slot),
    useShared.getState().ribbons,
  )
  return new Set([...places.values()].filter((p) => p < WISH_SLOTS))
}

// dev-only handle for automated checks
if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { __shared: useShared, __soundLog: soundLog })
