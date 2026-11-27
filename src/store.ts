import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { HotspotKey } from './lib/hotspots'
import type { TimeMode } from './lib/world'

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

type Panel = null | 'incense' | 'sutra'

interface State {
  entered: boolean
  sound: boolean
  music: boolean
  timeMode: TimeMode
  focus: HotspotKey
  focusNonce: number
  walkTo: [number, number, number] | null
  panel: Panel
  incense: IncenseStick[]
  offerings: Offering[]
  bellNonce: number
  toast: string | null

  enter: () => void
  setSound: (on: boolean) => void
  setMusic: (on: boolean) => void
  setTimeMode: (m: TimeMode) => void
  goTo: (k: HotspotKey) => void
  walk: (p: [number, number, number]) => void
  setPanel: (p: Panel) => void
  lightIncense: (count: number, intention: string, wish: string) => void
  pruneIncense: () => void
  ringBell: () => void
  showToast: (msg: string) => void
}

let toastTimer: number | undefined

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      entered: false,
      sound: true,
      music: true,
      timeMode: 'auto',
      focus: 'gate',
      focusNonce: 0,
      walkTo: null,
      panel: null,
      incense: [],
      offerings: [],
      bellNonce: 0,
      toast: null,

      enter: () => set({ entered: true }),
      setSound: (sound) => set({ sound }),
      setMusic: (music) => set({ music }),
      setTimeMode: (timeMode) => set({ timeMode }),
      goTo: (focus) => set((s) => ({ focus, focusNonce: s.focusNonce + 1, walkTo: null })),
      walk: (walkTo) => set({ walkTo }),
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
      showToast: (toast) => {
        set({ toast })
        clearTimeout(toastTimer)
        toastTimer = window.setTimeout(() => set({ toast: null }), 4200)
      },
    }),
    {
      name: 'chua-ao',
      partialize: (s) => ({ sound: s.sound, music: s.music, timeMode: s.timeMode, incense: s.incense, offerings: s.offerings }),
    },
  ),
)
