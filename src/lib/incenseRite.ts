// The incense rite ("Thắp nhang"): the visitor steps up to the burner, raises the lit sticks between joined
// palms, kneels, bows three times (vái 3 lần), stands up, reaches over the bowl and pushes the sticks into the
// ash. Pure timing and geometry shared by the local player, the other visitors (multiplayer) and the burner,
// so every client plays the same sequence and plants the sticks at the same place.
import { BURNER } from './layout'
import { INCENSE_RITE_PLANT_MS } from '../net/protocol'

/** Height of the ash surface in the burner's bowl (m above the ground). */
export const ASH_Y = 1.36
/** How deep the sticks are pushed into the ash (m). */
export const PLANT_DEPTH = 0.035
/**
 * Distance from the burner's centre to where the visitor stands for the rite (m): as close as the burner's
 * collider allows (0.7 + the visitor's 0.3), so the hands reach over the bowl's near side.
 */
export const RITE_STAND = 1.05
/** Distance from the burner's centre, towards the visitor, at which the sticks are planted (m; the ash is 0.46 wide). */
export const PLANT_RADIUS = 0.43

/** Incense stick shared by the hands and the burner: length, red handle end (m). */
export const STICK_LEN = 0.46
export const STICK_HANDLE = 0.1
/** How far the handle end reaches below the hands' grip (m). */
export const STICK_BELOW = 0.075
/** Spacing of the sticks of one bundle across the palms (m), and the fan angle between them (rad). */
export const STICK_SPACING = 0.011
export const STICK_FAN = 0.045

/** Seconds into the rite when the sticks touch the ash and are planted. */
export const RITE_PLANT = INCENSE_RITE_PLANT_MS / 1000
/** Length of the whole rite (s): the hands come back to the sides after planting. */
export const RITE_END = RITE_PLANT + 1.3

/** Key times of the rite (s). */
const T = {
  joined: 0.45, // palms joined (the sticks were lit just before)
  raised: 0.9, // incense raised before the face
  kneel0: 0.95,
  kneel1: 2.45, // kneeling
  bow0: 2.6, // three bows, BOW_LEN each
  stand0: 7.25,
  stand1: 8.55, // standing again
  reach1: 9.45, // hands over the bowl, sticks upright just above the ash
  push1: RITE_PLANT - 0.05, // sticks pushed into the ash
  return0: RITE_PLANT + 0.25,
}
const BOW_LEN = 1.5

/** Pose of the rite at one moment, applied on top of the clips by AnimatedCharacter. */
export interface RitePose {
  /** time in praying.fbx (s): 0.4 standing … 2.0 kneeling with the palms joined */
  body: number
  /** weight of the joined-palms arm pose over the clip's arms (0–1) */
  arms: number
  /** hands raised before the face (0–1) */
  raise: number
  /** hands moved over the bowl (0–1) */
  reach: number
  /** height of the sticks' lower end above the ash (m; negative: pushed in) */
  lift: number
  /** the held sticks turned upright for planting (0–1) */
  upright: number
  /** forward bend of the upper body (rad) and nod of the head (rad) */
  bend: number
  nod: number
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
/** Smooth 0→1 between a and b. */
const ease = (t: number, a: number, b: number) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}

/** Praying.fbx: standing at 0.4 s, kneeling on both knees with the hands joined at 2.0 s. */
const BODY_STAND = 0.4
const BODY_KNEEL = 2.0

/** One bow (0 → 1 → 0) at time u (s) since it began: down, a short pause, up. */
function bowCurve(u: number) {
  if (u <= 0 || u >= BOW_LEN) return 0
  return ease(u, 0, 0.55) * (1 - ease(u, 0.8, 1.35))
}

export function ritePose(t: number): RitePose {
  const kneel = ease(t, T.kneel0, T.kneel1) * (1 - ease(t, T.stand0, T.stand1))
  const body = BODY_STAND + (BODY_KNEEL - BODY_STAND) * kneel
  let bow = 0
  for (let i = 0; i < 3; i++) bow = Math.max(bow, bowCurve(t - T.bow0 - i * BOW_LEN))
  const reach = ease(t, T.stand1 + 0.05, T.reach1) * (1 - ease(t, T.return0, RITE_END - 0.05))
  const back = 1 - ease(t, T.return0, RITE_END - 0.1)
  const push = ease(t, T.reach1 + 0.05, T.push1)
  return {
    body,
    arms: ease(t, 0, T.joined) * back,
    raise: ease(t, 0.1, T.raised) * back,
    reach,
    lift: 0.06 - (0.06 + PLANT_DEPTH) * push,
    upright: ease(t, T.stand1, T.reach1),
    // a bow from the waist while kneeling, the head following; a lean over the bowl to plant
    bend: bow * 0.55 + reach * 0.62,
    nod: bow * 0.3 + reach * 0.1,
  }
}

/** Where a visitor at (x, z) stands for the rite: in front of the burner, on the line towards them. */
export function riteStand(x: number, z: number): { x: number; z: number; yaw: number } {
  let dx = x - BURNER.x
  let dz = z - BURNER.z
  const d = Math.hypot(dx, dz)
  // far away or right on top of it: the front, facing the main hall
  if (d < 0.3 || d > 3.5) {
    dx = 0
    dz = 1
  } else {
    dx /= d
    dz /= d
  }
  return { x: BURNER.x + dx * RITE_STAND, z: BURNER.z + dz * RITE_STAND, yaw: Math.atan2(-dx, -dz) }
}

/** A small number in [-1, 1) from an event id, so repeated offerings do not land on the same spot. */
function idJitter(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 500 - 1
}

/**
 * Where an offering is planted, relative to the burner's centre (x, z): on the side of the visitor standing
 * at (x, z), PLANT_RADIUS from the centre, shifted sideways a little by the event id.
 */
export function plantPoint(x: number, z: number, id: string): [number, number] {
  const s = riteStand(x, z)
  const ux = (s.x - BURNER.x) / RITE_STAND
  const uz = (s.z - BURNER.z) / RITE_STAND
  const side = idJitter(id) * 0.05
  // sideways: the visitor's left (-uz, ux)
  return [ux * PLANT_RADIUS - uz * side, uz * PLANT_RADIUS + ux * side]
}

/**
 * Stick `i` of a bundle of `n` planted at `at` (burner-local x, z): its position and its lean (rotation
 * about x and z), fanned across the planter's palms as in their hands.
 */
export function bundleStick(at: [number, number], i: number, n: number): [number, number, number, number] {
  const r = Math.hypot(at[0], at[1]) || 1
  // the planter's left, seen from the burner's centre looking out at them
  const lx = -at[1] / r
  const lz = at[0] / r
  const k = i - (n - 1) / 2
  const lean = k * STICK_FAN
  // tilt the stick's up axis towards the left by `lean`: rotation about (up x left) = (lz, 0, -lx)
  return [at[0] + lx * k * STICK_SPACING, at[1] + lz * k * STICK_SPACING, lz * lean, -lx * lean]
}
