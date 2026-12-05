// Multiplayer state for the UI: connection status, the other players, chat (session only).
// Kept apart from the main store (src/store.ts): only the display name, look and player model are
// persisted, under their own key; chat messages are never stored.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { CHAT_MAX, LOOKS, cleanName, isVisitorModel, type VisitorModel } from './protocol'

/**
 * - solo: no name given (or not entered yet), no connection
 * - connecting: opening a connection / looking for a room with space
 * - online: in a room
 * - offline: the server cannot be reached right now; retrying with backoff, the app works as solo
 * - unavailable: this server has no multiplayer API (e.g. plain `vite` dev server)
 */
export type NetStatus = 'solo' | 'connecting' | 'online' | 'offline' | 'unavailable'

export interface RemoteInfo {
  id: string
  name: string
  look: number
}

export interface ChatEntry {
  key: number
  /** sender id, or null for a notice (someone joined, an error...) */
  id: string | null
  name: string
  text: string
  at: number
  mine?: boolean
}

export interface Bubble {
  text: string
  until: number
  key: number
}

/** messages kept in the chat log */
export const LOG_SIZE = 30

/** How long a chat bubble stays: ~6 s, longer for longer messages. */
export const bubbleMs = (text: string) => 6000 + Math.max(0, Array.from(text).length - 40) * 60

interface NetState {
  /** display name (persisted); '' means solo */
  name: string
  /** robe colour index (persisted, chosen at random once) */
  look: number
  /** player character chosen on the start screen (persisted) */
  model: VisitorModel
  status: NetStatus
  room: number | null
  myId: string | null
  /** own name as the room knows it (may carry a "#NN" suffix) */
  myName: string | null
  players: Record<string, RemoteInfo>
  log: ChatEntry[]
  bubbles: Record<string, Bubble>
  /** names muted by this user for this session */
  muted: Record<string, true>
  /** smoothed round-trip time to the room, ms */
  rtt: number | null
  /** players in all rooms (from /api/presence), null when unknown */
  online: number | null
  chatOpen: boolean
  logOpen: boolean
  unread: number

  setName: (n: string) => void
  setModel: (m: VisitorModel) => void
  toggleMute: (name: string) => void
  setChatOpen: (on: boolean) => void
  setLogOpen: (on: boolean) => void
}

/** Player characters to choose from, with their labels (see public/characters/characters.json). */
export const MODELS: { key: VisitorModel; label: string }[] = [
  { key: 'male', label: 'Nam' },
  { key: 'female', label: 'Nữ' },
  { key: 'chibi', label: 'Chibi' },
]

let logKey = 0
export const nextKey = () => ++logKey

export const useNet = create<NetState>()(
  persist(
    (set) => ({
      name: '',
      look: Math.floor(Math.random() * LOOKS),
      model: 'male',
      status: 'solo',
      room: null,
      myId: null,
      myName: null,
      players: {},
      log: [],
      bubbles: {},
      muted: {},
      rtt: null,
      online: null,
      chatOpen: false,
      logOpen: false,
      unread: 0,

      setName: (n) => set({ name: cleanName(n) }),
      setModel: (model) => set({ model: isVisitorModel(model) ? model : 'male' }),
      toggleMute: (name) =>
        set((s) => {
          const muted = { ...s.muted }
          if (muted[name]) delete muted[name]
          else muted[name] = true
          return { muted }
        }),
      setChatOpen: (chatOpen) => set(chatOpen ? { chatOpen, logOpen: true, unread: 0 } : { chatOpen }),
      setLogOpen: (logOpen) => set(logOpen ? { logOpen, unread: 0 } : { logOpen }),
    }),
    {
      name: 'chua-ao-net',
      partialize: (s) => ({ name: s.name, look: s.look, model: s.model }),
      // older saves have no model; anything unexpected becomes the default
      merge: (saved, current) => {
        const p = (saved ?? {}) as Partial<NetState>
        return { ...current, ...p, model: isVisitorModel(p.model) ? p.model : 'male' }
      },
    },
  ),
)

/** Adds a line to the chat log (keeps the last LOG_SIZE). */
export function pushLog(e: Omit<ChatEntry, 'key'>) {
  useNet.setState((s) => ({
    log: [...s.log, { ...e, key: nextKey() }].slice(-LOG_SIZE),
    unread: s.logOpen || e.mine ? s.unread : s.unread + (e.id ? 1 : 0),
  }))
}

const bubbleTimers = new Map<string, number>()

/** Shows a chat bubble over a player's head (own id included) for bubbleMs(text). */
export function showBubble(id: string, text: string) {
  const ms = bubbleMs(text)
  useNet.setState((s) => ({ bubbles: { ...s.bubbles, [id]: { text, until: Date.now() + ms, key: nextKey() } } }))
  clearTimeout(bubbleTimers.get(id))
  bubbleTimers.set(
    id,
    window.setTimeout(() => hideBubble(id), ms),
  )
}

export function hideBubble(id: string) {
  clearTimeout(bubbleTimers.get(id))
  bubbleTimers.delete(id)
  useNet.setState((s) => {
    if (!s.bubbles[id]) return s
    const bubbles = { ...s.bubbles }
    delete bubbles[id]
    return { bubbles }
  })
}

export { CHAT_MAX }

// dev-only handle for automated checks
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__net = useNet
