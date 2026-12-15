// Connection to the multiplayer rooms (see README, "Multiplayer").
//
// - goOnline(name) joins room-1, or the next room when one replies `full` (up to MAX_ROOMS).
// - Lost connections are retried at once, then with growing delays (1 s, 2 s, 4 s … 30 s).
// - When the server cannot be reached the app simply stays solo; nothing else depends on the network.
// - The local player is never delayed: movement stays local and is only reported (sendState).
// - A ping every 5 s while the tab is visible measures the round trip; the server's runtime answers it
//   without waking the room, so idle rooms can still hibernate.
// - The visitor's actions (lanterns, ribbons, incense, bell, bows, chanting) are shared with sendEvent();
//   other visitors' actions are handed to ./shared.
import {
  CLOSE_VERSION,
  EVENT_RULES,
  MAX_ROOMS,
  PING,
  PONG,
  PROTOCOL_VERSION,
  cleanName,
  newEventId,
  packLook,
  PLAYER_MODEL,
  type Anim,
  type ClientMessage,
  type EventData,
  type EventKind,
  type NetPlayer,
  type ServerMessage,
} from './protocol'
import { hideBubble, pushLog, showBubble, useNet } from './store'
import { Remote, remotes } from './remotes'
import { applyEvent, applySnapshot, clearShared, markOwn, noteServerTime, playerLeft } from './shared'

const API = `${import.meta.env.BASE_URL}api/`
const PING_EVERY_MS = 5000
const BACKOFF_MS = [0, 1000, 2000, 4000, 8000, 15000, 30000]
/** give up on a connection attempt that has not been welcomed by then */
const OPEN_TIMEOUT_MS = 8000

let ws: WebSocket | null = null
let wanted = false
let room = 1
/** rooms found full in a row; when all are full, wait like after a failure */
let fullRooms = 0
let attempt = 0
let retryTimer: number | undefined
let pingTimer: number | undefined
let pingSentAt = 0
let listening = false
/** protocol version of the room's server (events need 2) */
let serverVersion = 0

const set = useNet.setState

function send(msg: ClientMessage) {
  if (ws?.readyState === WebSocket.OPEN && useNet.getState().status === 'online') ws.send(JSON.stringify(msg))
}

/** Does this server have the multiplayer API? (false on the plain Vite dev server, which answers HTML) */
export async function fetchPresence(): Promise<number | null | 'none'> {
  try {
    const r = await fetch(`${API}presence`, { cache: 'no-store' })
    // a server error: the API exists but is unreachable right now (retry later)
    if (r.status >= 500) return null
    // the page itself (SPA fallback) or a 404: this server has no multiplayer API
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return 'none'
    const j = (await r.json()) as { online?: number | null }
    const n = typeof j.online === 'number' ? j.online : null
    set({ online: n })
    return n
  } catch {
    return null
  }
}

/** Starts multiplayer with this display name; an empty name stays solo. */
export function goOnline(name: string) {
  const n = cleanName(name)
  useNet.getState().setName(n)
  if (!n) return goSolo()
  wanted = true
  room = 1
  fullRooms = 0
  attempt = 0
  listen()
  void start()
}

/** Leaves the room and stays solo. */
export function goSolo() {
  wanted = false
  clearTimeout(retryTimer)
  ws?.close(1000, 'bye')
  ws = null
  reset('solo')
}

async function start() {
  if (!wanted) return
  set({ status: 'connecting' })
  // on a server without the API (e.g. `npm run dev` without a proxy) do not even try a WebSocket
  const p = await fetchPresence()
  if (!wanted) return
  if (p === 'none') {
    set({ status: 'unavailable' })
    return
  }
  open()
}

function open() {
  if (!wanted) return
  clearTimeout(retryTimer)
  const url = new URL(`${API}room`, location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('room', String(room))
  let sock: WebSocket
  try {
    sock = new WebSocket(url)
  } catch {
    return retry()
  }
  ws = sock
  set({ status: useNet.getState().status === 'online' ? 'online' : 'connecting' })
  let welcomed = false
  let full = false
  const timeout = window.setTimeout(() => {
    if (!welcomed) sock.close()
  }, OPEN_TIMEOUT_MS)

  sock.onopen = () => {
    const s = useNet.getState()
    sock.send(JSON.stringify({ t: 'join', v: PROTOCOL_VERSION, n: s.name, l: packLook(s.look, PLAYER_MODEL) } satisfies ClientMessage))
  }
  sock.onmessage = (e) => {
    if (sock !== ws) return
    if (e.data === PONG) return onPong()
    let m: ServerMessage
    try {
      m = JSON.parse(e.data as string)
    } catch {
      return
    }
    if (m.t === 'welcome') {
      welcomed = true
      clearTimeout(timeout)
    }
    if (m.t === 'full') full = true
    // when the message arrived (the event's time stamp), not when a busy page gets round to it
    const arrival = e.timeStamp > 0 ? Math.min(Date.now(), performance.timeOrigin + e.timeStamp) : Date.now()
    handle(m, arrival)
  }
  sock.onclose = (e) => {
    clearTimeout(timeout)
    if (sock !== ws) return
    ws = null
    const wasOnline = welcomed
    reset(wanted ? 'connecting' : 'solo')
    if (!wanted) return
    if (e.code === CLOSE_VERSION) {
      // protocol version mismatch: a newer build is deployed; the update notice will offer a reload
      wanted = false
      set({ status: 'offline' })
      return
    }
    if (full) {
      // try the next room straight away; after a full round of full rooms, back off
      fullRooms++
      room = (room % MAX_ROOMS) + 1
      if (fullRooms < MAX_ROOMS) return open()
      fullRooms = 0
    }
    if (wasOnline) {
      attempt = 0
      pushLog({ id: null, name: '', text: 'Mất kết nối, đang kết nối lại…', at: Date.now() })
    }
    retry()
  }
}

function retry() {
  if (!wanted) return
  const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]
  attempt++
  if (attempt > 1) set({ status: 'offline' })
  // a little randomness so that a room's players do not all come back in the same instant
  retryTimer = window.setTimeout(() => (attempt > 2 ? void start() : open()), delay ? delay * (0.8 + Math.random() * 0.4) : 0)
}

function reset(status: 'solo' | 'connecting') {
  clearInterval(pingTimer)
  remotes.clear()
  // other visitors' lanterns, ribbons and incense stay while reconnecting (the next `welcome` replaces them)
  if (status === 'solo') clearShared()
  const bubbles = useNet.getState().bubbles
  for (const id of Object.keys(bubbles)) hideBubble(id)
  set({ status, players: {}, myId: null, myName: null, room: null, rtt: null })
}

function nameOf(id: string) {
  const s = useNet.getState()
  return id === s.myId ? (s.myName ?? s.name) : (s.players[id]?.name ?? '')
}

function addRemote(p: NetPlayer) {
  const r = new Remote()
  r.place(p)
  remotes.set(p.i, r)
}

function handle(m: ServerMessage, arrival = Date.now()) {
  switch (m.t) {
    case 'welcome': {
      attempt = 0
      fullRooms = 0
      room = m.room
      serverVersion = m.v
      remotes.clear()
      if (typeof m.now === 'number') noteServerTime(m.now, true, arrival)
      applySnapshot(Array.isArray(m.ev) ? m.ev : [])
      const players: Record<string, { id: string; name: string; look: number }> = {}
      for (const p of m.p) {
        players[p.i] = { id: p.i, name: p.n, look: p.l }
        addRemote(p)
      }
      set({ status: 'online', room: m.room, myId: m.id, myName: m.n, players })
      lastSent.force = true
      startPing()
      void fetchPresence()
      break
    }
    case 'j':
      addRemote(m.p)
      set((s) => ({ players: { ...s.players, [m.p.i]: { id: m.p.i, name: m.p.n, look: m.p.l } } }))
      pushLog({ id: null, name: m.p.n, text: `${m.p.n} vừa vào chùa`, at: Date.now() })
      break
    case 'l': {
      const name = nameOf(m.i)
      playerLeft(m.i)
      remotes.delete(m.i)
      hideBubble(m.i)
      set((s) => {
        const players = { ...s.players }
        delete players[m.i]
        return { players }
      })
      if (name) pushLog({ id: null, name, text: `${name} đã rời chùa`, at: Date.now() })
      break
    }
    case 's':
      remotes.get(m.i)?.push(m)
      break
    case 'e': {
      noteServerTime(m.at, false, arrival)
      const { t: _t, i, ...ev } = m
      applyEvent(i, ev)
      break
    }
    case 'c': {
      noteServerTime(m.at, false, arrival)
      const s = useNet.getState()
      const name = nameOf(m.i)
      if (s.muted[name]) break
      const mine = m.i === s.myId
      pushLog({ id: m.i, name, text: m.m, at: m.at, mine })
      showBubble(m.i, m.m)
      break
    }
    case 'err':
      // the server is older than this client (a deploy rolling out): the close that follows is retried
      // with the usual back-off, so there is nothing to tell the visitor
      if (m.c === 'server_old') break
      pushLog({ id: null, name: '', text: m.m, at: Date.now() })
      set({ logOpen: true })
      break
    case 'full':
      break
  }
}

// ---- ping ----

function startPing() {
  clearInterval(pingTimer)
  ping()
  pingTimer = window.setInterval(ping, PING_EVERY_MS)
}

function ping() {
  // only while the tab is visible: a hidden tab neither needs a ping nor should keep the room awake
  if (document.visibilityState !== 'visible' || ws?.readyState !== WebSocket.OPEN) return
  pingSentAt = performance.now()
  ws.send(PING)
}

function onPong() {
  if (!pingSentAt) return
  const sample = performance.now() - pingSentAt
  pingSentAt = 0
  const prev = useNet.getState().rtt
  set({ rtt: prev === null ? sample : prev * 0.7 + sample * 0.3 })
}

function listen() {
  if (listening) return
  listening = true
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !wanted) return
    // back in the tab: measure at once, or reconnect at once if the connection was dropped meanwhile
    if (ws) ping()
    else {
      attempt = 0
      clearTimeout(retryTimer)
      void start()
    }
  })
  window.addEventListener('online', () => {
    if (wanted && !ws) {
      attempt = 0
      clearTimeout(retryTimer)
      void start()
    }
  })
}

// ---- reporting the local player ----

/** Last state sent, to send only changes. */
const lastSent = { x: 0, y: 0, z: 0, r: 0, a: 'idle' as Anim, start: 0, at: 0, force: true }
/** while moving: at most this often (s) */
const SEND_INTERVAL = 0.125
/**
 * A repeat of an unchanged state, s (0 = never). WebSocket delivery is reliable and ordered, so the last
 * state always arrives; a periodic repeat would only wake the room and stop it from hibernating.
 */
const IDLE_HEARTBEAT = 0

/**
 * Reports the local player's state; call every frame. Sends only when something changed, at most every
 * 125 ms (~8 Hz) while moving; a change of animation is sent at once.
 */
export function sendState(t: number, x: number, y: number, z: number, r: number, a: Anim, actionStart: number) {
  if (useNet.getState().status !== 'online') return
  const animChanged = a !== lastSent.a || (a !== 'walk' && a !== 'idle' && actionStart !== lastSent.start)
  const moved = Math.abs(x - lastSent.x) > 0.01 || Math.abs(y - lastSent.y) > 0.01 || Math.abs(z - lastSent.z) > 0.01 || Math.abs(r - lastSent.r) > 0.01
  const since = t - lastSent.at
  if (!lastSent.force && !animChanged && !(moved && since >= SEND_INTERVAL) && !(IDLE_HEARTBEAT && since >= IDLE_HEARTBEAT)) return
  lastSent.force = false
  Object.assign(lastSent, { x, y, z, r, a, start: actionStart, at: t })
  const msg: ClientMessage = {
    t: 's',
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    z: Math.round(z * 100) / 100,
    r: Math.round(Math.atan2(Math.sin(r), Math.cos(r)) * 100) / 100,
    a,
    ts: Math.round(performance.now()),
  }
  if (a !== 'walk' && a !== 'idle') msg.k = Math.round((t - actionStart) * 10) / 10
  send(msg)
}

/** Sends a chat message; returns false when not connected. */
export function sendChat(text: string) {
  if (useNet.getState().status !== 'online') return false
  send({ t: 'c', m: text })
  return true
}

/** Rate limits per kind: the server's token buckets, applied here too so that nothing is sent in vain. */
const buckets = new Map<EventKind, [tokens: number, at: number]>()

/**
 * Shares one of the visitor's actions with the room. `e` is the event id (stored with the visitor's own
 * item, so the room's copy is recognised after a reconnect or reload). Returns false when it was not sent:
 * solo, offline, an old server, or over the rate limit (the action then stays local).
 */
export function sendEvent<K extends EventKind>(k: K, d: EventData[K], e = newEventId()): boolean {
  if (useNet.getState().status !== 'online' || serverVersion < 2) return false
  const rule = EVENT_RULES[k]
  const now = Date.now()
  const [tok, at] = buckets.get(k) ?? [rule.burst, now]
  const tokens = Math.min(rule.burst, tok + (now - at) / rule.every)
  if (tokens < 1) return false
  buckets.set(k, [tokens - 1, now])
  markOwn(e)
  send({ t: 'e', k, e, d } as ClientMessage)
  return true
}

