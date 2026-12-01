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
| `?limits=off` | disable the lighting limits described below (A/B test) |
| `?ao=off\|half\|full` | ambient occlusion mode, overriding the quality preset (`?off=ao` also switches it off) |
| `?debug=shadow` | lit surfaces show the raw sun/moon shadow value: white lit, black shadowed, magenta NaN/Inf |
| `?debug=nanraw` | magenta where a material's lighting is NaN/Inf before any guard, cyan where the shadow lookup is |
| `?debug=nantest` | injects NaN into every lit surface without direct light; the guards must show it black, not white |
| `?debug=hot` | over-bright pixels before tone mapping: orange above 4, red above 32 (the rest dim grey) |
| `?debug=hot&hot=2` | the same with another threshold (orange above `hot`, red above 8 × `hot`) |
| `?debug=env` | lit surfaces show only their environment (sky) reflection |
| `?debug=direct` | lit surfaces show only their direct light (sun or moon, lamps) |

Every shader output passes through a guard (`src/scene/shaderSafety.ts`) that turns NaN/Inf and
negative values into 0 before the final sRGB encoding. NaN/Inf are recognised by their bit pattern
(`floatBitsToUint(x) & 0x7f800000u`), never with `isnan()` or a comparison: the Direct3D compiler
behind Chrome on Windows may optimise those away, and Direct3D's `min`/`max` return the non-NaN
operand, so `clamp(NaN, 0, max)` gives `max`, which a guard based on `isnan()` would turn into white.
The same test cleans the shadow lookup (NaN counts as shadowed), each light's colour after the shadow,
the summed reflected light, and N8AO's depth-reconstructed normals, half-resolution upsampling and
AO values (`src/scene/n8aoSafety.ts`). The encoding computes `pow(x, 1/2.4)`, which
is undefined for negative `x`: many GPUs return NaN and show it as white, while the software
renderers used in headless testing return 0. The colour grade pushes the darkest pixels slightly below
zero, which made shadows white on some machines. `window.__scanGeometry()` (development builds only)
lists meshes with invalid normals, positions or UVs.

Finite but huge values are bounded as well (`LIGHT_LIMITS` in `shaderSafety.ts`): environment
radiance reaching a surface is capped at luminance 2, a single light's specular highlight at 16, and
lighting uses a minimum roughness of 0.08. The sky copy rendered into the environment map is limited
to luminance 4, and the sun light never shines from below the horizon. Before bloom the image is capped
at luminance 32, so a single bright speck cannot bloom into a white blob.

With `?debug=hot`, `env` or `direct` the browser console offers two measurements:
`__hdrStats()` (brightest pixels of the current view before tone mapping, overall, for the sky and for
lit surfaces in shadow, with the object under the brightest shaded pixel) and `__envStats()` (radiance
range of the environment sky and of the prefiltered environment map).

Suggested order when white artifacts are reported: `?debug=nanraw` (where does a NaN appear),
`?debug=shadow`, `?shadows=basic` / `?shadows=vsm` (avoid the hardware shadow comparison),
`?ao=full` / `?ao=off`, `?env=off`, then `?debug=hot`.

The settings menu (⚙️) shows the build's commit hash and build time, and the GPU that renders the
scene, so a report can name both.

## Updates and offline use

The app is a PWA: a service worker (generated by vite-plugin-pwa / Workbox, configured in
`vite.config.ts`) keeps it working offline, and `src/lib/updates.ts` keeps it up to date.

- **Pages are network-first.** Every online load or reload fetches `index.html` from the server (after
  3 s without an answer the cached copy is used), so the first visit after a deployment already runs the
  new build. Hashed JS/CSS are precached; the last page is kept in the `pages` cache for offline use.
- **3D files carry a content hash.** Models, textures, characters and the Basis transcoder keep their file
  names in `public/`, but are requested as `file?v=<hash>` (`build/assetVersions.ts` hashes them at build
  time, `src/lib/assetUrl.ts` builds the URLs). They are cached cache-first by full URL, so a changed file
  gets a new URL and is downloaded again; superseded versions are removed from the cache.
  `characters/characters.json` is not versioned and is fetched network-first.
- **Open tabs and the installed app look for updates** when they become visible again, when the
  connection comes back and every 15 minutes. When a new build takes over (`/version.json` names a build
  other than the running one), the intro screen reloads at once; inside the scene a small notice
  "Đã có phiên bản mới" offers "Tải lại" instead, so nobody is interrupted while praying.
- **HTTP caching** is set in `public/_headers`: `index.html`, `sw.js`, the web manifest, `version.json` and
  `characters.json` are `no-cache`; the hashed files in `/assets/` are cached for a year (`immutable`).

If a device still shows an old version, either:

- open ⚙️ and choose **Cập nhật bản mới nhất** (next to the version line), or
- open the site with **`?reset=1`**, e.g. `https://<site>/?reset=1`.

Both unregister every service worker, delete all Cache Storage caches and reload from the network with a
cache-busting query, which is removed from the address bar afterwards. Saved incense, wishes and settings
(localStorage) are kept. The version line in ⚙️ shows the running build's commit and time.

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
    updates.ts         service worker registration, update checks, reset (see "Updates")
    assetUrl.ts        versioned URLs for the files in public/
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
