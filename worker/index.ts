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
  CLOSE_FULL,
  CLOSE_SERVER_OLD,
  CLOSE_VERSION,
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

/**
 * Pages allowed to open a room's WebSocket (checked against the `Origin` header of the upgrade): the
 * production host, plus localhost and 127.0.0.1 on any port for development. A request without an Origin
 * (not a browser, e.g. a test script) is let through: the check only stops other web sites from embedding
 * the rooms in their pages. To allow another host, add it to ALLOWED_HOSTS.
 */
const ALLOWED_HOSTS = ['pray-pagoda.arizone-app.workers.dev']
const DEV_HOSTS = ['localhost', '127.0.0.1', '[::1]']

function originAllowed(origin: string | null): boolean {
  if (!origin) return true
  let u: URL
  try {
    u = new URL(origin)
  } catch {
    return false
  }
  if (DEV_HOSTS.includes(u.hostname)) return u.protocol === 'http:' || u.protocol === 'https:'
  return u.protocol === 'https:' && !u.port && ALLOWED_HOSTS.includes(u.hostname)
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/api/room') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'expected a WebSocket upgrade' }, 426)
      if (!originAllowed(request.headers.get('Origin'))) return json({ error: 'origin not allowed' }, 403)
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
  /** state (position) rate limit: a token bucket [tokens, last refill (ms)] */
  sb?: [number, number]
  /** a short hash of the client's IP address (CF-Connecting-IP), for the per-address socket cap */
  ip?: string
}

/** Messages per second above which a socket is closed as abusive (state is ~8 Hz). */
const FLOOD_PER_SECOND = 30
/**
 * Position updates (`s`) relayed per socket: a token bucket of STATE_BURST, refilled at STATE_PER_SECOND.
 * The client sends at most ~8 per second while moving (SEND_INTERVAL in src/net/connection.ts) plus one per
 * change of animation, so this only bites a misbehaving client; the excess is dropped silently (its position
 * is still recorded, so late joiners see where it is).
 */
const STATE_PER_SECOND = 10
const STATE_BURST = 6
/**
 * Sockets that are open but have not sent `join` yet. They do not count towards ROOM_CAPACITY (only joined
 * players do), but there may be at most this many at a time; they are closed after JOIN_TIMEOUT_MS.
 */
const MAX_PENDING = 20
/** open sockets (joined or not) per client address in one room; generous because of carrier-grade NAT */
const MAX_PER_IP = 5
const MAX_BAD = 8
/** a socket must send `join` this soon after connecting */
const JOIN_TIMEOUT_MS = 15_000
/** a joined socket that sent nothing (not even a ping) for this long is closed */
const IDLE_TIMEOUT_MS = 5 * 60_000
const SWEEP_EVERY_MS = 10_000
/**
 * The room's alarm sweeps out sockets that never joined (JOIN_SWEEP_MS after they connected) and silent
 * players (every IDLE_SWEEP_MS while anyone is connected), so that nothing depends on a client sending a
 * message. The same alarm deletes an empty room's shared items (EMPTY_KEEP_MS).
 */
const JOIN_SWEEP_MS = JOIN_TIMEOUT_MS + 1000
const IDLE_SWEEP_MS = IDLE_TIMEOUT_MS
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
/** storage key: when the last player left (ms); absent while the room has players */
const EMPTY_SINCE = 'emptySince'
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
    const now = Date.now()
    // close stale sockets first, so that they cannot keep a newcomer out
    this.sweep(now, true)
    const ip = ipHash(request.headers.get('CF-Connecting-IP'))
    let joined = 0
    let pending = 0
    let sameIp = 0
    for (const [, a] of this.open()) {
      if (a.j) joined++
      else pending++
      if (ip && a.ip === ip) sameIp++
    }
    // only joined players fill a room (join() checks again, for visitors who arrive together); the limits on
    // sockets that have not joined yet and on sockets per address keep idle connections from filling it
    if (joined >= ROOM_CAPACITY || pending >= MAX_PENDING || sameIp >= MAX_PER_IP) {
      server.accept()
      server.send(JSON.stringify({ t: 'full', room } satisfies ServerMessage))
      server.close(CLOSE_FULL, 'full')
      return new Response(null, { status: 101, webSocket: client })
    }
    this.ctx.acceptWebSocket(server)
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
    if (ip) att.ip = ip
    this.save(server, att)
    await this.schedule(now + JOIN_SWEEP_MS)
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
        const [tok, at] = att.sb ?? [STATE_BURST, now]
        const tokens = Math.min(STATE_BURST, tok + ((now - at) * STATE_PER_SECOND) / 1000)
        const relay = tokens >= 1
        att.sb = [relay ? tokens - 1 : tokens, now]
        this.save(ws, att)
        // relayed at once (no batching delay), unless over the rate limit
        if (relay) this.broadcast({ t: 's', i: att.id, ...s }, ws)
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
    if (typeof m.v !== 'number' || !(m.v >= MIN_PROTOCOL_VERSION)) {
      this.error(ws, 'version')
      return ws.close(CLOSE_VERSION, 'version')
    }
    if (m.v > PROTOCOL_VERSION) {
      // a client from a newer deploy than this server: not its fault, it retries a little later
      this.error(ws, 'server_old')
      return ws.close(CLOSE_SERVER_OLD, 'server old')
    }
    // two visitors who connected together may both have found a free place
    if (this.joined().length >= ROOM_CAPACITY) {
      this.send(ws, { t: 'full', room: att.room })
      return ws.close(CLOSE_FULL, 'full')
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
    this.ctx.storage.kv.delete(EMPTY_SINCE)
    this.ctx.waitUntil(this.schedule(now + IDLE_SWEEP_MS))
  }

  private leave(ws: WebSocket) {
    const att = this.att(ws)
    this.atts.delete(ws)
    if (!att?.j) return
    att.j = false
    // remembered on the socket, so that a second call (the close event after closeStale) does nothing
    try {
      ws.serializeAttachment(att)
    } catch {
      /* already closed */
    }
    this.broadcast({ t: 'l', i: att.id }, ws)
    this.report(att.room, ws)
    // the last one out: forget the room's shared items after a while, unless someone comes back
    const now = Date.now()
    if (!this.joined().some(([w]) => w !== ws) && SNAPSHOT_KINDS.some((k) => this.list(k, now).length)) {
      this.ctx.storage.kv.put(EMPTY_SINCE, now)
      this.ctx.waitUntil(this.schedule(now + EMPTY_KEEP_MS))
    }
  }

  /**
   * The room's one alarm, for two jobs: sweeping out stale sockets (see JOIN_SWEEP_MS) and deleting the
   * shared items of a room that has been empty for EMPTY_KEEP_MS. Each run works out when it is next needed.
   */
  async alarm() {
    const now = Date.now()
    this.sweep(now, true)
    const emptySince = this.ctx.storage.kv.get<number>(EMPTY_SINCE)
    if (this.joined().length) this.ctx.storage.kv.delete(EMPTY_SINCE)
    else if (emptySince !== undefined && now - emptySince >= EMPTY_KEEP_MS) {
      for (const k of SNAPSHOT_KINDS) this.ctx.storage.kv.delete(storageKey(k))
      this.ctx.storage.kv.delete(EMPTY_SINCE)
      this.shared = {}
    }
    await this.schedule(this.nextAlarm(now), true)
  }

  /** When the alarm is next needed (null: not at all). */
  private nextAlarm(now: number): number | null {
    let next = Infinity
    for (const [, a] of this.open()) next = Math.min(next, a.j ? now + IDLE_SWEEP_MS : Math.max(now + 1000, a.at + JOIN_SWEEP_MS))
    const emptySince = this.ctx.storage.kv.get<number>(EMPTY_SINCE)
    if (emptySince !== undefined) next = Math.min(next, Math.max(now + 1000, emptySince + EMPTY_KEEP_MS))
    return Number.isFinite(next) ? next : null
  }

  /**
   * Sets the alarm to `at` if none is set or the one set is later. `replace` (from alarm() itself) sets it
   * whatever it was, and `null` clears it.
   */
  private async schedule(at: number | null, replace = false) {
    const current = replace ? null : await this.ctx.storage.getAlarm()
    if (at === null) {
      if (replace) await this.ctx.storage.deleteAlarm()
      return
    }
    if (current === null || current > at) await this.ctx.storage.setAlarm(at)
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

  /** Sockets that are still open, joined or not (a socket being closed no longer takes a place). */
  private open(): [WebSocket, Attachment][] {
    const out: [WebSocket, Attachment][] = []
    for (const w of this.ctx.getWebSockets()) {
      if (w.readyState !== WebSocket.OPEN) continue
      const a = this.att(w)
      if (a) out.push([w, a])
    }
    return out
  }

  private joined(): [WebSocket, Attachment][] {
    return this.open().filter(([, a]) => a.j)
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

  /**
   * Closes sockets that never joined or went silent. Runs on a new connection, from the alarm and after
   * messages (at most every SWEEP_EVERY_MS unless `force`d).
   */
  private sweep(now: number, force = false) {
    if (!force && now - this.lastSweep < SWEEP_EVERY_MS) return
    this.lastSweep = now
    for (const [w, a] of this.open()) {
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0
      const last = Math.max(a.seen, ping)
      if (!a.j && now - a.at > JOIN_TIMEOUT_MS) this.closeStale(w, 4003, 'no join')
      else if (a.j && now - last > IDLE_TIMEOUT_MS) this.closeStale(w, 4002, 'idle')
    }
  }

  /** Closes a stale socket; the close handshake may never finish, so its player leaves the room now. */
  private closeStale(ws: WebSocket, code: number, reason: string) {
    this.leave(ws)
    try {
      ws.close(code, reason)
    } catch {
      /* already closed */
    }
  }

  /** Sweeps now and then and keeps the lobby's head count fresh. */
  private housekeeping(now: number) {
    this.sweep(now)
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

/**
 * A short tag of the client's IP address (a 32-bit FNV-1a hash): enough to count sockets per address within
 * one room, without keeping the address itself in the socket attachment.
 */
function ipHash(ip: string | null): string | undefined {
  if (!ip) return undefined
  let h = 0x811c9dc5
  for (let i = 0; i < ip.length; i++) h = Math.imul(h ^ ip.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}
