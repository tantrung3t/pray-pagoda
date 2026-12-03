// Cloudflare Worker: serves the multiplayer API next to the static site (see README, "Multiplayer").
//
// Static assets are served by Cloudflare directly (wrangler.jsonc `assets`); only /api/* runs this Worker
// (`assets.run_worker_first`).
//
//   GET /api/room?room=N   WebSocket upgrade into room N (1…MAX_ROOMS), a PagodaRoom Durable Object
//   GET /api/presence      { online } — players in all rooms, as reported to the PagodaLobby object
//
// Rooms use the WebSocket Hibernation API: an idle room is evicted from memory while its sockets stay
// open, and each player's state lives in its socket attachment. Chat is never persisted: messages are
// relayed and forgotten. Shared actions (flower lanterns, wish ribbons without their text, incense) are
// kept briefly in the room's storage so that late joiners see them (see `SNAPSHOT_KINDS`).
import { DurableObject } from 'cloudflare:workers'
import {
  CHAT_BURST,
  CHAT_MAX,
  CHAT_REFILL_MS,
  ERROR_TEXT,
  EVENT_ID,
  EVENT_KINDS,
  EVENT_RULES,
  MIN_PROTOCOL_VERSION,
  SNAPSHOT_KINDS,
  cleanEvent,
  newEventId,
  type EventKind,
  type SharedEvent,
  type SnapshotKind,
  MAX_MESSAGE_BYTES,
  MAX_ROOMS,
  PING,
  PONG,
  PROTOCOL_VERSION,
  ROOM_CAPACITY,
  cleanName,
  cleanState,
  cleanText,
  cleanLook,
  textLength,
  type Anim,
  type ErrorCode,
  type NetPlayer,
  type ServerMessage,
} from '../src/net/protocol'
import { maskProfanity } from './profanity'

export interface Env {
  ROOMS: DurableObjectNamespace<PagodaRoom>
  LOBBY: DurableObjectNamespace<PagodaLobby>
}

/**
 * Players are mostly in Vietnam: create the Durable Objects in Asia-Pacific. A location hint only
 * matters when an object is first created; afterwards it stays where it was created.
 */
const LOCATION: DurableObjectLocationHint = 'apac'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/room') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'expected a WebSocket upgrade' }, 426)
      const room = Number(url.searchParams.get('room') ?? '1')
      if (!Number.isInteger(room) || room < 1 || room > MAX_ROOMS) return json({ error: 'no such room' }, 400)
      // the room learns its number from the forwarded URL
      const forward = new URL(request.url)
      forward.search = `?room=${room}`
      return env.ROOMS.getByName(`room-${room}`, { locationHint: LOCATION }).fetch(new Request(forward, request))
    }
    if (url.pathname === '/api/presence') {
      try {
        const online = await env.LOBBY.getByName('lobby', { locationHint: LOCATION }).total()
        return json({ online })
      } catch {
        return json({ online: null })
      }
    }
    return json({ error: 'not found' }, 404)
  },
} satisfies ExportedHandler<Env>

/** Per-socket state, kept in the socket attachment so it survives hibernation (max 2 KB). */
interface Attachment {
  id: string
  room: number
  /** joined: has sent a valid `join` */
  j: boolean
  /** when the socket connected / last sent anything (ms) */
  at: number
  seen: number
  n: string
  l: number
  x: number
  y: number
  z: number
  r: number
  a: Anim
  k?: number
  ts: number
  /** chat token bucket */
  tok: number
  tokAt: number
  /** messages in the current one-second window, and its start */
  win: number
  winAt: number
  /** malformed messages so far */
  bad: number
  /** event rate limits: per kind, a token bucket [tokens, last refill (ms)] */
  eb?: Partial<Record<EventKind, [number, number]>>
}

/** Messages per second above which a socket is closed as abusive (state is ~8 Hz). */
const FLOOD_PER_SECOND = 30
const MAX_BAD = 8
/** a socket must send `join` this soon after connecting */
const JOIN_TIMEOUT_MS = 15_000
/** a joined socket that sent nothing (not even a ping) for this long is closed */
const IDLE_TIMEOUT_MS = 5 * 60_000
const SWEEP_EVERY_MS = 10_000
/** a room re-reports its head count to the lobby at least this often while it is active */
const REPORT_EVERY_MS = 5 * 60_000
/** where a player stands until its first state arrives: on the path outside the gate */
const START = { x: 0, y: 0, z: 24, r: 3.14 }
/**
 * The server accepts events a little faster than EVENT_RULES says, so that network jitter cannot drop an
 * event the client (which applies the exact rules) considered allowed.
 */
const RATE_SLACK = 0.8
/** after the last player leaves, the room's shared items are kept this long, then deleted */
const EMPTY_KEEP_MS = 20 * 60_000
const storageKey = (k: SnapshotKind) => `ev:${k}`
const isSnapshotKind = (k: EventKind): k is SnapshotKind => (SNAPSHOT_KINDS as readonly string[]).includes(k)

const utf8 = new TextEncoder()

export class PagodaRoom extends DurableObject<Env> {
  /** attachment cache; rebuilt lazily from the sockets after the object wakes from hibernation */
  private atts = new Map<WebSocket, Attachment>()
  private lastSweep = 0
  private lastReport = 0
  /**
   * Shared items late joiners must see (lanterns, ribbons, incense), per kind. A cache of the lists in
   * `ctx.storage` (SQLite-backed KV): loaded lazily, so it survives hibernation and restarts.
   */
  private shared: Partial<Record<SnapshotKind, SharedEvent[]>> = {}

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // pings are answered by the runtime without waking the object (keeps hibernation possible)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG))
  }

  async fetch(request: Request): Promise<Response> {
    const room = Number(new URL(request.url).searchParams.get('room') ?? '1')
    const pair = new WebSocketPair()
    const [client, server] = [pair[0], pair[1]]
    // count every open socket, joined or not, so two visitors arriving together cannot both take the last place
    if (this.ctx.getWebSockets().length >= ROOM_CAPACITY) {
      server.accept()
      server.send(JSON.stringify({ t: 'full', room } satisfies ServerMessage))
      server.close(4000, 'full')
      return new Response(null, { status: 101, webSocket: client })
    }
    this.ctx.acceptWebSocket(server)
    const now = Date.now()
    const att: Attachment = {
      id: crypto.randomUUID().slice(0, 8),
      room,
      j: false,
      at: now,
      seen: now,
      n: '',
      l: 0,
      ...START,
      a: 'idle',
      ts: 0,
      tok: CHAT_BURST,
      tokAt: now,
      win: 0,
      winAt: now,
      bad: 0,
    }
    this.save(server, att)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const att = this.att(ws)
    if (!att) return ws.close(1011, 'no state')
    if (typeof message !== 'string') return ws.close(1003, 'text only')
    if (message.length > MAX_MESSAGE_BYTES || (message.length * 3 > MAX_MESSAGE_BYTES && utf8.encode(message).length > MAX_MESSAGE_BYTES)) {
      return ws.close(1009, 'too big')
    }
    const now = Date.now()
    if (now - att.winAt >= 1000) {
      att.winAt = now
      att.win = 0
    }
    if (++att.win > FLOOD_PER_SECOND) return ws.close(1008, 'flood')
    att.seen = now

    let m: Record<string, unknown>
    try {
      m = JSON.parse(message)
      if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error('not an object')
    } catch {
      return this.bad(ws, att)
    }

    switch (m.t) {
      case 'join':
        this.join(ws, att, m)
        break
      case 's': {
        if (!att.j) break
        const s = cleanState(m)
        if (!s) return this.bad(ws, att)
        Object.assign(att, s)
        if (s.k === undefined) delete att.k
        this.save(ws, att)
        // relayed at once: no batching delay
        this.broadcast({ t: 's', i: att.id, ...s }, ws)
        break
      }
      case 'c': {
        if (!att.j) break
        const text = cleanText(m.m)
        if (!text) return this.error(ws, 'empty')
        if (textLength(text) > CHAT_MAX) return this.error(ws, 'long')
        // token bucket: CHAT_BURST messages at once, then one per CHAT_REFILL_MS
        att.tok = Math.min(CHAT_BURST, att.tok + (now - att.tokAt) / CHAT_REFILL_MS)
        att.tokAt = now
        if (att.tok < 1) {
          this.save(ws, att)
          return this.error(ws, 'rate')
        }
        att.tok -= 1
        this.save(ws, att)
        // to everyone, the sender included (it sees the masked text the others see)
        this.broadcast({ t: 'c', i: att.id, m: maskProfanity(text), at: now })
        break
      }
      case 'e': {
        if (!att.j) break
        const k = m.k as EventKind
        if (!(EVENT_KINDS as readonly string[]).includes(k)) return this.error(ws, 'unsupported')
        const d = cleanEvent(k, m.d)
        if (!d) return this.bad(ws, att)
        const e = typeof m.e === 'string' && EVENT_ID.test(m.e) ? m.e : newEventId()
        // a repeat of an item the room already has (e.g. sent again after a reconnect): nothing to do
        if (isSnapshotKind(k) && this.list(k, now).some((x) => x.e === e)) break
        // rate limit per socket and kind; excess events are dropped silently (the client applies the
        // same rules, so this only happens to a misbehaving client)
        const rule = EVENT_RULES[k]
        const every = rule.every * RATE_SLACK
        const buckets = (att.eb ??= {})
        const [tok, at] = buckets[k] ?? [rule.burst, now]
        const tokens = Math.min(rule.burst, tok + (now - at) / every)
        if (tokens < 1) {
          buckets[k] = [tokens, now]
          this.save(ws, att)
          break
        }
        buckets[k] = [tokens - 1, now]
        this.save(ws, att)
        const ev = { k, e, at: now, n: att.n, d } as SharedEvent
        if (isSnapshotKind(k)) this.remember(k, ev, now)
        // relayed at once, with the server time, to everyone but the sender
        this.broadcast({ t: 'e', i: att.id, ...ev }, ws)
        break
      }
      default:
        return this.bad(ws, att)
    }

    this.housekeeping(now)
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    this.leave(ws)
    try {
      ws.close(code, reason)
    } catch {
      /* already closed */
    }
  }

  async webSocketError(ws: WebSocket) {
    this.leave(ws)
  }

  // ---------------------------------------------------------------------------------------------

  private join(ws: WebSocket, att: Attachment, m: Record<string, unknown>) {
    if (att.j) return
    if (typeof m.v !== 'number' || m.v < MIN_PROTOCOL_VERSION || m.v > PROTOCOL_VERSION) {
      this.error(ws, 'version')
      return ws.close(4001, 'version')
    }
    const base = maskProfanity(cleanName(m.n)) || 'Phật tử'
    att.n = this.uniqueName(base, ws)
    att.l = cleanLook(m.l)
    att.j = true
    this.save(ws, att)
    const others = this.joined().filter(([w]) => w !== ws)
    const now = Date.now()
    this.send(ws, {
      t: 'welcome',
      v: PROTOCOL_VERSION,
      id: att.id,
      room: att.room,
      n: att.n,
      p: others.map(([, a]) => player(a)),
      now,
      ev: SNAPSHOT_KINDS.flatMap((k) => this.list(k, now)),
    })
    this.broadcast({ t: 'j', p: player(att) }, ws)
    this.report(att.room)
  }

  private leave(ws: WebSocket) {
    const att = this.att(ws)
    this.atts.delete(ws)
    if (!att?.j) return
    att.j = false
    this.broadcast({ t: 'l', i: att.id }, ws)
    this.report(att.room, ws)
    // the last one out: forget the room's shared items after a while, unless someone comes back
    if (!this.joined().some(([w]) => w !== ws) && SNAPSHOT_KINDS.some((k) => this.list(k, Date.now()).length)) {
      this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now() + EMPTY_KEEP_MS))
    }
  }

  async alarm() {
    if (this.joined().length) return
    for (const k of SNAPSHOT_KINDS) this.ctx.storage.kv.delete(storageKey(k))
    this.shared = {}
  }

  /** The room's active items of kind `k` (expired ones pruned; loaded from storage after a wake-up). */
  private list(k: SnapshotKind, now: number): SharedEvent[] {
    let l = this.shared[k]
    if (!l) {
      try {
        l = this.ctx.storage.kv.get<SharedEvent[]>(storageKey(k)) ?? []
      } catch {
        l = []
      }
      if (!Array.isArray(l)) l = []
    }
    const keep = EVENT_RULES[k].keep ?? 0
    l = l.filter((e) => now - e.at < keep)
    this.shared[k] = l
    return l
  }

  /** Adds an item to the room's list of kind `k` (capped) and stores it: one storage write per event. */
  private remember(k: SnapshotKind, ev: SharedEvent, now: number) {
    const next = [...this.list(k, now), ev].slice(-(EVENT_RULES[k].cap ?? 0))
    this.shared[k] = next
    this.ctx.storage.kv.put(storageKey(k), next)
  }

  /** "Lan" → "Lan #42" when another player in the room is already called "Lan" (case-insensitive). */
  private uniqueName(base: string, self: WebSocket) {
    const taken = new Set(this.joined().filter(([w]) => w !== self).map(([, a]) => a.n.toLocaleLowerCase('vi')))
    if (!taken.has(base.toLocaleLowerCase('vi'))) return base
    for (let i = 0; i < 200; i++) {
      const n = `${base} #${10 + Math.floor(Math.random() * 90)}`
      if (!taken.has(n.toLocaleLowerCase('vi'))) return n
    }
    return `${base} #${crypto.randomUUID().slice(0, 4)}`
  }

  private att(ws: WebSocket): Attachment | null {
    let a = this.atts.get(ws)
    if (!a) {
      a = (ws.deserializeAttachment() as Attachment | null) ?? undefined
      if (a) this.atts.set(ws, a)
    }
    return a ?? null
  }

  private save(ws: WebSocket, att: Attachment) {
    this.atts.set(ws, att)
    ws.serializeAttachment(att)
  }

  private joined(): [WebSocket, Attachment][] {
    const out: [WebSocket, Attachment][] = []
    for (const w of this.ctx.getWebSockets()) {
      const a = this.att(w)
      if (a?.j) out.push([w, a])
    }
    return out
  }

  private send(ws: WebSocket, msg: ServerMessage) {
    try {
      ws.send(JSON.stringify(msg))
    } catch {
      /* socket is closing */
    }
  }

  private broadcast(msg: ServerMessage, except?: WebSocket) {
    const data = JSON.stringify(msg)
    for (const [w] of this.joined()) {
      if (w === except) continue
      try {
        w.send(data)
      } catch {
        /* socket is closing */
      }
    }
  }

  private error(ws: WebSocket, c: ErrorCode) {
    this.send(ws, { t: 'err', c, m: ERROR_TEXT[c] })
  }

  private bad(ws: WebSocket, att: Attachment) {
    att.bad++
    this.save(ws, att)
    if (att.bad > MAX_BAD) return ws.close(1008, 'malformed')
    this.error(ws, 'bad')
  }

  /** Closes sockets that never joined or went silent, and keeps the lobby's head count fresh. */
  private housekeeping(now: number) {
    if (now - this.lastSweep >= SWEEP_EVERY_MS) {
      this.lastSweep = now
      for (const w of this.ctx.getWebSockets()) {
        const a = this.att(w)
        if (!a) continue
        const ping = this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0
        const last = Math.max(a.seen, ping)
        if (!a.j && now - a.at > JOIN_TIMEOUT_MS) w.close(4003, 'no join')
        else if (a.j && now - last > IDLE_TIMEOUT_MS) w.close(4002, 'idle')
      }
    }
    if (now - this.lastReport >= REPORT_EVERY_MS) {
      const a = this.joined()[0]?.[1]
      if (a) this.report(a.room)
    }
  }

  /** Tells the lobby how many players this room has (for the count on the start screen). */
  private report(room: number, leaving?: WebSocket) {
    this.lastReport = Date.now()
    const count = this.joined().filter(([w]) => w !== leaving).length
    this.ctx.waitUntil(
      this.env.LOBBY.getByName('lobby', { locationHint: LOCATION })
        .report(room, count)
        .catch(() => {}),
    )
  }
}

function player(a: Attachment): NetPlayer {
  const p: NetPlayer = { i: a.id, n: a.n, l: a.l, x: a.x, y: a.y, z: a.z, r: a.r, a: a.a }
  if (a.k !== undefined) p.k = a.k
  return p
}

/** Entries older than this no longer count (a room that was reset without saying goodbye). */
const REPORT_TTL_MS = 15 * 60_000

/** Head count per room, for "N người đang ở trong chùa". Only counts are stored, never names or messages. */
export class PagodaLobby extends DurableObject<Env> {
  report(room: number, count: number) {
    if (!Number.isInteger(room) || room < 1 || room > MAX_ROOMS) return
    const key = `room-${room}`
    if (count > 0) this.ctx.storage.kv.put(key, { c: Math.min(ROOM_CAPACITY, Math.max(0, count)), at: Date.now() })
    else this.ctx.storage.kv.delete(key)
  }

  total(): number {
    const now = Date.now()
    let sum = 0
    for (const [key, v] of this.ctx.storage.kv.list<{ c: number; at: number }>({ prefix: 'room-' })) {
      if (now - v.at < REPORT_TTL_MS) sum += v.c
      else this.ctx.storage.kv.delete(key)
    }
    return sum
  }
}
