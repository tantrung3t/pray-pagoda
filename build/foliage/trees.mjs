// Rebuilds the jacaranda tree LODs (see public/models/CREDITS.md). Pipeline, run in a scratch folder
// with `npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4
// meshoptimizer@1 ktx2-encoder@0.6` and the original models of commit c738036:
//   node decode.cjs jacaranda_tree.glb 6 leaf0            # the leaf atlas (2048x1024) as raw RGBA
//   python3 dilate.py leaf0.rgba 2048 1024 leaf0_fill      # fill transparent texels (numpy, Pillow)
//   node encode.mjs leaf0_fill.rgba 2048 1024 leaf.ktx2 etc1s
//   node trees.mjs <originals dir> <output dir> leaf.ktx2
//
// What it does:
//  - LOD0: the leaf atlas is replaced by a copy whose transparent texels carry the colour of the
//    neighbouring leaves (no dark fringes from filtering/mipmaps).
//  - LOD1 / LOD2: no textures of their own (the app shares LOD0's materials), wood simplified.
import fs from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune, compactPrimitive } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

// usage: node trees.mjs <dir with the original jacaranda_tree(_lod1).glb> <output dir> <leaf atlas .ktx2>
const [SRC, OUT, ATLAS] = process.argv.slice(2).map((p, i) => (i < 2 && !p.endsWith('/') ? p + '/' : p))
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const count = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives().map((p) => `${p.getMaterial()?.getName()}:${(p.getIndices()?.getCount() ?? 0) / 3}`)).join(' ')

/**
 * Simplifies a primitive on its positions alone: vertices that share a position are merged first
 * (the wood is split along every UV/normal seam, which stops an attribute-aware simplifier early).
 * Fine for distant LODs, where a stretched texture along a seam cannot be seen.
 */
function reduce(prim, ratio) {
  const pos = prim.getAttribute('POSITION')
  const n = pos.getCount()
  const P = new Float32Array(n * 3)
  const v = [0, 0, 0]
  for (let i = 0; i < n; i++) P.set(pos.getElement(i, v), i * 3)
  const canon = new Uint32Array(n)
  const seen = new Map()
  for (let i = 0; i < n; i++) {
    const k = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2]
    if (!seen.has(k)) seen.set(k, i)
    canon[i] = seen.get(k)
  }
  const src = prim.getIndices().getArray()
  // drop degenerate and duplicated triangles (the trunk holds many of both)
  const tris = new Set()
  const kept = []
  // the triangles kept, with their original vertices (for ratio 1: only duplicates are removed and
  // every UV/normal seam stays intact)
  const original = []
  for (let i = 0; i < src.length; i += 3) {
    const a = canon[src[i]], b = canon[src[i + 1]], c = canon[src[i + 2]]
    if (a === b || b === c || a === c) continue
    const key = [a, b, c].sort((x, y) => x - y).join(',')
    if (tris.has(key)) continue
    tris.add(key)
    kept.push(a, b, c)
    original.push(src[i], src[i + 1], src[i + 2])
  }
  const idx = new Uint32Array(kept)
  console.log('   unique triangles', src.length / 3, '->', idx.length / 3)
  const target = Math.floor((src.length * ratio) / 3) * 3
  let [out, err] = ratio >= 1 ? [new Uint32Array(original), 0] : MeshoptSimplifier.simplify(idx, P, 3, target, 1, [])
  // pieces the topology-preserving simplifier cannot reduce further: cluster vertices instead
  if (out.length > target * 1.3) [out, err] = MeshoptSimplifier.simplifySloppy(idx, P, 3, null, target, 1)
  prim.getIndices().setArray(n > 65535 ? out : new Uint16Array(out))
  compactPrimitive(prim)
  console.log('  ', prim.getMaterial().getName(), src.length / 3, '->', out.length / 3, 'err', err.toFixed(4))
}

async function lighter(file, ratios) {
  const doc = await io.read(SRC + 'jacaranda_tree_lod1.glb')
  // the app replaces these materials by LOD0's, so the textures would only be downloaded for nothing
  for (const m of doc.getRoot().listMaterials()) {
    m.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null)
  }
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const name = prim.getMaterial().getName()
      const ratio = ratios[name]
      if (!ratio) continue
      reduce(prim, ratio)
    }
  }
  // keep the UVs: the shared materials still sample textures with them
  await doc.transform(prune({ keepAttributes: true }))
  doc.getRoot().listExtensionsUsed().find((e) => e.extensionName === 'KHR_texture_basisu')?.dispose()
  await io.write(OUT + file, doc)
  console.log(file, count(doc), fs.statSync(OUT + file).size)
}
// LOD0: new leaf atlas
{
  const doc = await io.read(SRC + 'jacaranda_tree.glb')
  const leaves = doc.getRoot().listMaterials().find((m) => m.getName() === 'jacaranda_tree_leaves')
  leaves.getBaseColorTexture().setImage(new Uint8Array(fs.readFileSync(ATLAS)))
  // the wood holds every triangle twice (once per winding); the material is double-sided anyway
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) if (!/leaves/.test(prim.getMaterial().getName())) reduce(prim, 1)
  await doc.transform(prune({ keepAttributes: true }))
  await io.write(OUT + 'jacaranda_tree.glb', doc)
  console.log('lod0', count(doc))
}

await lighter('jacaranda_tree_lod1.glb', { jacaranda_tree_trunk: 0.35, jacaranda_tree_branches: 0.45 })
await lighter('jacaranda_tree_lod2.glb', { jacaranda_tree_trunk: 0.1, jacaranda_tree_branches: 0.15 })
