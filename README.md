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
- **Navigation**: drag to orbit, scroll/pinch to zoom, click the ground to walk there; hotspot buttons fly the camera to each area.
- **Incense**: light 1, 3 or 5 sticks with an intention and a sample prayer using today's lunar date. Sticks **burn down in real time (20 minutes)** with smoke and persist across reloads (localStorage).
- **Bell**: the wooden striker swings into the bell, the bell sways and rings.
- **Sutra chanting**: Heart Sutra (Sino-Vietnamese transliteration), words highlight in time with the wooden fish, adjustable tempo.
- **Day/night cycle**: follows the real clock or a chosen preset (dawn, day, dusk, night). Stars, moon, glowing lanterns and fireflies at night; lotus flowers open in the morning and close in the evening.
- **Lunar calendar**: lunar date, sexagenary year, full moon / new moon and festivals (Buddha's Birthday, Vu Lan...).
- **Audio**: bell, wooden fish, wind, birds by day and crickets by night, all synthesized with Web Audio (no audio files).

## Project structure

```
src/
  App.tsx              3D canvas + UI overlay
  store.ts             app state (zustand; incense and settings persisted to localStorage)
  lib/
    world.ts           per-frame environment state (time of day, sun direction)
    lunar.ts           solar → Vietnamese lunar date conversion
    audio.ts           synthesized sounds (Web Audio)
    hotspots.ts        points of interest and camera positions
    sutras.ts          sutra texts
  scene/
    Experience.tsx     scene composition
    roof.ts, Roof.tsx  curved roof geometry
    Architecture.tsx   main hall, gate, walls, columns, lanterns
    Altar.tsx          altar, Buddha statue, candles
    IncenseBurner.tsx  incense burner + burning sticks
    Smoke.tsx          incense smoke shader
    LotusPond.tsx      water shader, lotus, lily pads, koi, bridge
    BellTower.tsx      bell tower
    Nature.tsx         trees, bamboo, mountains, fireflies, rocks
    Environment.tsx    sky, lighting and fog across the day
    CameraRig.tsx      orbit camera + fly-to
  ui/                  intro screen, HUD, incense and sutra panels
```

All models are currently procedural geometry; the next step is replacing them with `.glb` models made in Blender.
