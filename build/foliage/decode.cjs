// Decodes one KTX2 image of a GLB (or a .ktx2 file) to raw RGBA with the Basis transcoder.
// usage: node decode.cjs <file.glb|file.ktx2> <image index> <output name> [mip level]
// The transcoder in public/basis is an ES-module-incompatible CommonJS file: copy it next to this
// script as basis.cjs first (cp ../../public/basis/basis_transcoder.js basis.cjs).
const fs = require('fs')
const path = require('path')
const BASIS = require('./basis.cjs')
;(async () => {
  const M = await BASIS({ wasmBinary: fs.readFileSync(path.join(__dirname, '../../public/basis/basis_transcoder.wasm')) })
  M.initializeBasis()
  const [file, which, out] = process.argv.slice(2)
  const b = fs.readFileSync(file)
  let data = b
  if (file.endsWith('.glb')) {
    const len = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + len)); const bin = 20 + len + 8
    const bv = j.bufferViews[j.images[+which].bufferView]
    data = b.slice(bin + (bv.byteOffset || 0), bin + (bv.byteOffset || 0) + bv.byteLength)
  }
  const k = new M.KTX2File(new Uint8Array(data))
  k.startTranscoding()
  const w = k.getWidth(), h = k.getHeight()
  const lvl = +(process.argv[5] || 0)
  const info = k.getImageLevelInfo(lvl, 0, 0)
  const size = k.getImageTranscodedSizeInBytes(lvl, 0, 0, 13) // RGBA32
  const dst = new Uint8Array(size)
  k.transcodeImage(dst, lvl, 0, 0, 13, 0, -1, -1)
  fs.writeFileSync(out + '.rgba', dst)
  console.log(JSON.stringify({ w: info.origWidth, h: info.origHeight, hasAlpha: k.getHasAlpha() }))
})()
