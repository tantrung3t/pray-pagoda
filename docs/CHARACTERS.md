# Animated characters (Mixamo)

The player character (and later the monks) can use a rigged, animated model instead of the procedural
figure. Without any files the game keeps using the procedural characters.

## 1. Get the files from Mixamo (free, needs an Adobe account)

1. Go to https://www.mixamo.com and sign in.
2. **Character**: pick one (or upload your own model, e.g. made in MakeHuman/Blender, and let Mixamo rig it).
   Download it once **with skin**: Format `FBX Binary (.fbx)`, Pose `T-pose`. Save it as `visitor.fbx`.
3. **Animations**: for each one below, search, preview on your character, tick **In Place** when the option
   exists, and download **without skin** (`FBX Binary`, Skin: `Without Skin`, 30 fps):

| State in the game | Suggested Mixamo search | File name |
|---|---|---|
| idle  | "Idle" / "Breathing Idle" | `idle.fbx` |
| walk  | "Walking" (In Place) | `walking.fbx` |
| pray  | "Praying" | `praying.fbx` |
| bow   | "Bowing" / "Kneeling" | `bowing.fbx` |
| sit   | "Sitting Idle" (cross-legged if available) | `sitting.fbx` |
| crouch| "Kneeling Down" / "Picking Up" | `kneeling.fbx` |
| toss  | "Throw" / "Throwing" | `throwing.fbx` |
| talk  | "Talking" (optional) | `talking.fbx` |

## 2. Put them in the project

- Copy the files into `public/characters/`.
- Copy `public/characters/characters.example.json` to `public/characters/characters.json` and adjust
  the file names. Any state may be left out: `ring` falls back to `pray`, others fall back to `idle`.
- `height` is the character's height in metres; `rotateY` (radians) turns a model that does not face +z.
- `.glb` files work too, and one `.glb` may hold several clips: write `"file.glb#clipName"`.

Root motion is removed automatically, so clips play in place; the game moves the character itself.

## 3. Optional: smaller downloads

FBX files are large. To convert to compressed glTF, open the model in Blender (File → Import → FBX,
then File → Export → glTF 2.0 `.glb`), or use the open-source FBX2glTF tool, then compress with
`npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress ktx2`.
