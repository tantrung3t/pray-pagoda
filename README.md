# Chùa An Lạc – a virtual 3D Vietnamese pagoda

A calm 3D pagoda in the browser: walk around the courtyard, light incense, ring the temple bell, chant sutras and watch the lotus pond.
Stack: **React 19 + Three.js** (React Three Fiber, drei, postprocessing) and **zustand**.

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:5173. Production build: `npm run build` (output in `dist/`).
`npm run typecheck` checks the app and the Worker.

`npm run dev` has no multiplayer API: the app runs solo, exactly as without a network. To try
multiplayer locally see "Multiplayer" below.

## Deploy (Cloudflare Workers)

`wrangler.jsonc` serves `dist/` as static assets and runs a small Worker (`worker/index.ts`) for the
multiplayer API under `/api/*`. In the Cloudflare dashboard, the GitHub repo is connected with:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Nothing has to change in the dashboard for multiplayer: `npx wrangler deploy` bundles `worker/index.ts`
(the `main` entry) together with the assets, creates the Durable Object classes from the `migrations` in
`wrangler.jsonc` on the first deploy, and binds them. Both classes are SQLite-backed, the only kind the
Workers Free plan offers. `wrangler` is a devDependency, so `npx wrangler deploy` uses the pinned version.

## MVP features

- **3D scene**: three-entrance gate, paved courtyard, main hall with a two-tier upturned roof, Buddha statue, incense burner, bell tower, lotus pond with a stone bridge and koi, bodhi trees, bamboo, distant mountains.
- **Player character**: you are a chibi lay visitor (a stylised figure with a big round head in a brown *áo tràng*, made for the project, toon-shaded, animated with Mixamo clips; see [docs/CHARACTERS.md](docs/CHARACTERS.md)). Click/tap the ground to walk there, use WASD / arrow keys, or on touch screens the virtual joystick (analog: a small push walks slowly); the third-person camera follows and can be orbited and zoomed. Collisions use the Rapier physics engine (a kinematic character controller that slides along obstacles, climbs steps and follows the ground): you cannot walk through walls, statues, trees or into water, and the main hall is entered by climbing its front steps. A quick-travel menu (🗺️) jumps to any area.
- **Contextual activities**: actions only appear when you stand next to something you can do — light incense at the burner, chant or prostrate at the altar, ring the bell, hang a wish, release a lantern at the landing, sit by the lotus pond, or talk to a monk. The character acts them out (praying with incense, bowing, sitting, kneeling, tossing the ribbon).
- **Incense**: light 1, 3 or 5 sticks with an intention and a sample prayer using today's lunar date. Sticks **burn down in real time (20 minutes)** with smoke and persist across reloads (localStorage).
- **Bell**: the wooden striker swings into the bell, the bell sways and rings.
- **Flower lanterns**: a river flows past the front of the pagoda; release a lotus lantern with a wish from the wooden landing and watch it drift downstream (it glows at night). Click a lantern to read its wish.
- **Wish tree**: write a wish on a red cloth ribbon and toss it onto a branch; it sways in the breeze and can be clicked to read again.
- **Monks (NPCs)**: a novice sweeping fallen banyan leaves with a bamboo broom (the leaves really get pushed around and keep falling), the abbot walking the courtyard with prayer beads and bowing before the main hall, and a novice reading a sutra under the old banyan tree. Click any of them for a short word.
- **Sutra chanting**: Heart Sutra (Sino-Vietnamese transliteration), words highlight in time with the wooden fish, adjustable tempo.
- **Day/night cycle**: follows the real clock or a chosen preset (dawn, day, dusk, night). Stars, moon, glowing lanterns and fireflies at night; lotus flowers open in the morning and close in the evening.
- **Night lighting**: the lamps are lit from dusk. Warm point lights (8 on high quality, 4 on medium, 3 on low; never shadow-casting) are shared by the lamps nearest the view and fade between them, so the light count, and with it every shader, stays fixed; every lamp also paints a soft pool of light on the ground at no lighting cost. Cool moonlight fills the rest. The lamp brightness can be adjusted in ⚙️ ("Độ sáng đèn").
- **Lunar calendar**: lunar date, sexagenary year, full moon / new moon and festivals (Buddha's Birthday, Vu Lan...).
- **Audio**: bell, wooden fish, wind, birds by day, crickets by night, flowing water near the pond and river, and generative meditation music (zither, bamboo flute, singing bowls), all synthesized with Web Audio (no audio files).

## Multiplayer (presence, chat and shared actions)

Visitors who enter a name on the start screen ("Tên của bạn") see each other walk around the pagoda,
can chat, and see and hear each other's actions: flower lanterns on the river, wish ribbons on the tree,
incense in the burner, the bell, prostrations and chanting (see "Shared actions" below). There are no accounts or passwords, and **no chat history is stored anywhere**: the server
relays each message and forgets it, and a client only shows what it received while online. Leaving the
name empty means **solo mode** (no connection at all), as before.

### Architecture

```
browser ──WebSocket /api/room?room=N──▶ Worker (worker/index.ts) ──▶ Durable Object PagodaRoom "room-N"
        ──GET /api/presence─────────▶ Worker ──▶ Durable Object PagodaLobby "lobby" (head counts only)
```

- **Static assets** are served by Cloudflare as before. `assets.run_worker_first: ["/api/*"]` sends only
  `/api/*` to the Worker; every other path is served from `dist/` with the SPA fallback.
- **Rooms** are Durable Objects named `room-1` … `room-20`, up to 10 players each. The client tries
  `room-1`; a full room accepts the socket, answers `{"t":"full"}` and closes it (code 4000), and the client
  goes straight on to the next room. Room numbers are chosen by the client, so no lobby round trip is
  needed to join. Only players who have joined fill a room; see "Limits and validation" for the caps on
  sockets that have not joined yet.
- **Origin check**: the Worker refuses (403) a WebSocket upgrade whose `Origin` header is not the production
  host (`pray-pagoda.arizone-app.workers.dev`), or `localhost` / `127.0.0.1` on any port. Requests without
  an `Origin` (scripts, not browsers) are let through. Add hosts to `ALLOWED_HOSTS` in `worker/index.ts`.
- **WebSocket Hibernation API**: `ctx.acceptWebSocket`, `webSocketMessage`, `webSocketClose`. Each
  player's state (name, look, position, animation, rate-limit counters) lives in its socket attachment
  (`serializeAttachment` / `deserializeAttachment`), so an idle room can be evicted from memory while its
  sockets stay open. Chat and positions are never written to storage; the only thing a room stores is
  its short list of active lanterns, ribbons and incense (see "Shared actions").
- **Location**: the players are mostly in Vietnam, so every object is created with
  `env.ROOMS.getByName(name, { locationHint: 'apac' })` (`getByName` is `idFromName` + `get`, see
  `DurableObjectNamespaceGetDurableObjectOptions` in `@cloudflare/workers-types`; valid hints are `wnam`,
  `enam`, `sam`, `weur`, `eeur`, `apac`, `apac-ne`, `apac-se`, `oc`, `afr`, `me`). A hint only applies when an
  object is first created; an existing object stays where it is.
- **Ping**: every 5 s, only while the tab is visible, the client sends the text `ping`. The room has
  `setWebSocketAutoResponse(ping → pong)`, so Cloudflare answers without waking the object (an idle room
  keeps hibernating). The round trip is shown next to the head count, e.g. "• 3 người · 45 ms".
- **Alarm**: each room has one Durable Object alarm with two jobs. It closes sockets that never sent `join`
  (15 s after they connected) and silent players (checked every 5 minutes while anyone is connected), so
  the sweep never depends on a client sending a message; and it deletes an empty room's shared items (see
  "Storage" below). Each run works out when it is next needed; a room with no sockets and nothing to
  delete has no alarm.
- **PagodaLobby** keeps one number per room (written when someone joins or leaves, and every 5 minutes while
  a room is active) for "Đang có N người trong chùa" on the start screen (`GET /api/presence`). Entries older
  than 15 minutes are ignored, so the count can be a little low when everyone in a room has been idle a
  long time.

### Protocol (version 2, JSON, `src/net/protocol.ts`)

Version 2 only added messages (`e`, and `now`/`ev` in `welcome`), so the server still accepts version 1
clients (`MIN_PROTOCOL_VERSION`); they ignore what they do not know. A version the server does not know
older than that is answered with `err version` and closed (4001); the client then waits for the update
notice. A version newer than the server's (a client from a deploy that is still rolling out) is answered
with `err server_old` and closed (4004); the client says nothing and retries with its usual back-off.

Client → server:

| Message | Meaning |
| --- | --- |
| `{"t":"join","v":2,"n":name,"l":look}` | first message; `v` is the protocol version (1 or 2), `l` the look: robe colour 0–9 + 10 × model (0 male, 1 female, 2 chibi), so 0–29; clients now always send the chibi (20–29) and draw everyone as the chibi; the server keeps only whitelisted values (`cleanLook`) |
| `{"t":"s","x","y","z","r","a","k"?,"ts"}` | own state: position (cm), yaw `r` (0.01 rad), animation `a` (`idle walk pray bow sit crouch toss ring`), seconds into the current action `k`, sender clock `ts` (ms) |
| `{"t":"c","m":text}` | chat message |
| `{"t":"e","k":kind,"e":id,"d":data}` | a shared action (table below); `e` is an event id the sender picks (6–16 of `a-z0-9`) |
| `ping` (plain text) | answered `pong` by the runtime |

Server → client:

| Message | Meaning |
| --- | --- |
| `{"t":"welcome","v":2,"id","room","n","p":[players],"now","ev":[events]}` | joined; `n` is the final (unique) name; a player is `{i,n,l,x,y,z,r,a,k?}`; `now` the server clock (ms); `ev` the room's active lanterns, ribbons and incense, each `{k,e,at,n,d}` |
| `{"t":"j","p":player}` / `{"t":"l","i":id}` | someone joined / left |
| `{"t":"s","i":id,…state}` | another player's state, relayed at once (no batching) |
| `{"t":"c","i":id,"m":text,"at":ms}` | chat, to everyone including the sender (who thus sees the masked text) |
| `{"t":"e","i":id,"k","e","at":ms,"n":name,"d"}` | another player's action, relayed at once to everyone but the sender, with the server time `at` |
| `{"t":"full","room":n}` | room full (or too many sockets waiting to join, or from one address), socket is closed (4000) |
| `{"t":"err","c":code,"m":text}` | `rate`, `long`, `empty`, `bad`, `version`, `server_old`, `unsupported`; `m` is Vietnamese and shown in the chat log (except `server_old`) |

Sending: state only when it changed, at most ~8 per second while moving, an animation change at once.
There is no periodic repeat of an unchanged state: WebSocket delivery is reliable and ordered, so the last
state always arrives, and a heartbeat from idle players would keep every room awake (and cost Durable
Object requests); the ping keeps the connection alive instead. `IDLE_HEARTBEAT` in
`src/net/connection.ts` turns a repeat on if ever needed.

### Shared actions (events)

| `k` | `d` | Rate limit (per socket) | Kept by the room | Others see / hear |
| --- | --- | --- | --- | --- |
| `lantern` | `{c: colour 0–3, s: seed 0–1}` | 1 per 3 s | 4 min (until it has drifted away), max 40 | the same lantern at the same place on the river; a chime at the landing; clicking it says whose it is |
| `wish` | `{s: slot 0–35, f: [x,y,z] thrown from, tree-local m}` | 1 per 5 s | 2 h, max 60 | the red ribbon flying from the thrower's hand onto the branch and its chime; **no text**: the wish and its signature never leave the browser, so another visitor's ribbon is plain cloth ("Lời nguyện của …" on click) |
| `incense` | `{c: sticks 1–5, s?: 1}` | 1 per 5 s | 20 min (while burning), max 30 offerings | sent when the sticks are lit; with `s: 1` the sender plays the incense rite (raise, kneel, three bows, stand, plant) and the others play it too and plant the sticks 10 s later where the sender's hands put them (in front of where they stand), else 3.2 s later in a free slot; the sticks in the burner with smoke, burning down over the same 20 minutes; the wooden fish at the burner |
| `bell` | `{}` | 1 per 2 s | no | the striker swings and the bell sways and rings, from the bell tower |
| `bow` | `{p?: 1}` | 1 per 5 s | no | with `p: 1` the sender plays the full prostration (kneel on the cushion, forehead and hands to the floor three times, stand, a small bow; 15 s) and the others play it too, with the small altar bell before each prostration; without it (older tabs) the standing bows, the small altar bell and three wooden-fish knocks |
| `chant` | `{on, bpm 60–160, w: last word}` | 3, then 1 per s | no | the wooden fish at the chanter's tempo, one knock per word of the Heart Sutra (stops on `on:false`, when they leave or stop sitting) |

- **Server**: the kind must be on the list (else `err unsupported`) and `d` is validated and clamped by
  `cleanEvent()` (else `err bad`); unknown fields such as a text are dropped. Rate limits are token buckets
  in the socket attachment (`EVENT_RULES`, 20 % slack for network jitter); excess events are dropped
  silently, and the client applies the same rules so it does not send them in the first place.
- **Storage**: lanterns, ribbons and incense are kept as one compact JSON list per kind in the room's
  SQLite-backed `ctx.storage.kv` (`ev:lantern`, `ev:wish`, `ev:incense`), so they survive hibernation and
  restarts. Expired entries are pruned when a list is read, the lists are capped, and there is one storage
  write per event. When the last visitor leaves, the room notes the time (`emptySince`) and its alarm
  deletes all three lists 20 minutes later unless someone came back. An entry holds only the kind, event id, server time, the sender's display name and
  `d`.
- **Bodies**: the poses (praying with incense, bowing, kneeling at the landing, tossing a ribbon, ringing
  the bell, sitting) already travel in the state messages (`a`, `k`).
- **Client** (`src/net/shared.ts`): other visitors' items live in their own store, never persisted and
  never counted as the visitor's own (the incense chip, the visitor's lanterns and wishes). Server times
  are mapped onto the browser's clock (the largest `server stamp - arrival` seen), so a lantern drifts at the
  same place on every screen and a late joiner sees it where it is now. Items are keyed by event id: a
  reconnect's `welcome` keeps what is already shown, and the visitor's own items coming back from the room
  are recognised by the id stored with them (also after a reload). Other visitors' ribbons and sticks
  take the slots the visitor's own leave free. Their sounds are positional (Web Audio panner at the
  source, inverse distance attenuation, listener at the camera); at most 3 bell sounds overlap. Going solo
  clears them.

### Limits and validation (server side)

- Name: control characters removed, whitespace folded, trimmed, 1–20 characters (empty → "Phật tử"),
  profanity-masked, and made unique in the room (case-insensitive) by appending ` #NN`.
- Chat: 1–140 characters, a token bucket of 3 messages refilled at 1 per second per socket; extra messages
  are dropped with a polite `err`. A small Vietnamese + English word list (`worker/profanity.ts`) replaces
  matches with `***`. Clients render all chat as plain text, never HTML.
- Positions are clamped to the play area (`PLAY_AREA` in `src/lib/navigation.ts`, mirrored as `NET_AREA`
  in `src/net/protocol.ts`), yaw is normalised.
- Positions (`s`): a token bucket of 6, refilled at 10 per second per socket (the client sends at most ~8
  per second). Excess updates are not relayed but still recorded, so a late joiner sees the latest
  position; the socket stays open.
- Messages over 1 KB close the socket (1009); more than 30 messages per second (1008) or 8 malformed
  messages (1008) close it too. A socket that does not `join` within 15 s (4003), or sends nothing (not even
  a ping) for 5 minutes (4002), is closed by the sweep, which runs on every new connection, on messages
  and from the room's alarm.
- Sockets that have not joined yet do not count towards the 10 players, but a room accepts at most 20 of
  them at a time, and at most 5 open sockets from one address (`CF-Connecting-IP`, kept only as a short
  hash in the socket attachment; generous because of carrier-grade NAT). Over either cap the socket gets
  `full` like a full room. `join` checks the player count again, for visitors who arrive together.

### Client (`src/net/`, `src/scene/RemotePlayers.tsx`, `src/ui/Chat.tsx`)

- The local player is never delayed by the network: movement stays local and is only reported.
- Other players are drawn as the chibi visitor (every player's character, `docs/CHARACTERS.md`), driven by their
  replicated animation state, the shirt tinted with their robe colour: SkeletonUtils clones that share
  geometry, materials and textures, one AnimationMixer each, no physics. Beyond 35 m (with a ±3 m band),
  and while the model loads, they are the light procedural figure with the local player's poses
  (`src/scene/visitorPose.ts`).
- Interpolation (`src/net/remotes.ts`): states are placed on the receiver's clock using the sender's `ts`
  (so network jitter does not distort their spacing) and rendered with an adaptive delay of
  2 × the measured update interval + jitter, clamped to 60–150 ms (at ~8 updates/s this is 150 ms). A late
  update is extrapolated for at most 150 ms, then held; a larger correction is eased in over ~150 ms; a jump of
  more than 4 m (teleport) snaps.
- Reconnect: the first retry is immediate, then 1, 2, 4, 8, 15, 30 s (± 20 %). When the server cannot be
  reached the app simply stays solo. On a server without the API (plain `vite`), `/api/presence` answers
  with the page itself and no WebSocket is attempted.
- Chat: Enter (or 💬) opens the input, Enter sends, Esc closes; movement keys do nothing while typing. A
  message shows as a speech bubble over the sender's head (also your own) for ~6 s, longer for long
  messages, and in a collapsible log of the last 30 lines. Clicking a name tag or a name in the log mutes
  that player for this session ("Tắt tiếng").
- The service worker never handles `/api/*` (WebSockets never pass through a service worker anyway).
- Only the display name and robe colour are saved in the browser (`localStorage` key `chua-ao-net`; a character choice saved by older versions is ignored).

### Local development with multiplayer

```bash
npm run build && npx wrangler dev                  # app + API on http://localhost:8787 (local Durable Objects)
# or, with hot reload: keep `npx wrangler dev` running and in a second terminal
VITE_API_PROXY=http://127.0.0.1:8787 npm run dev   # Vite forwards /api (and its WebSockets) to wrangler
```

Open the page in two browser windows (e.g. one private) with different names.

### Cost on the Workers Free plan

Every message a client sends wakes its room and counts towards the Durable Object request allowance
(Cloudflare bills incoming WebSocket messages at a reduced ratio); messages the server sends do not. One
walking player sends ~8 messages per second, an idle one none, and pings are answered without waking the
room. A room's alarm adds one request 15 s after a socket connects and one every 5 minutes while anyone is
connected. Check the current Free plan limits in the Cloudflare dashboard if rooms are busy for many hours a day.

## Graphics quality

Three presets (⚙️ → "Chất lượng đồ hoạ", `src/lib/quality.ts`). Computers start on high, phones and
tablets on medium. If the frame rate stays below ~40 fps, medium and low first lower their rendering
resolution step by step (within their pixel-ratio range); once it is at its floor the preset steps
down (high, which has a fixed resolution, steps down at once).

| | High | Medium | Low |
| --- | --- | --- | --- |
| Pixel ratio | up to 1.75 | 1.5, adaptive down to 1 | 1.25, adaptive down to 0.85 |
| Shadow map | 4096 | 2048 | 1024 |
| Shrubs and ferns cast shadows | yes | no | no |
| Ambient occlusion (N8AO) | full resolution | half resolution, light denoise | off |
| Bloom | yes | yes | no |
| Lamp point lights | 8 | 4 | 3 |
| Tree LOD1 / LOD2 from | 30 / 60 m | 24 / 45 m | 18 / 34 m |
| Clear-coat ripples on the water | yes | yes | no |
| Incense haze under the main hall's ceiling | yes | yes | no |
| Sunlight through the hall's round windows | patches, beams and dust | patches and beams | patches only |

Trees outside the walls, all shrubs and ferns and the bamboo are instanced (a few draw calls instead of one per
plant); the trees' lighter LODs share the full model's materials and leaf atlas.

## Rendering diagnostics

URL switches for narrowing down a rendering problem on a particular device without a new build
(they can be combined, e.g. `/?off=bloom,smaa&shadows=basic`):

| Switch | Effect |
| --- | --- |
| `?off=ao,bloom,grade,smaa,vignette` | switch off post effects (any subset) |
| `?shadows=off\|basic\|pcf\|pcfsafe\|vsm` | shadow filtering (default `pcf`, see below) |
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
| `?debug=hot` | luminance before tone mapping in colour bands: dark grey below 0.5, blue 0.5–2, green 2–4, orange above 4, red above 32, magenta NaN/Inf (nothing is shown white) |
| `?debug=hot&hot=2` | the same with another threshold (orange above `hot`, red above 8 × `hot`) |
| `?aa=smaa\|fxaa\|off` | anti-aliasing: guarded SMAA (default), guarded FXAA, or none (`?off=smaa` also switches it off); `smaa-raw` is the original, unguarded SMAA |
| `?debug=post` | paints the post stage after which a pixel first became invalid (NaN/Inf, negative, or above 1 after tone mapping): magenta input/anti-aliasing, red tone mapping, yellow grade, cyan vignette, pale magenta = NaN caught by the final guard; the rest of the image is dimmed |
| `?debug=preencode` | paints the value that reaches the post chain's final sRGB encoding: NaN/Inf magenta, negative yellow (should show nothing) |
| `?postguard=off` | the former post chain for comparison: stock brightness/contrast, saturation and tint without clamping, no final guard |
| `?smaazero` | forces SMAA's blending weights to zero (0/0 in the original blend); with `?debug=post&aa=smaa-raw` the edges turn magenta, with the default guarded SMAA nothing does |
| `?debug=env` | lit surfaces show only their environment (sky) reflection |
| `?debug=direct` | lit surfaces show only their direct light (sun or moon, lamps) |
| `?quality=high\|medium\|low` | pins the graphics quality preset for this visit: the stored choice is ignored, and neither the adaptive resolution nor the automatic step-down is active |
| `?stats` | exposes `window.__three = { gl, scene, camera }` for automated measurements (`gl.info`, scene traversal) |
| `?perf` | shows the [r3f-perf](https://github.com/utsuboco/r3f-perf) overlay (frame time, draw calls, GPU memory); its chunk is only downloaded with this switch and is not precached |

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

The colour grade caused the last white artifacts on an Intel UHD 770 (Direct3D 11), in the darkest
pixels (deep shade under the roofs, the wall-top lip, trunk edges; `?off=grade` removed them all):

1. postprocessing's `BrightnessContrastEffect` declares sRGB input, so its pass encodes the colour to
   sRGB and computes `(c + brightness - 0.5) / (1 - contrast) + 0.5`. With the 'natural' grade
   (brightness -0.02, contrast 0.08) black becomes -0.065, so near-black pixels go negative (the
   neutral tone mapping crushes deep shade to almost exactly 0).
2. `HueSaturationEffect` expects linear input, so the pass converts back with postprocessing's own
   `sRGBToLinear`: `mix(pow(c * 0.9479 + 0.0521, 2.4), c * 0.0774, c <= 0.04045)`. Below -0.055 the base
   of `pow()` is negative, `pow()` returns NaN, and `mix()` keeps it (`NaN * 0 = NaN`) although the
   linear branch is selected.
3. `HueSaturationEffect` ends with `min(color, 1.0)`. Direct3D's `min()` returns the non-NaN operand, so
   the NaN becomes 1.0: pure white, which no NaN guard after it can recognise.

The grade is now one effect (`src/scene/GradeEffect.tsx`) with the same formulas and colour spaces, so
the grades look the same, but both conversions only take `pow()` of positive values and every step is
NaN-checked and clamped. Three's own `sRGBTransferOETF` (the final screen encoding, and the encoding in
front of any effect with sRGB input) is replaced by the same kind of NaN-free version
(`src/scene/shaderSafety.ts`), and the last effect of the chain clamps the colour to [0, 1].
`?postguard=off` restores the former stock effects for comparison.

The post-processing chain is guarded as well (`src/scene/postSafety.tsx`): SMAA's neighbourhood blend
divides the blending weights by their sum without a check (`blendingWeight/=dot(blendingWeight,vec2(1.0))`),
so its weights are clamped and a zero sum keeps the input colour; invalid channels of the SMAA or FXAA
result fall back to the input colour. The last effect of the chain (after the vignette) replaces NaN/Inf
with 0 by bit test and clamps the colour to [0, 1] before the output encoding. Note that
postprocessing's `EffectPass` sorts merged effects by their attributes, so SMAA/FXAA always run first in
their pass, on the HDR colour before tone mapping.

Shadow modes: `pcf` (default) uses three's hardware depth comparison (`sampler2DShadow`, Direct3D
`SampleCmp`) with 5 filtered taps. `basic` samples the depth texture as a plain texture (no comparison
sampler) with one unfiltered tap, so its edges are hard. `pcfsafe` uses the same depth texture as `basic`
but filters like `pcf`: 5 taps, each comparing the 4 nearest texels in the shader and interpolating
bilinearly. `vsm` renders the depth into a colour (RG half-float) target, blurs it and evaluates
Chebyshev's inequality; it never uses a comparison sampler either. If the white artifacts disappear with
`basic`, `pcfsafe` or `vsm` but not with `pcf`, the GPU's comparison sampling is at fault.

With `?debug=hot`, `env` or `direct` the browser console offers two measurements:
`__hdrStats()` (brightest pixels of the current view before tone mapping, overall, for the sky and for
lit surfaces in shadow, with the object under the brightest shaded pixel) and `__envStats()` (radiance
range of the environment sky and of the prefiltered environment map).

Suggested order when white artifacts are reported: `?debug=nanraw` (where does a NaN appear),
`?debug=shadow`, `?shadows=pcfsafe` / `?shadows=basic` / `?shadows=vsm` (avoid the hardware shadow
comparison), `?debug=post` (does a post stage create it),
`?ao=full` / `?ao=off`, `?env=off`, `?off=grade`, `?debug=preencode`, then `?debug=hot`.

The settings menu (⚙️) shows the build's commit hash and build time, and the GPU that renders the
scene, so a report can name both.

## Updates and offline use

The app is a PWA: a service worker (generated by vite-plugin-pwa / Workbox, configured in
`vite.config.ts`) keeps it working offline, and `src/lib/updates.ts` keeps it up to date.

- **Pages are network-first.** Every online load or reload fetches `index.html` from the server (after
  3 s without an answer the cached copy is used), so the first visit after a deployment already runs the
  new build. Hashed JS, CSS and fonts (the self-hosted Noto Serif) are precached, except debug-only chunks
  (`?perf`); the last page is kept in the `pages` cache for offline use.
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
index.html             entry page (statues.html + src/dev/statues.tsx: dev-only statue comparison page)
vite.config.ts         build, PWA / service worker, Basis transcoder de-duplication, dev API proxy
wrangler.jsonc         Cloudflare Worker + Durable Objects + static assets
build/
  assetVersions.ts     content hashes for the files in public/ (the `?v=` URLs)
  foliage/             scripts that made the jacaranda's LODs and leaf atlas
public/                models/, textures/, characters/ (see their CREDITS.md / docs/CHARACTERS.md),
                       basis/ (KTX2 transcoder), icons, _headers
src/
  main.tsx, App.tsx    entry, 3D canvas + UI overlay
  store.ts             app state (zustand; incense and settings persisted to localStorage)
  assets/fonts/        self-hosted Noto Serif (UI) and the hall's Noto Serif TC subset, with their OFL licences
  lib/                 game logic and data, no React
    world.ts           per-frame environment state (time of day, sun direction)
    layout.ts          landmark positions; hallLayout.ts: positions inside the main hall
    player.ts          player state and actions
    zones.ts           activity zones and their actions; activities.ts: what each action does
    hotspots.ts        quick-travel places
    prostration.ts     "Lạy Phật": timing and poses; incenseRite.ts: the same for "Thắp nhang"
    npcs.ts            live NPC positions and speech
    navigation.ts      static obstacle layout and walkable area
    colliders.ts       one description of the solid world (physics and navigation mesh)
    pathfinding.ts     navigation mesh (recast-navigation) for click-to-walk
    cameraColliders.ts, cameraCollision.ts   keep the camera in front of walls and out of columns
    quality.ts         graphics quality presets; grade.ts: colour grading presets
    diagnostics.ts     URL switches for rendering diagnostics (see "Rendering diagnostics")
    audio.ts           synthesized sounds (Web Audio); music.ts: generative meditation music
    lunar.ts           solar → Vietnamese lunar date conversion
    sutras.ts          sutra texts
    river.ts           river shape and lantern drift path
    updates.ts         service worker registration, update checks, reset (see "Updates")
    assetUrl.ts        versioned URLs for the files in public/; buildInfo.ts: build stamp and GPU name
  scene/
    SceneCanvas.tsx    canvas, renderer and post-processing (lazy-loaded after the intro)
    Experience.tsx     scene composition
    StaticMerge.tsx    merges static meshes by material (few draw calls)
    materials.ts, pbr.ts   shared materials; KTX2 texture sets and loader
    Ground.tsx         ground plane with holes for the pond and river; groundClick.ts: click to walk
    roof.ts, Roof.tsx  curved roof geometry
    Architecture.tsx   main hall, gate, walls, columns, lanterns
    hall/              main hall interior: structure, furnishings (mõ, bell, cushions, banners), offerings,
                       flames, window sunlight, shared materials and painted atlas
    buddha/            statue models (BuddhaModel: Buddha and Quan Âm GLBs), procedural fallback statue,
                       studio environment for their reflections
    Altar.tsx          altar, Buddha statue, candles
    IncenseBurner.tsx  incense burner + burning sticks; Smoke.tsx: incense smoke shader
    LotusPond.tsx      water shader, lotus, lily pads, koi, bridge
    BellTower.tsx      bell tower
    River.tsx          river, landing stage, flower lanterns, water sound
    WishTree.tsx       wish tree and red cloth ribbons
    WaterMaterial.tsx  shared water shader
    Nature.tsx         trees, bamboo, mountains, fireflies, rocks; Vegetation.tsx: Poly Haven plants and rocks
    Environment.tsx    sky, lighting and fog across the day
    LampLights.tsx     night lamp lights: a fixed pool of point lights and painted light pools
    character/         skinned Mixamo characters (AnimatedCharacter), incense rite and prostration rigs,
                       hand grips, held incense
    npc/               monk model and NPC behaviours (sweeper, abbot, reader, leaves)
    visitorPose.ts     poses of the procedural visitor figure
    Player.tsx         player character: input, Rapier character controller, poses, zone detection
    RemotePlayers.tsx  other visitors online; robes.ts: their robe colours
    SpeechBubble.tsx   speech bubble over a character or item
    CameraRig.tsx      orbit camera + fly-to
    PhysicsWorld.tsx   Rapier colliders: ground, buildings, obstacles, water edges, NPCs
    GradeEffect.tsx, TintEffect.tsx   colour grade and tint post effects
    shaderSafety.ts, n8aoSafety.ts, postSafety.tsx, SanitizePass.tsx, geometrySafety.ts
                       guards against NaN / negative colours and broken normals (see "Rendering diagnostics")
    HdrProbe.tsx       HDR measurements for ?debug=hot|env|direct
  ui/                  intro screen, HUD (context prompt, quick travel), activity panels, chat (Chat.tsx),
                       credits, update notice, joystick; styles.css, chat.css, fonts.css (@font-face)
  net/
    protocol.ts        multiplayer messages, limits and validation (shared with the Worker)
    connection.ts      WebSocket connection, room probing, reconnect, ping, state reporting
    remotes.ts         buffering and interpolation of the other players
    shared.ts          other visitors' lanterns, ribbons and incense
    store.ts           multiplayer UI state (players, chat log, mutes)
worker/
  index.ts             Cloudflare Worker: /api/room (PagodaRoom Durable Objects), /api/presence (PagodaLobby)
  profanity.ts         small Vietnamese + English profanity mask
```

Characters can use rigged Mixamo models and animations: see [docs/CHARACTERS.md](docs/CHARACTERS.md). Without them the procedural figures are used.

## Credits

The in-game list is in ⚙️ → **📜 Ghi công** (`src/ui/CreditsPanel.tsx`).

- **Abbot's head and face**: from "Monk" (https://skfb.ly/6Uty8) by creator424, licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/). The abbot's body, robe and kasaya were made for the project.
  Changes: rigged to a Mixamo skeleton, cloth posed with a simulation, hidden body faces removed, textures
  converted to WebP and the mesh simplified (see [docs/CHARACTERS.md](docs/CHARACTERS.md)).
- **Visitor and novice characters** (the chibis): made for the project in Blender. Only their skeleton and
  the animation clips come from [Adobe Mixamo](https://www.mixamo.com/).
- **Textures**: [ambientCG](https://ambientcg.com/), CC0 (list in `public/textures/CREDITS.md`).
- **Trees, shrubs, ferns and rocks**: [Poly Haven](https://polyhaven.com/), CC0 (list in `public/models/CREDITS.md`).
- **Water normal map**: `waternormals.jpg` from the [three.js](https://threejs.org/) examples, MIT.
- **Buddha statue** (`public/models/buddha.glb`): modelled by the project owner.
- **UI font**: [Noto Serif](https://fonts.google.com/noto/specimen/Noto+Serif) (© The Noto Project Authors, SIL Open Font License 1.1), self-hosted: the Latin and Vietnamese subsets (`src/assets/fonts/noto-serif-*.woff2`, licence in `src/assets/fonts/OFL-NotoSerif.txt`).
- **Chinese characters on the main hall's boards and couplets**: [Noto Serif TC](https://fonts.google.com/noto/specimen/Noto+Serif+TC) (© Adobe, SIL Open Font License 1.1), subset to the 19 glyphs used (`src/assets/fonts/noto-serif-tc-hall.woff2`, licence in `src/assets/fonts/OFL.txt`).
- **Sound and music**: synthesized at runtime with Web Audio, no audio files.
