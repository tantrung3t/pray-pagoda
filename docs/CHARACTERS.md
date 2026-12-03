# Animated characters (Mixamo)

The player character (and later the monks) can use a rigged, animated model instead of the procedural
figure. Without `public/characters/characters.json` the game keeps using the procedural characters.

## Status

The animation clips are in `public/characters/` (Mixamo, FBX Binary, Without Skin, 30 fps):

| State in the game | File | Length | Playback |
|---|---|---|---|
| idle   | `idle.fbx`     | 9.9 s  | loops |
| walk   | `walking.fbx`  | 0.97 s | loops, in place (Mixamo *In Place*, 29 frames); rate follows the walking speed (`walkSpeed`) |
| pray   | `praying.fbx`  | 6.7 s  | once (kneels on one knee, joins hands, lowers them), sped up to fit the 5.5 s action |
| ring   | (none)         |        | falls back to `bow` (one bow fitted to the 1.6 s action), then `pray` |
| bow    | `bowing.fbx`   | 2.75 s | standing bow; loops, retimed so three bows fill the 9 s action |
| sit    | `sitting.fbx`  | single pose | cross-legged on the ground, held |
| crouch | `kneeling.fbx` | 2.75 s | once, kneels down and holds the pose; fitted to the 2.2 s action |
| toss   | `throwing.fbx` | 2.2 s  | once; fitted to the 1.3 s action (hand highest at about 0.45 s, when the ribbon is released) |
| talk   | `talking.fbx`  | 3.9 s  | loops (not used by the player yet) |

Models:

- **Abbot** (`abbot.glb`, used by the abbot NPC): "Monk" by creator424 (Sketchfab, CC BY 4.0, see the
  credits), a T-pose model with a grey robe with wide sleeves, a red kasaya over the left shoulder,
  trousers, straw sandals and a bust/hands/feet body. It was rigged in Blender (headless, scripts outside
  the repository) on the 65-bone skeleton of a body the user rigged on Mixamo (`mixamorig*` names):
  - the Mixamo body was scaled to the monk's height and posed onto it (articulated ICP: head and neck on
    the bust, hands by rigid ICP plus two-bone IK of the arms, which the model holds 30 degrees forward,
    ankles over the feet, fingers);
  - weights for the robe, kasaya, trousers, sandals, body and eyes from the nearest point of the posed
    Mixamo body (barycentric), smoothed, then: wide sleeves from the arm chain only (shoulder, arm,
    forearm, a little hand) by the position along the arm axis; the robe below the hips blends from the
    thigh weights towards 60 % hips and 40 % thighs/shins at the hem; the kasaya on hips/spine/left
    shoulder, its free end over the left arm following that arm where it lies close to it; where the robe
    lies under the kasaya it takes the kasaya's weights so the layers do not cross; sandals on feet and
    toes, eyes on the head; at most 4 influences;
  - a cloth simulation lowers the arms from the modelled pose to the idle clip's arm pose so the sleeves and
    the kasaya hang down; the robe and kasaya are weighted again in that pose and inverse-skinned to the
    T-pose, so the idle, walking and bowing poses (arms down) look natural. Raising the forearms
    (praying, talking gestures) still lifts the sleeves stiffly, so the abbot has no `pray` or `talk`
    clip: while he talks he stands (idle) with a small bow and slow nods, added procedurally on the spine
    and head bones (`CharacterState.bend` / `nod`, `greetingPose` in src/scene/npc/Npcs.tsx);
  - a light cleanup without a new simulation: in the simulated pose the kasaya's left end (which hung
    like a wide cape) is pulled in towards the body, sideways and front to back, and then follows the
    robe underneath; the crumpled sleeve tops and left shoulder are smoothed (Taubin); kasaya vertices
    that ended up inside the robe are pushed back out; then the robe and kasaya are bound again;
  - the bust faces under the robe and the trousers above the robe's hem are removed (they poked through);
    the transparent eye shell is dropped;
  - original 1024 px textures as WebP (base colour, normal map), matte cloth (roughness 0.8, metalness 0,
    double-sided), glTF-Transform: sandals simplified, quantization, meshopt. 29k triangles, 0.84 MB.
  It walks with `walking.fbx` (`walkSpeed` 1.45 m/s measured on this model; the abbot's 0.5 m/s plays it
  at about 0.34x).
- **Visitor, male** (`visitor_male.glb`, the player character "Nam"): the user's rigged Mixamo body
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
- **Visitor, female** (`visitor_female.glb`, "Nữ"): a Mixamo character downloaded *With Skin* with its
  "Standing Idle" clip, kept as `#idle`. The player picks a model on the start screen ("Nhân vật: Nam /
  Nữ", also in the ⚙️ menu); the choice is stored with the name under `chua-ao-net` (src/net/store.ts,
  `model`). Conversion (scripts outside the repository):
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
- **Choosing the visitor**: `visitor_<model>` is used, else a generic `visitor` entry, else the other
  model; without any, the procedural figure stays. The procedural figure is also shown while the model
  loads and if it fails.
- **Online**, the shirt material's colour is replaced by the visitor's robe colour (`look`; its texture and
  vertex colours stay), for the local player and for the others. Tinted materials are shared per colour; geometry and textures are shared by all.
- **Multiplayer**: the model travels in the `join` look (`packLook`: robe + 10 × model index; old clients'
  0–9 mean male) and the server keeps only whitelisted values (`cleanLook`). Other visitors are rendered
  with `AnimatedCharacter` (their replicated animation state; one mixer each) within 35 m of the camera
  and as the procedural figure beyond. A model changed in the ⚙️ menu while online is seen by the others
  after the next connection (reload / rejoin).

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
- `height` is the character's height in metres; `rotateY` (radians) turns a model that does not face +z;
  `walkSpeed` (m/s, default 0.97 x height, i.e. 1.6 m/s at 1.65 m) is the ground speed the walk clip
  covers at normal playback, used to keep the steps in sync with the movement. Measure it on the model:
  play the in-place clip and take the backward speed of the planted foot (toe) while it is on the ground.
  The current `walking.fbx` gives 1.55 m/s on `visitor_male` (0.91 x height) and 1.40 m/s on
  `visitor_female` (0.875 x height), set in the manifest; at the player's 2.3 m/s the clip then plays at
  1.48x / 1.64x. The abbot uses 1.45 m/s.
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
