# Chùa An Lạc – a virtual 3D Vietnamese pagoda

A calm 3D pagoda in the browser: walk around the courtyard, light incense, ring the temple bell, chant sutras and watch the lotus pond.
Stack: **React 19 + Three.js** (React Three Fiber, drei, postprocessing) and **zustand**.

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:5173. Production build: `npm run build` (output in `dist/`).

## Deploy (Cloudflare Workers)

`wrangler.jsonc` serves `dist/` as static assets. In the Cloudflare dashboard, connect the GitHub repo with:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

## MVP features

- **3D scene**: three-entrance gate, paved courtyard, main hall with a two-tier upturned roof, Buddha statue, incense burner, bell tower, lotus pond with a stone bridge and koi, bodhi trees, bamboo, distant mountains.
- **Player character**: you are a lay visitor in a grey-blue robe. Click/tap the ground to walk there, use WASD / arrow keys, or on touch screens the virtual joystick (analog: a small push walks slowly); the third-person camera follows and can be orbited and zoomed. Collisions use the Rapier physics engine (a kinematic character controller that slides along obstacles, climbs steps and follows the ground): you cannot walk through walls, statues, trees or into water, and the main hall is entered by climbing its front steps. A quick-travel menu (🗺️) jumps to any area.
- **Contextual activities**: actions only appear when you stand next to something you can do — light incense at the burner, chant or prostrate at the altar, ring the bell, hang a wish, release a lantern at the landing, sit by the lotus pond, or talk to a monk. The character acts them out (praying with incense, bowing, sitting, kneeling, tossing the ribbon).
- **Incense**: light 1, 3 or 5 sticks with an intention and a sample prayer using today's lunar date. Sticks **burn down in real time (20 minutes)** with smoke and persist across reloads (localStorage).
- **Bell**: the wooden striker swings into the bell, the bell sways and rings.
- **Flower lanterns**: a river flows past the front of the pagoda; release a lotus lantern with a wish from the wooden landing and watch it drift downstream (it glows at night). Click a lantern to read its wish.
- **Wish tree**: write a wish on a red cloth ribbon and toss it onto a branch; it sways in the breeze and can be clicked to read again.
- **Monks (NPCs)**: a novice sweeping fallen banyan leaves with a bamboo broom (the leaves really get pushed around and keep falling), the abbot walking the courtyard with prayer beads and bowing before the main hall, and a novice reading a sutra under the old banyan tree. Click any of them for a short word.
- **Sutra chanting**: Heart Sutra (Sino-Vietnamese transliteration), words highlight in time with the wooden fish, adjustable tempo.
- **Day/night cycle**: follows the real clock or a chosen preset (dawn, day, dusk, night). Stars, moon, glowing lanterns and fireflies at night; lotus flowers open in the morning and close in the evening.
- **Lunar calendar**: lunar date, sexagenary year, full moon / new moon and festivals (Buddha's Birthday, Vu Lan...).
- **Audio**: bell, wooden fish, wind, birds by day, crickets by night, flowing water near the pond and river, and generative meditation music (zither, bamboo flute, singing bowls), all synthesized with Web Audio (no audio files).

## Rendering diagnostics

URL switches for narrowing down a rendering problem on a particular device without a new build
(they can be combined, e.g. `/?off=bloom,smaa&shadows=basic`):

| Switch | Effect |
| --- | --- |
| `?off=ao,bloom,grade,smaa,vignette` | switch off post effects (any subset) |
| `?shadows=off\|basic\|pcf\|vsm` | shadow filtering (default `pcf`) |
| `?env=off` | no sky environment lighting |
| `?normalmaps=off` | ignore all normal maps |
| `?orm=off` | ignore ambient-occlusion / roughness / metalness maps |
| `?sanitize=off` | disable the colour guards described below |
| `?debug=nan` | paint invalid pixels: NaN/Inf magenta, negative yellow, extremely bright cyan (guards off) |
| `?debug=guarded` | the same detector with the guards on (should show nothing) |

Every shader output passes through a guard (`src/scene/shaderSafety.ts`) that turns NaN/Inf and
negative values into 0 before the final sRGB encoding. The encoding computes `pow(x, 1/2.4)`, which
is undefined for negative `x`: many GPUs return NaN and show it as white, while the software
renderers used in headless testing return 0. The colour grade pushes the darkest pixels slightly below
zero, which made shadows white on some machines. `window.__scanGeometry()` (development builds only)
lists meshes with invalid normals, positions or UVs.

After a deployment the page reloads itself once when the new service worker takes over, so a test
always runs the latest build.

## Project structure

```
src/
  App.tsx              3D canvas + UI overlay
  store.ts             app state (zustand; incense and settings persisted to localStorage)
  lib/
    world.ts           per-frame environment state (time of day, sun direction)
    lunar.ts           solar → Vietnamese lunar date conversion
    audio.ts           synthesized sounds (Web Audio)
    player.ts          player state and actions
    navigation.ts      static obstacle layout and walkable area
    zones.ts           activity zones and their actions
    activities.ts      what each action does
    hotspots.ts        quick-travel places
    layout.ts          landmark positions
    sutras.ts          sutra texts
    music.ts           generative meditation music
    river.ts           river shape and lantern drift path
  scene/
    Experience.tsx     scene composition
    roof.ts, Roof.tsx  curved roof geometry
    Architecture.tsx   main hall, gate, walls, columns, lanterns
    Altar.tsx          altar, Buddha statue, candles
    IncenseBurner.tsx  incense burner + burning sticks
    Smoke.tsx          incense smoke shader
    LotusPond.tsx      water shader, lotus, lily pads, koi, bridge
    BellTower.tsx      bell tower
    River.tsx          river, landing stage, flower lanterns, water sound
    WishTree.tsx       wish tree and red cloth ribbons
    npc/               monk model and NPC behaviours (sweeper, abbot, reader, leaves)
    WaterMaterial.tsx  shared water shader
    Nature.tsx         trees, bamboo, mountains, fireflies, rocks
    Environment.tsx    sky, lighting and fog across the day
    shaderSafety.ts    global shader guards against NaN / negative colours (see below)
    CameraRig.tsx      orbit camera + fly-to
    Player.tsx         player character: input, Rapier character controller, poses, zone detection
    PhysicsWorld.tsx   Rapier colliders: ground, buildings, obstacles, water edges, NPCs
  ui/                  intro screen, HUD (context prompt, quick travel), activity panels
```

Characters can use rigged Mixamo models and animations: see [docs/CHARACTERS.md](docs/CHARACTERS.md). Without them the procedural figures are used.
