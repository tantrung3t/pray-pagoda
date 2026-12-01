import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ZoneId } from './lib/zones'
import type { TimeMode } from './lib/world'
import { defaultQuality, type Quality } from './lib/quality'
import type { Grade } from './lib/grade'

export const BURN_MS = 20 * 60 * 1000 // one incense stick burns for 20 minutes
export const MAX_STICKS = 45

export interface IncenseStick {
  id: string
  litAt: number
  slot: number
}

export interface Offering {
  id: string
  at: number
  sticks: number
  intention: string
  wish: string
}

export const LANTERN_LIFE_MS = 4 * 60 * 1000 // a flower lantern drifts out of sight in ~4 minutes
export const WISH_SLOTS = 36

export type LanternColor = 'pink' | 'yellow' | 'red' | 'white'

export interface FlowerLantern {
  id: string
  at: number
  color: LanternColor
  wish: string
}

export interface Wish {
  id: string
  at: number
  slot: number
  text: string
  name: string
  /** where the ribbon was thrown from, relative to the tree */
  from?: [number, number, number]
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
  lightIncense: (count: number, intention: string, wish: string) => void
  pruneIncense: () => void
  ringBell: () => void
  releaseLantern: (color: LanternColor, wish: string) => void
  hangWish: (text: string, name: string, from?: [number, number, number]) => void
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

      lightIncense: (count, intention, wish) => {
        get().pruneIncense()
        const now = Date.now()
        const used = new Set(get().incense.map((s) => s.slot))
        const sticks: IncenseStick[] = []
        for (let slot = 0; slot < MAX_STICKS && sticks.length < count; slot++) {
          if (!used.has(slot)) sticks.push({ id: `${now}-${slot}`, litAt: now + sticks.length * 350, slot })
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
      releaseLantern: (color, wish) => {
        const now = Date.now()
        set((s) => ({
          lanterns: [...s.lanterns.filter((l) => now - l.at < LANTERN_LIFE_MS), { id: String(now), at: now, color, wish }].slice(-30),
        }))
      },
      hangWish: (text, name, from) => {
        const now = Date.now()
        set((s) => {
          // take a free branch slot, or replace the oldest wish when the tree is full
          const used = new Set(s.wishes.map((w) => w.slot))
          let slot = -1
          const free = Array.from({ length: WISH_SLOTS }, (_, i) => i).filter((i) => !used.has(i))
          if (free.length) slot = free[Math.floor(Math.random() * free.length)]
          const kept = slot >= 0 ? s.wishes : s.wishes.slice(1)
          if (slot < 0) slot = s.wishes[0].slot
          return { wishes: [...kept, { id: String(now), at: now, slot, text, name, from }] }
        })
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
