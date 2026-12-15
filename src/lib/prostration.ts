// The prostration before the Buddha ("Lạy Phật"): the visitor stands on the bowing cushion in the main hall,
// faces the main statue, joins the palms and raises them to the forehead, kneels, prostrates three times
// (forehead and both hands to the floor, "ngũ thể đầu địa"), stands up and ends with a small bow. Pure timing
// and geometry shared by the local player, the other visitors (multiplayer) and the sounds, so every client
// plays the same sequence.
import { HALL } from './layout'
import { BOW_CUSHION_PLACE, CUSHION_PROFILE } from './hallLayout'

/** The main Buddha statue on the back altar, world (x, z): the hall's altar at z -15.2, the statue 0.5 m behind its front. */
export const MAIN_BUDDHA = { x: HALL.x, z: HALL.z - 3.7 }
/**
 * The bowing cushion in front of the bowing spot (BOW_SPOT in hallLayout.ts), as HallFurnishings.tsx places
 * it: centre (world x, z), radius and height of its top above the hall floor at the centre (m). The knees and
 * the forehead rest on it.
 */
const BOW_CUSHION = {
  x: BOW_CUSHION_PLACE.x,
  z: BOW_CUSHION_PLACE.z,
  r: Math.max(...CUSHION_PROFILE.map(([r]) => r)) * BOW_CUSHION_PLACE.scaleXZ,
  top: BOW_CUSHION_PLACE.y + Math.max(...CUSHION_PROFILE.map(([, y]) => y)) * BOW_CUSHION_PLACE.scaleY,
}

/** Yaw (0 = +z) from (x, z) towards (tx, tz). */
export const yawTowards = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)

/** Length of the whole sequence (s). */
export const PROSTRATION_END = 15

/** Key times (s). */
const T = {
  joined: 0.6, // palms joined before the chest (the visitor finishes turning to the statue meanwhile)
  raised: 1.2, // joined palms raised to the forehead
  lowered: 1.9, // and back before the chest
  kneel0: 1.7,
  kneel1: 3.2, // kneeling on the cushion
  bow0: 3.4, // three prostrations, BOW_LEN each
  stand0: 11.9,
  stand1: 13.3, // standing again
  final0: 13.35, // a small closing bow
  final1: 14.3,
  release: 14.4, // the hands go back to the sides
}
const BOW_LEN = 2.8

/** When each prostration begins (s): the small bell (chuông gia trì) is struck then. */
export const PROSTRATION_BELLS = [0, 1, 2].map((i) => T.bow0 + i * BOW_LEN)

/** Pose of the sequence at one moment, applied on top of the clips by AnimatedCharacter (see prostrationRig.ts). */
export interface ProstrationPose {
  /** time in praying.fbx (s): 0.4 standing … 2.0 kneeling */
  body: number
  /** weight of the joined-palms arm pose over the clip's arms (0–1) */
  arms: number
  /** joined palms raised to the forehead (0–1) */
  raise: number
  /** depth of the prostration (0–1): sitting back towards the heels, the back bent forward, forehead to the floor */
  down: number
  /** hands on the floor beside the head, palms down (0–1) */
  hands: number
  /** forward bend of the upper body (rad) and nod of the head (rad), for the closing bow */
  bend: number
  nod: number
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
/** Smooth 0→1 between a and b. */
const ease = (t: number, a: number, b: number) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}

/** Praying.fbx: standing at 0.4 s, kneeling on both knees at 2.0 s (as the incense rite). */
const BODY_STAND = 0.4
const BODY_KNEEL = 2.0

/** One prostration at time u (s) since it began: palms to the forehead, down, a still moment, up. */
function oneBow(u: number) {
  if (u <= 0 || u >= BOW_LEN) return { raise: 0, down: 0, hands: 0 }
  const down = ease(u, 0.45, 1.35) * (1 - ease(u, 1.9, 2.6))
  const hands = ease(u, 0.6, 1.25) * (1 - ease(u, 1.9, 2.45))
  // the joined palms touch the forehead, then part as the hands go down
  const raise = ease(u, 0, 0.45) * (1 - ease(u, 0.5, 0.95))
  return { raise, down, hands }
}

export function prostrationPose(t: number): ProstrationPose {
  const kneel = ease(t, T.kneel0, T.kneel1) * (1 - ease(t, T.stand0, T.stand1))
  let raise = ease(t, T.joined, T.raised) * (1 - ease(t, T.raised + 0.2, T.lowered))
  let down = 0
  let hands = 0
  for (let i = 0; i < 3; i++) {
    const b = oneBow(t - T.bow0 - i * BOW_LEN)
    raise = Math.max(raise, b.raise)
    down = Math.max(down, b.down)
    hands = Math.max(hands, b.hands)
  }
  const fin = ease(t, T.final0, T.final0 + 0.4) * (1 - ease(t, T.final0 + 0.55, T.final1))
  return {
    body: BODY_STAND + (BODY_KNEEL - BODY_STAND) * kneel,
    arms: ease(t, 0.05, T.joined) * (1 - ease(t, T.release, PROSTRATION_END - 0.05)),
    raise,
    down,
    hands,
    bend: fin * 0.42,
    nod: fin * 0.25,
  }
}

/** A pose scaled towards the plain clip by `w` (0: none of it), to fade it out when the visitor walks off mid-way. */
export function fadePose(p: ProstrationPose, w: number): ProstrationPose {
  return { body: p.body, arms: p.arms * w, raise: p.raise * w, down: p.down * w, hands: p.hands * w, bend: p.bend * w, nod: p.nod * w }
}

/**
 * Height of the surface (m above the floor the visitor stands on) at world (x, z): the cushion's top
 * where it lies (a flattened dome), else the floor. Used for the knees, the forehead and the hands.
 */
export function surfaceAt(x: number, z: number) {
  const d = Math.hypot(x - BOW_CUSHION.x, z - BOW_CUSHION.z) / BOW_CUSHION.r
  if (d >= 1) return 0
  // the cushion's lathe profile, roughly: flat on top, rounded towards the rim
  return BOW_CUSHION.top * Math.sqrt(1 - d * d * d * d)
}
