# Model credits

All models in this folder come from [Poly Haven](https://polyhaven.com) and are licensed **CC0 1.0** (public domain).
They were simplified and compressed (meshopt geometry, KTX2 textures; normal maps and small props at 512 px). The jacaranda's millions of individual leaflets were replaced by large crossed foliage cards textured with leaf clusters composed from its own leaf atlas.

The jacaranda's leaf atlas has its transparent texels filled with the colour of the nearest leaves
(push-pull), so texture filtering and mipmaps never blend leaf edges with black (dark fringes). Its wood
stored every triangle twice (once per winding, under a double-sided material); the copies were removed.
`jacaranda_tree_lod1.glb` (from 30 m on high quality) and `jacaranda_tree_lod2.glb` (from 60 m) have
simplified wood and no textures of their own: the app gives them the full model's materials
(src/scene/Vegetation.tsx). The scripts that made them are in `build/foliage/`.

| File | Poly Haven asset |
|---|---|
| jacaranda_tree.glb, jacaranda_tree_lod1.glb, jacaranda_tree_lod2.glb | jacaranda_tree |
| shrub_03.glb | shrub_03 |
| shrub_04.glb | shrub_04 |
| fern_02.glb | fern_02 |
| boulder_01.glb | boulder_01 |
| rock_moss_set_01.glb | rock_moss_set_01 |

`public/textures/waternormals.jpg` is from the three.js examples (MIT licence).

`buddha.glb` is the project owner's own model (patinated bronze seated Buddha); recompressed from Draco to meshopt.
