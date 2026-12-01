// Multiplayer wire protocol, shared by the client (src/net/) and the Worker (worker/).
// Pure TypeScript with no browser or Workers APIs, so both sides can import it.
//
// Every message is a JSON object with a short type key `t`. The protocol version is checked once:
// the client sends `v` in `join`, the server answers with `v` in `welcome` (and closes on a mismatch).
// See README, "Multiplayer", for the full description.

export const PROTOCOL_VERSION = 1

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

/** A player as the server describes it in `welcome` and `j`. */
export interface NetPlayer {
  /** player id, unique within the room for the lifetime of the connection */
  i: string
  /** display name, already sanitised and made unique in the room */
  n: string
  /** look (robe colour index) */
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

// ---- client → server ----
export type ClientMessage =
  | { t: 'join'; v: number; n: string; l: number }
  /** state: position (cm precision), yaw (0.01 rad), animation, action time, sender clock (ms) */
  | { t: 's'; x: number; y: number; z: number; r: number; a: Anim; k?: number; ts: number }
  | { t: 'c'; m: string }
  /** phase 3 (lanterns, wishes, bell, incense): reserved, not handled yet */
  | { t: 'e'; k: string; d?: unknown }

// ---- server → client ----
export type ServerMessage =
  | { t: 'welcome'; v: number; id: string; room: number; n: string; p: NetPlayer[] }
  | { t: 'j'; p: NetPlayer }
  | { t: 'l'; i: string }
  | { t: 's'; i: string; x: number; y: number; z: number; r: number; a: Anim; k?: number; ts: number }
  | { t: 'c'; i: string; m: string; at: number }
  | { t: 'full'; room: number }
  | { t: 'err'; c: ErrorCode; m: string }

export type ErrorCode = 'rate' | 'long' | 'empty' | 'bad' | 'version' | 'unsupported'

/** Server error texts are shown to the user as they are, so they are Vietnamese. */
export const ERROR_TEXT: Record<ErrorCode, string> = {
  rate: 'Bạn gửi hơi nhanh, xin chậm lại một chút.',
  long: `Tin nhắn dài quá (tối đa ${CHAT_MAX} ký tự).`,
  empty: 'Tin nhắn trống.',
  bad: 'Tin nhắn không hợp lệ.',
  version: 'Phiên bản đã cũ, xin tải lại trang.',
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

/** Robe colour index from a look value (also used for ids that carry no look). */
export function lookIndex(l: unknown): number {
  const n = typeof l === 'number' && Number.isFinite(l) ? Math.floor(Math.abs(l)) : 0
  return n % LOOKS
}
