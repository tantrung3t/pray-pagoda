# Animated characters (Mixamo)

The player character (and later the monks) can use a rigged, animated model instead of the procedural
figure. Without `public/characters/characters.json` the game keeps using the procedural characters.

## Status

The animation clips are in `public/characters/` (Mixamo, FBX Binary, Without Skin, 30 fps):

| State in the game | File | Length | Playback |
|---|---|---|---|
| idle   | `idle.fbx`     | 9.9 s  | loops |
| walk   | `walking.fbx`  | 1.0 s  | loops, in place; rate follows the walking speed |
| pray   | `praying.fbx`  | 6.7 s  | once (kneels on one knee, joins hands, lowers them), sped up to fit the 5.5 s action |
| ring   | (none)         |        | falls back to `bow` (one bow fitted to the 1.6 s action), then `pray` |
| bow    | `bowing.fbx`   | 2.75 s | standing bow; loops, retimed so three bows fill the 9 s action |
| sit    | `sitting.fbx`  | single pose | cross-legged on the ground, held |
| crouch | `kneeling.fbx` | 2.75 s | once, kneels down and holds the pose; fitted to the 2.2 s action |
| toss   | `throwing.fbx` | 2.2 s  | once; fitted to the 1.3 s action (hand highest at about 0.45 s, when the ribbon is released) |
| talk   | `talking.fbx`  | 3.9 s  | loops (not used by the player yet) |

Models:

- **Abbot** (`abbot.glb`, used by the abbot NPC): Tripo model rigged with Mixamo's auto-rigger (28 bones,
  `mixamorig*` names, downloaded *With Skin* together with a walking clip, which is used as `abbot.glb#walk`).
  Converted from FBX to glTF (three.js FBXLoader + GLTFExporter, then glTF-Transform: weld, simplify to
  ~29k vertices, meshopt compression, WebP textures: 2048 px base colour, 1024 px normal map; matte
  material, roughness 0.85, metalness 0). The base colour was retouched in texture space: closed,
  downcast eyes, eyebrows, a small calm smile and a soft shadow under the nose were painted onto the face,
  and grey-blue patches on the hands, chin/neck and feet were repainted with the skin tone. 610 KB.
- **Visitor: still missing** (a Mixamo character downloaded *With Skin*). Until a `visitor` entry exists in
  `characters.json`, the player keeps the procedural figure.

`public/characters/characters.json` currently lists only the abbot; `characters.example.json` shows a
visitor entry.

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
  covers at normal playback, used to keep the steps in sync with the movement.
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
