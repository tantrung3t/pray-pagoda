// Multiplayer wire protocol, shared by the client (src/net/) and the Worker (worker/).
// Pure TypeScript with no browser or Workers APIs, so both sides can import it.
//
// Every message is a JSON object with a short type key `t`. The protocol version is checked once:
// the client sends `v` in `join`, the server answers with `v` in `welcome` (and closes on a mismatch).
// See README, "Multiplayer", for the full description.

export const PROTOCOL_VERSION = 2
/**
 * Oldest client version the server still accepts. Version 2 only added messages (`e` events, the
 * `now`/`ev` fields of `welcome`), which a version 1 client ignores, so open v1 tabs keep working.
 */
export const MIN_PROTOCOL_VERSION = 1

/**
 * WebSocket close codes the server uses (4000–4999 are application codes). A client treats CLOSE_VERSION as
 * final (it must reload); every other close is retried.
 */
export const CLOSE_FULL = 4000
export const CLOSE_VERSION = 4001
/** the client is newer than the server: retried with the usual back-off */
export const CLOSE_SERVER_OLD = 4004

/** Players per room; the next visitor is sent on to the next room. */
export const ROOM_CAPACITY = 10
/** Rooms are `room-1` … `room-MAX_ROOMS`. */
export const MAX_ROOMS = 20
/** Largest message (bytes of UTF-8 JSON) either side accepts; bigger ones close the socket. */
export const MAX_MESSAGE_BYTES = 1024
export const NAME_MAX = 20
export const CHAT_MAX = 140
/** Chat rate limit: a token bucket of CHAT_BURST messages, refilled at one per CHAT_REFILL_MS. */
export const CHAT_BURST = 3
export const CHAT_REFILL_MS = 1000
/** Text the client sends for a ping; the server's runtime answers PONG without waking the room. */
export const PING = 'ping'
export const PONG = 'pong'

/**
 * Positions are clamped to this box. Mirrors PLAY_AREA in src/lib/navigation.ts (kept separate so the
 * Worker bundle does not pull in the client's scene layout), plus a vertical range.
 */
export const NET_AREA = { minX: -45, maxX: 45, minY: -3, maxY: 12, minZ: -23.6, maxZ: 75 }

/** Animation states a player can be in; the same names as PlayerAction in src/lib/player.ts plus walk/idle. */
export const ANIMS = ['idle', 'walk', 'pray', 'bow', 'sit', 'crouch', 'toss', 'ring'] as const
export type Anim = (typeof ANIMS)[number]

/** Number of robe colours a `look` selects from (see src/scene/RemotePlayers.tsx). */
export const LOOKS = 10

/**
 * Player models, as numbered on the wire. A look packs the robe colour and a model: look = robe colour +
 * LOOKS x model index, so 0–9 (what the oldest clients send) is the male model. Only the chibi is used now
 * (PLAYER_MODEL); the others stay listed so the indexes, and older tabs and servers, keep their meaning: an
 * older client or server maps an index it does not know to the first model.
 */
export const VISITOR_MODELS = ['male', 'female', 'chibi'] as const
export type VisitorModel = (typeof VISITOR_MODELS)[number]

/**
 * The player model every visitor now has (the male and female models were retired): always sent, and used
 * for every other visitor whatever their look says (older tabs may still send the male or female index).
 */
export const PLAYER_MODEL: VisitorModel = 'chibi'

/** The look value sent in `join` for a robe colour and a model. */
export function packLook(robe: number, model: VisitorModel): number {
  return lookIndex(robe) + LOOKS * Math.max(0, VISITOR_MODELS.indexOf(model))
}

/** The model a look selects (unknown values: the first model). */
export function lookModel(l: unknown): VisitorModel {
  const n = typeof l === 'number' && Number.isFinite(l) ? Math.floor(Math.abs(l)) : 0
  return VISITOR_MODELS[Math.floor(n / LOOKS)] ?? VISITOR_MODELS[0]
}

/** Server-side validation: a look with a known robe colour and a whitelisted model. */
export function cleanLook(l: unknown): number {
  return packLook(lookIndex(l), lookModel(l))
}

/** A player as the server describes it in `welcome` and `j`. */
export interface NetPlayer {
  /** player id, unique within the room for the lifetime of the connection */
  i: string
  /** display name, already sanitised and made unique in the room */
  n: string
  /** look: robe colour index + LOOKS x model index (see packLook) */
  l: number
  x: number
  y: number
  z: number
  /** yaw in radians */
  r: number
  a: Anim
  /** seconds since the current action started */
  k?: number
}

// ---- shared visitor actions (phase 3) ----

/** How long a flower lantern drifts before it has left the river (ms). */
export const LANTERN_LIFE_MS = 4 * 60 * 1000
/** How long one incense stick burns (ms). */
export const BURN_MS = 20 * 60 * 1000
/** Delay between the sticks of one offering being planted (ms). */
export const STICK_STAGGER_MS = 350
/**
 * Time from lighting incense ("Thắp nhang") to planting the sticks in the burner (ms): the visitor holds them
 * between joined palms meanwhile. The `incense` event is sent when the sticks are lit; clients before this
 * constant sent it when planting them (both are handled on receipt, see applyEvent in src/net/shared.ts).
 */
export const INCENSE_PLANT_MS = 3200
/**
 * The same for the incense rite (src/lib/incenseRite.ts: step up to the burner, raise the incense, kneel, bow
 * three times, stand up, push the sticks into the ash), announced by `s: 1` in the `incense` event. Clients
 * that do not know the flag plant such an offering INCENSE_PLANT_MS after it was lit.
 */
export const INCENSE_RITE_PLANT_MS = 10000
/** Ribbon slots on the wish tree. */
export const WISH_SLOTS = 36
/** Flower lantern colours, in the order of the `c` index of a lantern event. */
export const LANTERN_COLORS = ['pink', 'yellow', 'red', 'white'] as const
export type LanternColor = (typeof LANTERN_COLORS)[number]
/** Wooden-fish tempo range of the sutra chanting (beats per minute). */
export const CHANT_BPM = { min: 60, max: 160 }

/** Kinds of visitor actions that are shared with the room. */
export const EVENT_KINDS = ['lantern', 'wish', 'incense', 'bell', 'bow', 'chant'] as const
export type EventKind = (typeof EVENT_KINDS)[number]

/** Payload of each kind of event, as validated by cleanEvent(). */
export interface EventData {
  /** a flower lantern released at the landing: colour index into LANTERN_COLORS, motion seed 0–1 */
  lantern: { c: number; s: number }
  /** a ribbon tossed onto the wish tree: slot 0…WISH_SLOTS-1, thrown from (tree-local metres). No text. */
  wish: { s: number; f: [number, number, number] }
  /**
   * incense sticks lit (planted in the burner INCENSE_PLANT_MS later): how many (1–5); `s: 1` when the sender
   * plays the incense rite (planted INCENSE_RITE_PLANT_MS later, in front of where they stand)
   */
  incense: { c: number; s?: 1 }
  /** the big bell struck */
  bell: Record<string, never>
  /**
   * three prostrations at the altar: `p: 1` when the sender plays the full prostration (src/lib/prostration.ts:
   * kneel, forehead to the floor three times, the small bell before each); without it, the older standing bows
   */
  bow: { p?: 1 }
  /** sutra chanting started/changed (`on`, tempo, index of the last word knocked) or stopped */
  chant: { on: boolean; bpm: number; w: number }
}

/**
 * Per-kind rules: a token bucket of `burst` events refilled at one per `every` ms (per socket), and for
 * kinds that late joiners must see, how long the room keeps them (`keep`, ms) and how many (`cap`).
 */
export const EVENT_RULES: Record<EventKind, { every: number; burst: number; keep?: number; cap?: number }> = {
  lantern: { every: 3000, burst: 1, keep: LANTERN_LIFE_MS, cap: 40 },
  wish: { every: 5000, burst: 1, keep: 2 * 60 * 60 * 1000, cap: 60 },
  incense: { every: 5000, burst: 1, keep: BURN_MS + 5 * STICK_STAGGER_MS, cap: 30 },
  bell: { every: 2000, burst: 1 },
  bow: { every: 5000, burst: 1 },
  chant: { every: 1000, burst: 3 },
}

/** Kinds the room remembers (and sends to late joiners in `welcome`). */
export const SNAPSHOT_KINDS = ['lantern', 'wish', 'incense'] as const satisfies readonly EventKind[]
export type SnapshotKind = (typeof SNAPSHOT_KINDS)[number]

/** One shared action: kind, event id (chosen by the sender), server time (ms), sender's name, data. */
export type SharedEvent = { [K in EventKind]: { k: K; e: string; at: number; n: string; d: EventData[K] } }[EventKind]

/** Event ids are short random tokens chosen by the sender (so a reconnect can recognise its own items). */
export const EVENT_ID = /^[a-z0-9]{6,16}$/

export function newEventId(): string {
  let s = ''
  for (let i = 0; i < 10; i++) s += Math.floor(Math.random() * 36).toString(36)
  return s
}

// ---- client → server ----
export type ClientMessage =
  | { t: 'join'; v: number; n: string; l: number }
  /** state: position (cm precision), yaw (0.01 rad), animation, action time, sender clock (ms) */
  | { t: 's'; x: number; y: number; z: number; r: number; a: Anim; k?: number; ts: number }
  | { t: 'c'; m: string }
  /** a shared action (lantern, wish ribbon, bell, incense, bow, chant); `e` is the event id */
  | { [K in EventKind]: { t: 'e'; k: K; e: string; d: EventData[K] } }[EventKind]

// ---- server → client ----
export type ServerMessage =
  /** `now`: server clock (ms); `ev`: lanterns, ribbons and incense still active in the room (v2) */
  | { t: 'welcome'; v: number; id: string; room: number; n: string; p: NetPlayer[]; now?: number; ev?: SharedEvent[] }
  | { t: 'j'; p: NetPlayer }
  | { t: 'l'; i: string }
  | { t: 's'; i: string; x: number; y: number; z: number; r: number; a: Anim; k?: number; ts: number }
  | { t: 'c'; i: string; m: string; at: number }
  /** another player's action, relayed at once with the server time `at` (v2) */
  | ({ t: 'e'; i: string } & SharedEvent)
  | { t: 'full'; room: number }
  | { t: 'err'; c: ErrorCode; m: string }

/**
 * `version`: the client is older than the server accepts (it should reload); `server_old`: the client is newer
 * than the server (a deploy is still rolling out), so it should simply try again a little later.
 */
export type ErrorCode = 'rate' | 'long' | 'empty' | 'bad' | 'version' | 'server_old' | 'unsupported'

/** Server error texts are shown to the user as they are, so they are Vietnamese. */
export const ERROR_TEXT: Record<ErrorCode, string> = {
  rate: 'Bạn gửi hơi nhanh, xin chậm lại một chút.',
  long: `Tin nhắn dài quá (tối đa ${CHAT_MAX} ký tự).`,
  empty: 'Tin nhắn trống.',
  bad: 'Tin nhắn không hợp lệ.',
  version: 'Phiên bản đã cũ, xin tải lại trang.',
  server_old: 'Máy chủ đang được cập nhật, xin thử lại sau ít phút.',
  unsupported: 'Chức năng này chưa có.',
}

// control, format (except the zero-width joiner of emoji sequences) and private-use characters
const CONTROL = /(?!\u200d)[\p{Cc}\p{Cf}\p{Co}\u2028\u2029]/gu

/** Removes control/format characters, folds whitespace and trims. */
export function cleanText(s: unknown): string {
  if (typeof s !== 'string') return ''
  return s.normalize('NFC').replace(CONTROL, '').replace(/\s+/gu, ' ').trim()
}

/** Cuts a string to `max` user-perceived characters (code points), never splitting a surrogate pair. */
export function clip(s: string, max: number): string {
  const cps = Array.from(s)
  return cps.length > max ? cps.slice(0, max).join('').trim() : s
}

export const textLength = (s: string) => Array.from(s).length

/** A display name as the server will accept it: 1–20 characters, or '' when nothing usable is left. */
export function cleanName(s: unknown): string {
  return clip(cleanText(s), NAME_MAX)
}

const clampN = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback
  return Math.min(hi, Math.max(lo, n))
}
const cm = (v: number) => Math.round(v * 100) / 100

/** Validated, clamped and rounded state; null when the message is malformed. */
export function cleanState(m: Record<string, unknown>): { x: number; y: number; z: number; r: number; a: Anim; k?: number; ts: number } | null {
  if (typeof m.x !== 'number' || typeof m.z !== 'number') return null
  const a = (ANIMS as readonly string[]).includes(m.a as string) ? (m.a as Anim) : 'idle'
  let r = clampN(m.r, -1e3, 1e3, 0)
  r = Math.atan2(Math.sin(r), Math.cos(r))
  const out: { x: number; y: number; z: number; r: number; a: Anim; k?: number; ts: number } = {
    x: cm(clampN(m.x, NET_AREA.minX, NET_AREA.maxX, 0)),
    y: cm(clampN(m.y, NET_AREA.minY, NET_AREA.maxY, 0)),
    z: cm(clampN(m.z, NET_AREA.minZ, NET_AREA.maxZ, 0)),
    r: Math.round(r * 100) / 100,
    a,
    ts: Math.round(clampN(m.ts, 0, 1e13, 0)),
  }
  if (m.k !== undefined) out.k = Math.round(clampN(m.k, 0, 3600, 0) * 10) / 10
  return out
}

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

/** Validated, clamped data of an event of kind `k`; null when it is malformed. */
export function cleanEvent<K extends EventKind>(k: K, raw: unknown): EventData[K] | null
export function cleanEvent(k: EventKind, raw: unknown): EventData[EventKind] | null {
  const d = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>
  switch (k) {
    case 'lantern':
      if (!isInt(d.c, 0, LANTERN_COLORS.length - 1) || typeof d.s !== 'number' || !Number.isFinite(d.s)) return null
      return { c: d.c, s: Math.round(clampN(d.s, 0, 1, 0) * 1000) / 1000 }
    case 'wish': {
      if (!isInt(d.s, 0, WISH_SLOTS - 1)) return null
      const f = Array.isArray(d.f) && d.f.length === 3 ? d.f : [0, 1.9, 0]
      return {
        s: d.s,
        f: [cm(clampN(f[0], -12, 12, 0)), cm(clampN(f[1], 0, 4, 1.9)), cm(clampN(f[2], -12, 12, 0))],
      }
    }
    case 'incense':
      if (!isInt(d.c, 1, 5)) return null
      return d.s === 1 ? { c: d.c, s: 1 } : { c: d.c }
    case 'bell':
      return {}
    case 'bow':
      return d.p === 1 ? { p: 1 } : {}
    case 'chant':
      if (typeof d.on !== 'boolean') return null
      return { on: d.on, bpm: Math.round(clampN(d.bpm, CHANT_BPM.min, CHANT_BPM.max, 100)), w: Math.round(clampN(d.w, -1, 5000, -1)) }
  }
}

/** Robe colour index from a look value (also used for ids that carry no look). */
export function lookIndex(l: unknown): number {
  const n = typeof l === 'number' && Number.isFinite(l) ? Math.floor(Math.abs(l)) : 0
  return n % LOOKS
}
