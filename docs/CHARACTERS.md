# Animated characters (Mixamo)

The player character (and later the monks) can use a rigged, animated model instead of the procedural
figure. Without `public/characters/characters.json` the game keeps using the procedural characters.

## Status

The animation clips are in `public/characters/` (Mixamo, FBX Binary, Without Skin, 30 fps):

| State in the game | File | Length | Playback |
|---|---|---|---|
| idle   | `idle.fbx`     | 9.9 s  | loops |
| walk   | `walking.fbx`  | 0.97 s | loops, in place (Mixamo *In Place*, 29 frames); rate follows the walking speed (`walkSpeed`) |
| pray   | `praying.fbx`  | 6.7 s  | kneels on both knees, joins hands, lowers them; the incense rite scrubs 0.4–2.0 s itself (see below) |
| ring   | (none)         |        | falls back to `bow` (one bow fitted to the 1.6 s action), then `pray` |
| bow    | `bowing.fbx`   | 2.75 s | standing bow; loops (the abbot, and older tabs' bows seen online); the visitor's own "Lạy Phật" plays the prostration instead, on `praying.fbx` (see below) |
| sit    | `sitting.fbx`  | single pose | cross-legged on the ground, held |
| crouch | `kneeling.fbx` | 2.75 s | once, kneels down and holds the pose; fitted to the 2.2 s action |
| toss   | `throwing.fbx` | 2.2 s  | once; fitted to the 1.3 s action (hand highest at about 0.45 s, when the ribbon is released) |
| talk   | `talking.fbx`  | 3.9 s  | loops (not used by the player yet; the abbot's `talk` is idle with palms joined, see below) |

Models:

- **Abbot** (`abbot.glb`, used by the abbot NPC): the user's rigged Mixamo body (the same body and 65
  `mixamorig*` bones as `visitor_male`) dressed in Blender (headless, scripts outside the repository) in a
  monk's robe and kasaya made for this body, with the shaved head and face of "Monk" by creator424
  (Sketchfab, CC BY 4.0, see the credits). It is built the same way as the male visitor:
  - **head**: the head and neck of the earlier abbot (the "Monk" bust, already skinned to this skeleton,
    which is the same skeleton translated) moved onto the body by the neck and head bones (similarity fit
    of the bone heads), cut at 1.40 m inside the robe's neckline; the lower neck (below 1.47 m) is laid onto
    the body's neck so the neckline fits it; weights from the nearest point of the body; its eyes kept;
    original base colour and normal map (1024 px). The body's own head, eyes and torso are removed: only
    the hands and wrists remain (hidden 10 cm inside the sleeves) and the upper chest under the robe's V
    neckline, in a flat skin tone sampled from the face; the face texture is warmed a little (it read pale
    grey in the game's light);
  - **long robe** (grey-brown, *áo tràng* / *nhật bình* style): the body's torso and arm faces duplicated
    and pushed out along smoothed normals (2.4–3.2 cm on the torso, 2.1 cm at the shoulder widening to
    5.3 cm at the wrist), Taubin-smoothed while kept outside the body, then one Catmull-Clark step (weights
    interpolated). Its vertices keep the body's own skin weights, so the long sleeves follow the arms
    exactly when the forearms rise (praying, talking gestures). Crossed collar band, neckline on a smooth
    curve around the neck, planar cuffs at the wrists. The skirt is lofted like the visitor's (convex
    support of each slice plus ease, never narrowing downwards, a slight A-line, soft folds) down to the
    ankles (0.115 m) with side slits from 0.56 m; weights blend from the nearest body weights at the waist
    into hips + per-leg weights (`UpLeg`, and up to 85 % `Leg` towards the hem), evaluated on the robe
    skirt's surface so both skirts get the same weights at the same azimuth and height;
  - **kasaya** (deep brownish red, #702c21 in the texture, with a fine patchwork of panels, 5 cm wide, 10 and 5 cm
    long, staggered, with seams only slightly darker, and a slightly darker 3.2 cm border): a second shell
    over the robe's upper part, 0.85 cm further out along the same normals, with the same weights. Its
    region is the positive side of a smooth signed distance: wrapped round the body and thrown over the
    left shoulder, it covers the whole left arm down to just above the wrist (x = 0.585 m), standing off
    the sleeve more towards the hand (up to 2 cm, like draped cloth); its edge runs diagonally across the
    chest and the back down to under the right arm, so the right shoulder and arm show only the robe. Over
    the arm it keeps the robe's weights, i.e. the body's arm chain (shoulder, arm, forearm, a little hand),
    so it moves with the arm without tearing. The robe surface is cut exactly along that distance's level
    lines (clipping the triangles), so the edges are clean curves; a 3.2 cm band along the edges is the
    border. Below the waist a closed wrap skirt to mid-shin (0.36 m), slim, 1.1 cm (towards the hem
    1.6 cm) outside the robe skirt, with the same weights, and a border along the hem. No free-hanging
    parts;
  - hidden faces removed: the robe under the kasaya (except a 3 cm margin under its edges, where it lies
    0.6–1 cm closer to the body) and the robe skirt above 0.43 m; cloth is double-sided;
  - dark **trousers** (offset shell of the legs, up to 0.86 m) and closed dark **cloth shoes** (lofted
    around the feet, light sole);
  - textures procedural except the head's: a weave normal map on the robe, the kasaya's panels (three
    columns per 15 cm tile, long and short panels staggered, faint seams and stitching) with a normal
    map; WebP, quantization, meshopt (glTF-Transform). 28.7k triangles, 0.40 MB.
  A layer check posing the model with the clips (robe vs kasaya, body/trousers/shoes vs robe and kasaya)
  shows no crossing in idle, walking, bowing, praying and talking apart from cloth-on-cloth contact in the
  left armpit, at the rims of the sleeve ends, and the forearms' sleeves against the chest while praying.
  The robe's neckline sits a little lower at the front so the chin clears it on nods. The long robe does not suit the sitting, kneeling and
  throwing clips (the thighs push through the kasaya), so the abbot has `idle`, `walk`, `pray`, `bow` and
  `talk` only. While he talks to the visitor he stands turned to him with his palms joined before the
  chest: his `talk` clip is `idle.fbx+arms:praying.fbx@3.7`, the idle clip with the shoulders, arms and
  hands held in the pose `praying.fbx` has 3.7 s in (standing, not kneeling; no gestures). It walks with `walking.fbx`
  (`walkSpeed` 1.55 m/s, as on `visitor_male`; the abbot's 0.5 m/s plays it at about 0.32x).
- **Retired player models**: the male and female visitors below ("Nam", "Nữ") are no longer used: every
  player is the chibi. Their files (`visitor_male.glb`, `visitor_female.glb`) were removed from
  `public/characters/` (they are in the git history up to commit f44c222); the notes are kept for reference
  (the abbot is built on the male visitor's body).
- **Visitor, male** (retired; `visitor_male.glb`, formerly the player character "Nam"): the user's rigged Mixamo body
  (naked, T-pose, 65 `mixamorig*` bones) dressed in Blender (headless, scripts outside the repository) in
  an *áo tràng*, the lay Buddhist's robe, made for this body rather than taken from another model:
  - the body is scaled to 1.70 m, feet at 0, facing -Y in Blender (+z in the game);
  - **upper robe**: the body's torso and arm faces duplicated and pushed out along smoothed normals
    (2.4–3 cm on the torso, 2 cm at the shoulder widening to 4 cm at the wrist), Taubin-smoothed while
    kept outside the body. Its vertices keep the body's own skin weights, so the sleeves follow the arms
    exactly when the forearms rise (praying, incense, throwing) and nothing tears. The neck edge is put on
    a smooth neckline curve around the neck and the cuffs are made planar;
  - **crossed collar**: one band (3.2 cm) laid on the robe: from under the crossing up the wearer's right
    front, around the back of the neck along the neckline, then down the left front and across the chest
    to the right underarm (the outer panel closing on the right side), darker by vertex colour;
  - **skirt** (waist to mid-shin, 0.30 m): lofted rings around the hips and legs (convex support of each
    slice plus ease, never narrowing downwards, an A-line flare, soft vertical folds), with **side slits**
    from 0.80 m down where the front panel overlaps the back one and the hem corners are rounded. The waist
    of the upper robe is pushed out to meet the top of the skirt. Weights: the nearest body weights at
    the waist, blending (from 1.02 m to 0.86 m) into hips + legs: each panel follows the leg on its side
    (`UpLeg`, and `Leg` towards the hem below the knee), with up to 36 % hips only between the legs, so
    walking, kneeling and sitting stretch the cloth between the legs instead of letting knees poke through;
  - **trousers** (offset shell of the legs, dark) and closed **cloth shoes** (lofted rounded slices from
    heel to toe, light sole); the body faces under the clothes are deleted (a margin is kept under each
    edge), leaving head, neck and hands;
  - **head**: Catmull-Clark once, then decimated (the body's head is low-poly); hands decimated. **Short
    dark hair**: a shell over the scalp built by rays from the head centre between a hairline (forehead,
    temples, short sideburns, above the ears, nape) and the crown, 1–1.5 cm thick on top tapering to the
    hairline, with a small strand texture;
  - **textures**, all procedural: the skin is painted in 3D (tone variation, lips, brows, lash line,
    light stubble, a darker band under the hairline) into a 2048 px atlas of the repacked body islands
    (face enlarged), which also holds a white patch for the vertex-coloured trousers and shoes and an eye
    (iris, pupil) mapped onto the eyeballs by gaze angle; a tiling plain-weave normal map on the robe;
  - meshes: `body` (skin, eyes, trousers, shoes; COLOR_0), `shirt` (upper robe, collar, skirt; COLOR_0 for
    folds and collar, double-sided, roughness 0.85, base colour brown `#8a6f5a`, which the robe colour
    replaces online) and `hair`; three draw calls, one skin, 65 joints, at most 4 influences;
  - glTF-Transform: WebP textures, scene-wide quantization, meshopt. About 21k triangles, 0.27 MB.
  It has no clip of its own: `idle.fbx` is used for idle. All the player's clips (idle, walk, pray,
  bow, sit, crouch, toss, talk) were checked in Blender and in the game.
- **Visitor, female** (retired; `visitor_female.glb`, formerly "Nữ"): a Mixamo character downloaded *With
  Skin* with its "Standing Idle" clip, kept as `#idle`. Conversion (scripts outside the repository):
  - three.js FBXLoader in Node; FBXLoader nests a duplicate bone for every extra skinned mesh that uses
    it, so the converter keeps one bone per name, remaps every mesh's skin indices to that single
    skeleton and merges the meshes per material: `body` (skin, trousers, shoes, zip), `shirt` (separate
    so it can be tinted) and `hair` (hair cards, eyelashes). Three draw calls, one skin, 65 joints.
  - Bones renamed from `mixamorig6Hips` to `mixamorigHips`, so the shared clips bind by name; the root
    is scaled to the target height (1.60 m; `height` in the manifest).
  - GLTFExporter, then glTF-Transform: simplified to about 25.8k vertices, scene-wide quantization (one
    quantization volume, so the three meshes keep one skin), meshopt; WebP textures: 2048 px base colour
    (from 4096), 1024 px normal map, 1024 px hair (RGBA, alpha-tested at 0.4, double-sided). Matte:
    roughness 0.8, metalness 0; the specular and gloss maps are dropped. About 1.07 MB, from a 53 MB FBX.
- **Visitor, chibi** (`visitor_chibi.glb`, manifest key `visitor_chibi`; every player): a cute, stylised version of the male lay visitor with
  a chibi head, made from scratch in Blender (headless, scripts outside the repository), not by deforming
  a realistic body:
  - proportions: as tall as the abbot (1.70 m) with adult legs and torso and a big round head (about
    0.31 m with the hair, roughly 5.5 heads tall); mitten hands with a separate thumb, round cloth shoes;
  - the soft parts are signed-distance "sculpts" (smooth unions of ellipsoids, capsules and round cones)
    polygonised with marching cubes: the robe (torso, bell-shaped long sleeves and an A-line skirt to
    mid-shin with soft folds, one closed surface, QuadriFlow-remeshed to clean quads, then opened at the
    cuffs, hem and neck with an inward rim), the dark trousers with the shoes (white sole), the hands and
    the neck. The neck opening is cut only inside a small radius around the neck: a plain horizontal cut
    at collar height would also slice open the tops of the shoulders and sleeves, which are at the same
    height. Marching cubes winds faces inward, so every part is re-oriented outward (the skin material is
    single-sided; inside-out hands, shoes and neck render as their inner walls). The neck widens at the
    base and the neck rim turns in, so no gap shows between neck and collar. The head is a slightly flattened round quad sphere (broad cranium, round cheeks, small chin)
    with small ears and a tiny nose; the short dark hair is a shell between a scalloped hairline (soft
    fringe locks, short sides and sideburns, nape) and the crown, with a lighter sheen band in vertex
    colour; the crossed collar (*giao lĩnh*, the outer panel closing on his right) is two bands laid on the
    robe with a seam down the right side;
  - the face is painted (1024 px atlas, planar projection on the front of the head): big glossy brown eyes
    with highlights and a lash line, short brows, a small smile, blush; the bottom strip of the atlas holds
    flat patches for skin, trousers, shoe cloth and sole;
  - **rig**: the same 65 `mixamorig:*` bones, with the joints moved to these proportions while every bone
    keeps its rest orientation, so the clips retarget exactly as on the other visitors (world rotation per
    bone; hip height scaled by the rest hip height). Skin weights are smooth functions of position (along
    the spine, the arm chain from the chest out to the forearm, the legs), evaluated for every layer at the
    same place, so the robe, collar, sleeves and hands never tear apart; the skirt follows the leg on each
    side from just below the waist, taking the shin from above the knee so it drapes over a raised knee
    (kneeling), and the trousers under the skirt carry exactly the skirt's leg weights (the thighs, never
    visible, are cut away), so no knee shows through when walking or throwing. The arms are in proportion
    (shoulder offset : arm length as on the Mixamo body), so the palms meet when praying; no per-clip
    offsets are needed;
  - materials: `body` (skin atlas), `shirt` (robe colour `#8a6f5a` x vertex colours, double-sided; the
    robe colour replaces it online) and `hair`; `"toon": true` in the manifest turns them into
    `MeshToonMaterial` with a three-tone ramp (AnimatedCharacter) that receives no shadows; no outline;
  - `walkSpeed` 1.54 m/s (measured on the planted foot, as for the male visitor), so the walk clip plays at
    1.49x at the player's 2.3 m/s; `eye` 1.35 m is where the camera looks;
  - about 19.3k triangles, 0.14 MB (WebP, quantization, meshopt).
- **Novices** (`novice_chibi.glb`, manifest key `novice`; the NPCs "Chú tiểu quét lá", the sweeper, and
  "Chú tiểu đọc kinh", the reader): a child novice monk (*chú tiểu*) in the chibi player's style, built the
  same way (headless Blender, scripts outside the repository: an SDF sculpt polygonised with marching cubes,
  QuadriFlow, every part turned outward, a neck opening cut only around the neck, sleeves as closed tubes
  of the robe, weights as smooth functions of position shared by every layer):
  - 1.18 m tall with a big round shaved head (about 0.33 m; a faint cool tint on the scalp in vertex colour)
    and a small tuft of hair (*chỏm*) at the front of the crown, larger ears, the player's painted face with
    slightly bigger eyes, an open little smile and rosy cheeks;
  - a grey-brown short robe (*áo vạt khách*, `#8a7a68`) to the knee with long bell sleeves and the crossed
    collar, loose grey trousers open at the ankle, bare feet in sandals (sole and two straps); the skirt
    follows the thigh on each side and the trousers under it carry the skirt's weights;
  - the same 65 `mixamorig:*` bones with the joints moved to these proportions (rest orientations kept), so
    the shared clips retarget as on the others; `walkSpeed` 0.90 m/s (planted foot);
  - three clips of its own, baked into the GLB: `sweep` (1.83 s loop: the legs of `walking.fbx` at half
    amplitude and slowed to one sweeping stroke per cycle, about 0.23 m/s, bent forward, the broom's
    bristles brushed over the ground from his left to his right and lifted back), `hold` (one pose: the
    broom held upright before him) and `read` (one pose: an open book held on the lap while sitting
    cross-legged). The arms are placed by an analytic two-bone IK so that the grip points (halfway between
    `Hand` and `HandMiddle1`) lie on the broom handle or the book's edges; the mitten tips curl round the
    handle. The manifest uses `idle: idle.fbx+arms:novice_chibi.glb#hold@0` (the sweeper standing or
    talking, with a little bow when he greets), `sweep: novice_chibi.glb#sweep` and
    `read: sitting.fbx+arms:novice_chibi.glb#read@0` (the reader; the game nods his head to read and
    raises it to talk);
  - the props are drawn by the game from the pose every frame (`onPose` of `AnimatedCharacter`,
    `src/scene/character/handGrips.ts`): the broom through both grips (0.74 m from the upper grip to the
    bottom of the bristles; its direction eased and never above 17 degrees below level, so it does not flick
    round while the clips blend; leaves are pushed while the bristles are on the ground), the book between them;
  - `toon: true`; about 13.4k triangles, 0.25 MB. The speech bubble sits at 1.55 m (sweeper) and 1.15 m
    (reader). Without the model (or while it loads) the procedural novice figure is used.
- **Incense in the hands** (`src/scene/character/HeldIncense.tsx`): while lighting incense ("Thắp nhang") the
  visitor holds the 1, 3 or 5 sticks chosen in the panel: thin sticks of 0.46 m, the same as in the burner (a red handle end, a dark
  body, a glowing tip that flickers, a faint two-sprite smoke wisp), slightly fanned across the palms. They are
  placed every frame from the pose (`onPose`): at the right hand's grip (`mixamorig:RightHand` to
  `HandMiddle1`), between both palms once they are joined, held nearly upright; a model can be fine-tuned with
  `"incense": {"along": m, "out": m}` in its manifest entry (none needs it now). The procedural figure holds
  fixed sticks at its joined hands. Geometry and materials are shared, no lights.
- **The incense rite** (`src/lib/incenseRite.ts` for the timing and geometry, `src/scene/character/riteRig.ts`
  for the arms): the incense spot is 1.05 m from the burner's centre (the burner's collider is now 0.7 m, the pedestal's half width, so the visitor can stand this close); after
  "Thắp" the visitor walks there first if needed, faces the burner and then, in 11.3 s:

  | time (s) | |
  |---|---|
  | 0 – 0.9 | the match is struck, the palms join around the lit sticks (0.45 s) and rise before the face |
  | 0.95 – 2.45 | kneels on both knees (`praying.fbx` 0.4 → 2.0 s, scrubbed by the game) |
  | 2.6 – 7.1 | three bows (*vái 3 lần*), 1.5 s each: bend 0.55 rad and nod 0.3 rad, the raised incense following the chest |
  | 7.25 – 8.55 | stands up (the same clip backwards) |
  | 8.6 – 9.45 | leans over the bowl (0.62 rad) and reaches with both hands; the sticks turn upright just above the ash |
  | 9.5 – 10.0 | pushes them 3.5 cm into the ash; at 10.0 s (`INCENSE_RITE_PLANT_MS`) the sticks leave the hands and the burner's sticks appear at the same place, fanned the same way |
  | 10.25 – 11.3 | the hands return to the sides |

  While it runs the camera swings gently round to a three-quarter view from behind (closer, 2.6–4 m), unless
  the user turns it. The body is `praying.fbx` with its time set by the rite (kneel, hold, stand), the bows and the lean are the
  procedural bend and nod; the arms take `praying.fbx`'s joined-palms pose (3.0 s in), then a two-bone IK of
  both arms moves the joined hands (keeping their offsets, the elbows down and out) before the face (scaled by
  the head's size) or over the plant point, and the hands are turned so the fingers, and the sticks, point up.
  The sticks are planted at 0.43 m from the burner's centre on the visitor's side (the ash is 0.46 m wide),
  shifted up to 5 cm sideways by the offering's id; if a model's arms are too short the joined hands stop
  short and the sticks are drawn the rest of the way; the burner's sticks keep that place and the fan (`IncenseStick.at`), older
  ones and those of a late joiner stand at their slots. Walking off during the rite ends it and plants the
  sticks at once. Online, the `incense` event is sent when the sticks are lit, with `s: 1`; other clients play
  the same rite on that visitor (their `pray` state and its time) with the plant point computed from where
  they stand, plant the sticks 10 s after lighting and at once if the visitor walks off. Events without `s`
  (older tabs) keep the old behaviour (3.2 s, or at once for the oldest clients, which sent it when
  planting); an older tab seeing a rite plants it after 3.2 s.
- **The prostration** ("Lạy Phật" at the altar; `src/lib/prostration.ts` for the timing, `src/scene/character/prostrationRig.ts`
  for the pose): the visitor walks to the bowing spot (0, −12.3) if needed, turns smoothly to face the main statue
  (yaw computed towards it from where they stand, (0, −15.7), ending exactly on it) and then, in 15 s:

  | time (s) | |
  |---|---|
  | 0 – 0.6 | finishes turning; the palms join before the chest (*chắp tay*) |
  | 0.6 – 1.9 | raises the joined palms to the forehead (1.2 s) and lowers them to the chest |
  | 1.7 – 3.2 | kneels on the cushion (`praying.fbx` 0.4 → 2.0 s, scrubbed by the game) |
  | 3.4, 6.2, 9.0 | three prostrations (*lạy*, *ngũ thể đầu địa*), 2.8 s each, the small bell (*chuông gia trì*) struck as each begins: palms to the forehead (0 – 0.45 s), down (0.45 – 1.35 s: the hips sit back towards the heels, the back bends, both hands go flat on the floor beside the head, palms down, forearms along the floor), forehead on the cushion (1.35 – 1.9 s), back up to kneeling with joined palms (1.9 – 2.6 s) |
  | 11.9 – 13.3 | stands up (the same clip backwards), palms joined |
  | 13.35 – 14.3 | a small closing bow (bend 0.42 rad, nod 0.25 rad) |
  | 14.4 – 15.0 | the hands go back to the sides |

  The pose is procedural on top of the kneeling clip: the hip joints swing back around the knees (the thighs
  lean back 0.75 rad), the hips pitch forward about the hip joints (1.1 rad), the spine (0.7 rad) and neck/head
  (0.45 rad) follow; then the forehead is brought onto the surface by measuring the head's own vertices (those
  bound only to the head bone, at most 360) and pitching the hips a little more or less (Newton steps, ±0.4/0.5
  rad), with a last up/down move of the body for what is left, so the big chibi head rests on the cushion
  without sinking in. Both legs are solved again (two-bone IK) so the knees and feet stay where the clip put
  them; the kneeling body is raised 2.5 cm on the cushion so the knees sink in only a little. The arms take the
  incense rite's joined palms (`riteRig.ts`, raised to the forehead with its `brow` option), then a two-bone
  IK puts the wrists 2.8 cm above the floor or cushion, 0.24 m either side of the middle line level with the
  forehead, elbows out, and turns the hands palms down, fingers forward. The surface is the hall floor plus
  the bowing cushion's dome (`BOW_CUSHION`: 0.3 m radius, 7.5 cm high). Walking off (keys, joystick, or a
  click on the ground) ends it at once and the pose fades out over 0.35 s while the walk clip fades in; the
  bell is not struck any more. Online, the `bow` event carries `p: 1`; other clients play the same sequence on
  that visitor from their `bow` state and its time, with the bell before each prostration. Events without
  the flag (older tabs) keep the standing `bowing.fbx` bows with the old sounds; older tabs show a new
  visitor's prostration as those standing bows. The procedural figure approximates it (kneel, bend deep).
- **The visitor**: `visitor_chibi` is used, else a generic `visitor` entry; without either, the procedural
  figure stays. The procedural figure is also shown while the model loads and if it fails. There is no
  model choice any more (the start screen and the ⚙️ menu offered "Nhân vật: Nam / Nữ / Chibi"); a choice
  saved by an earlier visit under `chua-ao-net` is ignored.
- **Online**, the shirt material's colour is replaced by the visitor's robe colour (`look`; its texture and
  vertex colours stay), for the local player and for the others. Tinted materials are shared per colour; geometry and textures are shared by all.
- **Multiplayer**: the `join` look still packs a model (`packLook`: robe + 10 × model index, 0 male,
  1 female, 2 chibi; the server keeps only whitelisted values, `cleanLook`). Clients always send the chibi
  (`PLAYER_MODEL`, 20–29), so older tabs that still know the chibi show it, and draw every other visitor as
  the chibi whatever index they send (an older tab may still send male or female). Other visitors are
  rendered with `AnimatedCharacter` (their replicated animation state; one mixer each) within 35 m of the
  camera and as the procedural figure beyond.

## 1. Get the files from Mixamo (free, needs an Adobe account)

1. Go to https://www.mixamo.com and sign in.
2. **Character**: pick one (or upload your own model, e.g. made in MakeHuman/Blender, and let Mixamo rig it).
   Download it once **with skin**: Format `FBX Binary (.fbx)`, Pose `T-pose`. Save it as `visitor.fbx`.
3. **Animations**: for each state, search, preview on your character, tick **In Place** when the option
   exists, and download **without skin** (`FBX Binary`, Skin: `Without Skin`, 30 fps), saved under the
   file name in the table above.

## 2. Put them in the project

- Copy the files into `public/characters/`.
- Copy `public/characters/characters.example.json` to `public/characters/characters.json` and adjust
  the file names (keys: `visitor`, `abbot`). Any state may be left out: `ring` falls back to `bow`, then `pray`; others fall back to `idle`.
- A state may hold its arms in another clip's pose: `"idle.fbx+arms:praying.fbx@3.7"` plays `idle.fbx` with
  the shoulder, arm, forearm and hand bones (fingers included) fixed at `praying.fbx`'s pose 3.7 s in.
- `height` is the character's height in metres; `eye` (player only) the height the camera looks at
  (default 1.3 m); `toon: true` gives the model cel-shaded materials; `rotateY` (radians) turns a model that does not face +z;
  `walkSpeed` (m/s, default 0.97 x height, i.e. 1.6 m/s at 1.65 m) is the ground speed the walk clip
  covers at normal playback, used to keep the steps in sync with the movement. Measure it on the model:
  play the in-place clip and take the backward speed of the planted foot (toe) while it is on the ground.
  The current `walking.fbx` gave 1.55 m/s on the retired `visitor_male` (0.91 x height) and 1.40 m/s on
  `visitor_female` (0.875 x height); at the player's 2.3 m/s the clip then played at 1.48x / 1.64x. The
  abbot uses 1.55 m/s (the same body as `visitor_male`), the chibi 1.54 m/s.
- `.glb` files work too, and one `.glb` may hold several clips: write `"file.glb#clipName"`.

How the clips are played:

- Root motion is removed (the hips keep their rest-pose horizontal position), so clips play in place;
  the game moves the character itself.
- Clips from another file are retargeted to the model by bone name (`mixamorigHips`, ...), so the FBX
  clips also work on a model whose bones have different local axes (e.g. after a round trip through
  Blender), as long as both are in a T-pose at rest.
- One-shot clips are sped up (at most 2x) to finish within the game's action; looping clips with a
  fixed duration play a whole number of cycles.
- A clip that fails to load only disables its state (with a console warning); if the model fails to
  load, the procedural figure is used.

## 3. Optional: smaller downloads

FBX files are large. To convert to compressed glTF, open the model in Blender (File → Import → FBX,
then File → Export → glTF 2.0 `.glb`), or use the open-source FBX2glTF tool, then compress with
`npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress ktx2`.
