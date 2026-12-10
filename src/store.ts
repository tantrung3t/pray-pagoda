import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ZoneId } from './lib/zones'
import type { TimeMode } from './lib/world'
import { defaultQuality, type Quality } from './lib/quality'
import type { Grade } from './lib/grade'
import { bundleStick } from './lib/incenseRite'
import { BURN_MS, LANTERN_LIFE_MS, STICK_STAGGER_MS, WISH_SLOTS, type LanternColor } from './net/protocol'

// one incense stick burns for 20 minutes; a flower lantern drifts out of sight in ~4 minutes
export { BURN_MS, LANTERN_LIFE_MS, WISH_SLOTS, type LanternColor }
export const MAX_STICKS = 45

export interface IncenseStick {
  id: string
  litAt: number
  slot: number
  /** id of the shared event (multiplayer), so the room's copy is recognised as this visitor's own */
  eid?: string
  /** not shown before this time (ms): another visitor's stick still in their hands */
  plantAt?: number
  /**
   * where the visitor's hands planted it, relative to the burner's centre, and its lean (x, z, rotation
   * about x, about z; see bundleStick in src/lib/incenseRite.ts); without it the stick stands at its slot
   */
  at?: [number, number, number, number]
}

export interface Offering {
  id: string
  at: number
  sticks: number
  intention: string
  wish: string
}

export interface FlowerLantern {
  id: string
  at: number
  color: LanternColor
  wish: string
  /** id of the shared event (multiplayer) */
  eid?: string
}

/** Motion seed (0–1) of a flower lantern, from its id. */
export const lanternSeed = (l: FlowerLantern) => (Number(l.id) % 1000) / 1000

export interface Wish {
  id: string
  at: number
  slot: number
  text: string
  name: string
  /** where the ribbon was thrown from, relative to the tree */
  from?: [number, number, number]
  /** id of the shared event (multiplayer) */
  eid?: string
}

type Panel = null | 'incense' | 'sutra' | 'lantern' | 'wish'

interface State {
  entered: boolean
  /** the 3D scene and its assets have finished loading */
  sceneReady: boolean
  sound: boolean
  music: boolean
  quality: Quality
  grade: Grade
  timeMode: TimeMode
  /** brightness of the lamps at night, a multiplier (1 = default) */
  lampBrightness: number
  /** activity zone the player is standing in */
  nearZone: ZoneId | null
  /** whether the player character is sitting (meditating, chanting...) */
  sitting: boolean
  panel: Panel
  incense: IncenseStick[]
  offerings: Offering[]
  bellNonce: number
  lanterns: FlowerLantern[]
  wishes: Wish[]
  toast: string | null

  enter: () => void
  setSceneReady: (on: boolean) => void
  setSound: (on: boolean) => void
  setMusic: (on: boolean) => void
  setQuality: (q: Quality) => void
  setGrade: (g: Grade) => void
  setTimeMode: (m: TimeMode) => void
  setLampBrightness: (v: number) => void
  setNearZone: (z: ZoneId | null) => void
  setSitting: (on: boolean) => void
  setPanel: (p: Panel) => void
  /**
   * `avoid`: burner slots taken by other visitors' sticks (used only when no other slot is free); `plant`:
   * where the hands planted the bundle (burner-local x, z), else the sticks stand at their slots
   */
  lightIncense: (count: number, intention: string, wish: string, eid?: string, avoid?: Set<number>, plant?: [number, number]) => void
  pruneIncense: () => void
  ringBell: () => void
  releaseLantern: (color: LanternColor, wish: string, eid?: string) => FlowerLantern
  /** `avoid`: branch slots taken by other visitors' ribbons (used only when no other slot is free); returns the slot */
  hangWish: (text: string, name: string, from?: [number, number, number], eid?: string, avoid?: Set<number>) => number
  showToast: (msg: string) => void
}

let toastTimer: number | undefined

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      entered: false,
      sceneReady: false,
      sound: true,
      music: true,
      quality: defaultQuality(),
      grade: 'natural',
      timeMode: 'auto',
      lampBrightness: 1,
      nearZone: null,
      sitting: false,
      panel: null,
      incense: [],
      offerings: [],
      bellNonce: 0,
      lanterns: [],
      wishes: [],
      toast: null,

      enter: () => set({ entered: true }),
      setSceneReady: (sceneReady) => set({ sceneReady }),
      setSound: (sound) => set({ sound }),
      setMusic: (music) => set({ music }),
      setQuality: (quality) => set({ quality }),
      setGrade: (grade) => set({ grade }),
      setTimeMode: (timeMode) => set({ timeMode }),
      setLampBrightness: (v) => set({ lampBrightness: Number.isFinite(v) ? Math.min(2, Math.max(0.25, v)) : 1 }),
      setNearZone: (nearZone) => set({ nearZone }),
      setSitting: (sitting) => set({ sitting }),
      setPanel: (panel) => set({ panel }),

      lightIncense: (count, intention, wish, eid, avoid, plant) => {
        get().pruneIncense()
        const now = Date.now()
        const used = new Set(get().incense.map((s) => s.slot))
        const sticks: IncenseStick[] = []
        // free slots first, then those of other visitors' sticks (theirs move aside)
        for (const pass of [true, false]) {
          for (let slot = 0; slot < MAX_STICKS && sticks.length < count; slot++) {
            if (used.has(slot) || (pass && avoid?.has(slot))) continue
            used.add(slot)
            const stick: IncenseStick = { id: `${now}-${slot}`, litAt: now + sticks.length * STICK_STAGGER_MS, slot }
            if (eid) stick.eid = eid
            if (plant) stick.at = bundleStick(plant, sticks.length, count)
            sticks.push(stick)
          }
        }
        const offering: Offering = { id: String(now), at: now, sticks: count, intention, wish }
        set((s) => ({
          incense: [...s.incense, ...sticks],
          offerings: [offering, ...s.offerings].slice(0, 50),
        }))
      },
      pruneIncense: () => {
        const now = Date.now()
        const alive = get().incense.filter((s) => now - s.litAt < BURN_MS)
        if (alive.length !== get().incense.length) set({ incense: alive })
      },
      ringBell: () => set((s) => ({ bellNonce: s.bellNonce + 1 })),
      releaseLantern: (color, wish, eid) => {
        const now = Date.now()
        const lantern: FlowerLantern = { id: String(now), at: now, color, wish }
        if (eid) lantern.eid = eid
        set((s) => ({
          lanterns: [...s.lanterns.filter((l) => now - l.at < LANTERN_LIFE_MS), lantern].slice(-30),
        }))
        return lantern
      },
      hangWish: (text, name, from, eid, avoid) => {
        const now = Date.now()
        let slot = -1
        set((s) => {
          // take a free branch slot (preferably one no other visitor uses), or replace the oldest wish when the tree is full
          const used = new Set(s.wishes.map((w) => w.slot))
          const free = Array.from({ length: WISH_SLOTS }, (_, i) => i).filter((i) => !used.has(i))
          const best = free.filter((i) => !avoid?.has(i))
          const pick = best.length ? best : free
          if (pick.length) slot = pick[Math.floor(Math.random() * pick.length)]
          const kept = slot >= 0 ? s.wishes : s.wishes.slice(1)
          if (slot < 0) slot = s.wishes[0].slot
          const wish: Wish = { id: String(now), at: now, slot, text, name, from }
          if (eid) wish.eid = eid
          return { wishes: [...kept, wish] }
        })
        return slot
      },
      showToast: (toast) => {
        set({ toast })
        clearTimeout(toastTimer)
        toastTimer = window.setTimeout(() => set({ toast: null }), 4200)
      },
    }),
    {
      name: 'chua-ao',
      partialize: (s) => ({ sound: s.sound, music: s.music, quality: s.quality, grade: s.grade, timeMode: s.timeMode, lampBrightness: s.lampBrightness, incense: s.incense, offerings: s.offerings, lanterns: s.lanterns, wishes: s.wishes }),
    },
  ),
)

// dev-only handle for automated checks
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__store = useStore
