// encode a raw RGBA file to KTX2: node encode.mjs in.rgba w h out.ktx2 etc1s|uastc
import { encodeToKTX2 } from 'ktx2-encoder'
import fs from 'node:fs'
const [inp, w, h, out, mode] = process.argv.slice(2)
const raw = new Uint8Array(fs.readFileSync(inp))
const opts = {
  isUASTC: mode === 'uastc',
  generateMipmap: true,
  isSetKTX2SRGBTransferFunc: true,
  imageDecoder: async () => ({ data: raw, width: +w, height: +h }),
  ...(mode === 'uastc' ? { needSupercompression: true, enableRDO: true, rdoQualityLevel: 1.5, uastcLDRQualityLevel: 2 } : { qualityLevel: 255, compressionLevel: 4 }),
}
const t = Date.now()
const k = await encodeToKTX2(new Uint8Array(4), opts)
fs.writeFileSync(out, k)
console.log(out, k.byteLength, (Date.now() - t) / 1000 + 's')
