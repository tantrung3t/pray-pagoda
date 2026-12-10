// One shared canvas atlas for everything painted inside the main hall: the gilded boards (hoanh phi,
// cau doi), the lacquer wall panels, the carpet, the silk drapes and banners, and a palette of flat
// colours for small props (fruit, flowers, candles, cushions). Every mesh that samples it shares one
// material, so StaticMerge draws all of them in a single call.
//
// A second canvas with the same layout holds roughness (G) and metalness (B), so the gold leaf on the
// boards and panels is metallic while the lacquer and silk around it is not.
import * as THREE from 'three'
import hanziFontUrl from '../../assets/fonts/noto-serif-tc-hall.woff2'

export const ATLAS_W = 2048
export const ATLAS_H = 1024

/** A rectangle of the atlas in pixels (origin at the top left). */
export interface Region {
  x: number
  y: number
  w: number
  h: number
}

/** Hoanh phi (horizontal board) under the front beam. */
export const HOANH_PHI: Region = { x: 0, y: 0, w: 896, h: 224 }
/** The four couplet boards (cau doi), 1:7. */
export const COUPLETS: Region[] = [0, 1, 2, 3].map((i) => ({ x: 896 + i * 128, y: 0, w: 112, h: 784 }))
/** Lacquer wall paintings: lotus pond and bodhi leaves with clouds. */
export const PANELS: Region[] = [0, 1].map((i) => ({ x: 1408 + i * 256, y: 0, w: 240, h: 384 }))
export const CARPET: Region = { x: 0, y: 240, w: 256, h: 184 }
export const SILK: Region = { x: 272, y: 240, w: 256, h: 512 }
export const VALANCE: Region = { x: 0, y: 800, w: 512, h: 96 }
export const BANNER: Region = { x: 544, y: 240, w: 128, h: 512 }

/**
 * Couplet texts in traditional characters, read top to bottom. The first line of each pair
 * (the "upper" line) hangs on the right-hand column as seen from the entrance.
 */
export const COUPLET_TEXT = ['佛日增輝', '法輪常轉', '風調雨順', '國泰民安'] as const
/** Read right to left, as on traditional boards. */
export const HOANH_PHI_TEXT = '佛光普照'

const PALETTE_COLORS = {
  waxRed: '#b8231a',
  waxWhite: '#efe4cc',
  lotusPink: '#eb9db2',
  lotusDeep: '#cf5f84',
  lotusHeart: '#f2d36b',
  leaf: '#4f7d2c',
  leafDark: '#355a1f',
  stem: '#5d7a33',
  orange: '#e8861a',
  pomelo: '#a8bd3c',
  banana: '#e8c53a',
  mango: '#e0a52a',
  dragonFruit: '#d23d6a',
  apple: '#b5261e',
  grape: '#5b2a5e',
  cushion: '#6f4a1f',
  cushionRed: '#7a1a14',
  ceramic: '#ece9df',
  water: '#a9c3c8',
  tassel: '#b3201a',
  incense: '#7a2a1c',
  ash: '#b9b2a6',
  rope: '#2a1a10',
  placeholder: '#857a6b',
} as const
export type PaletteName = keyof typeof PALETTE_COLORS
const PAL_NAMES = Object.keys(PALETTE_COLORS) as PaletteName[]
const PAL_Y = 960
const PAL_CELL = 32

type Kind = 'gold' | 'lacquer' | 'silk' | 'matte' | 'gloss'
/** roughness, metalness per surface kind (written to the G and B channels of the second canvas) */
const ORM: Record<Kind, [number, number]> = { gold: [0.32, 1], lacquer: [0.42, 0], silk: [0.55, 0], matte: [0.72, 0], gloss: [0.3, 0] }

const FONT = '"HallHanzi", "Noto Serif TC", "Noto Serif CJK TC", "Source Han Serif TC", "PMingLiU", "MingLiU", serif'

function draw(g: CanvasRenderingContext2D, orm: boolean) {
  const style = (kind: Kind, color: string | CanvasGradient) => {
    if (!orm) return color
    const [r, m] = ORM[kind]
    return `rgb(255, ${Math.round(r * 255)}, ${Math.round(m * 255)})`
  }
  const fill = (kind: Kind, color: string | CanvasGradient) => (g.fillStyle = style(kind, color))
  const stroke = (kind: Kind, color: string | CanvasGradient) => (g.strokeStyle = style(kind, color))
  const goldGrad = (r: Region) => {
    const gr = g.createLinearGradient(r.x, r.y, r.x + r.w * 0.3, r.y + r.h)
    gr.addColorStop(0, '#f3d27a')
    gr.addColorStop(0.5, '#d4a443')
    gr.addColorStop(1, '#b8862e')
    return gr
  }
  const frame = (r: Region, bg: string, inset: number, line: number) => {
    fill('lacquer', bg)
    g.fillRect(r.x, r.y, r.w, r.h)
    stroke('gold', goldGrad(r))
    g.lineWidth = line
    g.strokeRect(r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2)
    g.lineWidth = Math.max(1, line * 0.4)
    g.strokeRect(r.x + inset * 2.1, r.y + inset * 2.1, r.w - inset * 4.2, r.h - inset * 4.2)
  }

  g.clearRect(0, 0, ATLAS_W, ATLAS_H)
  // default: matte dark lacquer everywhere (also behind unused texels, so filtering never picks up black)
  fill('lacquer', '#3a0f0a')
  g.fillRect(0, 0, ATLAS_W, ATLAS_H)

  // ---- hoanh phi: black lacquer, double gilt frame, four characters read right to left ----
  {
    const r = HOANH_PHI
    frame(r, '#1c0906', 12, 9)
    // gilt corner brackets
    fill('gold', goldGrad(r))
    for (const [cx, cy] of [[r.x + 34, r.y + 34], [r.x + r.w - 34, r.y + 34], [r.x + 34, r.y + r.h - 34], [r.x + r.w - 34, r.y + r.h - 34]]) {
      g.beginPath()
      g.arc(cx, cy, 9, 0, Math.PI * 2)
      g.fill()
    }
    g.font = `700 ${Math.round(r.h * 0.6)}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const chars = [...HOANH_PHI_TEXT]
    const step = (r.w - 140) / chars.length
    chars.forEach((c, i) => {
      // first character on the right
      const x = r.x + r.w - 70 - step * (i + 0.5)
      g.fillText(c, x, r.y + r.h / 2 + 4)
    })
  }

  // ---- couplets: red lacquer, gilt frame, four characters top to bottom ----
  COUPLETS.forEach((r, i) => {
    frame(r, '#5a120c', 7, 5)
    fill('gold', goldGrad(r))
    g.font = `700 ${Math.round(r.w * 0.68)}px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const chars = [...COUPLET_TEXT[i]]
    const top = r.y + 70
    const step = (r.h - 140) / chars.length
    chars.forEach((c, k) => g.fillText(c, r.x + r.w / 2, top + step * (k + 0.5) + 3))
    // a small gilt lotus mark above and below the text
    for (const y of [r.y + 36, r.y + r.h - 36]) {
      g.beginPath()
      g.ellipse(r.x + r.w / 2, y, 14, 7, 0, 0, Math.PI * 2)
      g.fill()
    }
  })

  // ---- lacquer wall paintings (son mai): gold leaf on black, red inner border ----
  PANELS.forEach((r, i) => {
    fill('lacquer', '#140705')
    g.fillRect(r.x, r.y, r.w, r.h)
    stroke('lacquer', '#7a1a12')
    g.lineWidth = 10
    g.strokeRect(r.x + 9, r.y + 9, r.w - 18, r.h - 18)
    stroke('gold', goldGrad(r))
    g.lineWidth = 3
    g.strokeRect(r.x + 18, r.y + 18, r.w - 36, r.h - 36)
    const gold = goldGrad(r)
    fill('gold', gold)
    stroke('gold', gold)
    const cx = r.x + r.w / 2
    if (i === 0) {
      // lotus pond: leaves, stems, two open flowers and a bud
      g.lineWidth = 3
      for (const [x0, y0, x1, y1] of [[cx - 30, r.y + 330, cx - 22, r.y + 150], [cx + 34, r.y + 330, cx + 40, r.y + 205], [cx, r.y + 335, cx + 4, r.y + 110], [cx - 70, r.y + 335, cx - 62, r.y + 255]]) {
        g.beginPath()
        g.moveTo(x0, y0)
        g.quadraticCurveTo(x0 + 18, (y0 + y1) / 2, x1, y1)
        g.stroke()
      }
      const flower = (x: number, y: number, s: number) => {
        for (let k = -3; k <= 3; k++) {
          g.save()
          g.translate(x, y)
          g.rotate(k * 0.36)
          g.beginPath()
          g.ellipse(0, -s * 0.55, s * 0.22, s * 0.55, 0, 0, Math.PI * 2)
          g.fill()
          g.restore()
        }
      }
      flower(cx + 4, r.y + 108, 46)
      flower(cx - 22, r.y + 152, 32)
      // bud
      g.beginPath()
      g.ellipse(cx + 40, r.y + 192, 10, 18, 0.2, 0, Math.PI * 2)
      g.fill()
      // leaves (with veins left in lacquer)
      for (const [x, y, rx, ry] of [[cx + 48, r.y + 262, 44, 16], [cx - 62, r.y + 250, 38, 14], [cx - 8, r.y + 300, 56, 18]]) {
        g.beginPath()
        g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
        g.fill()
        stroke('lacquer', '#140705')
        g.lineWidth = 2
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + Math.cos(a) * rx * 0.9, y + Math.sin(a) * ry * 0.9)
          g.stroke()
        }
        stroke('gold', gold)
      }
      // water lines
      g.lineWidth = 2
      for (let k = 0; k < 3; k++) {
        g.beginPath()
        for (let x = r.x + 30; x <= r.x + r.w - 30; x += 6) g.lineTo(x, r.y + 340 + k * 10 + Math.sin(x * 0.08 + k) * 3)
        g.stroke()
      }
    } else {
      // bodhi leaves among clouds
      const leaf = (x: number, y: number, s: number, a: number) => {
        g.save()
        g.translate(x, y)
        g.rotate(a)
        g.beginPath()
        g.moveTo(0, -s * 1.4)
        g.bezierCurveTo(s * 0.2, -s * 0.9, s * 0.9, -s * 0.6, s * 0.8, 0)
        g.bezierCurveTo(s * 0.7, s * 0.5, s * 0.2, s * 0.6, 0, s * 0.8)
        g.bezierCurveTo(-s * 0.2, s * 0.6, -s * 0.7, s * 0.5, -s * 0.8, 0)
        g.bezierCurveTo(-s * 0.9, -s * 0.6, -s * 0.2, -s * 0.9, 0, -s * 1.4)
        g.fill()
        stroke('lacquer', '#140705')
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(0, -s * 1.2)
        g.lineTo(0, s * 0.7)
        g.stroke()
        stroke('gold', gold)
        g.restore()
      }
      leaf(cx, r.y + 150, 44, 0)
      leaf(cx - 52, r.y + 230, 26, -0.6)
      leaf(cx + 54, r.y + 236, 26, 0.6)
      // curling clouds
      g.lineWidth = 4
      const cloud = (x: number, y: number, s: number, dir: number) => {
        g.beginPath()
        for (let t = 0; t < 4 * Math.PI; t += 0.15) {
          const rr = s * (1 - t / (4 * Math.PI))
          g.lineTo(x + dir * Math.cos(t) * rr, y + Math.sin(t) * rr * 0.7)
        }
        g.stroke()
      }
      cloud(cx - 60, r.y + 70, 22, 1)
      cloud(cx + 62, r.y + 78, 20, -1)
      cloud(cx - 40, r.y + 320, 24, -1)
      cloud(cx + 44, r.y + 312, 22, 1)
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(r.x + 34, r.y + 300)
      g.bezierCurveTo(cx - 30, r.y + 270, cx + 30, r.y + 350, r.x + r.w - 34, r.y + 300)
      g.stroke()
    }
  })

  // ---- carpet: deep red with gilt-yellow borders and a lotus medallion (repeats along the aisle) ----
  {
    const r = CARPET
    fill('matte', '#7f1611')
    g.fillRect(r.x, r.y, r.w, r.h)
    fill('matte', '#5e0e0b')
    g.fillRect(r.x + 34, r.y, r.w - 68, r.h)
    fill('matte', '#93682a')
    g.fillRect(r.x + 14, r.y, 10, r.h)
    g.fillRect(r.x + r.w - 24, r.y, 10, r.h)
    g.fillRect(r.x + 30, r.y, 3, r.h)
    g.fillRect(r.x + r.w - 33, r.y, 3, r.h)
    const cx = r.x + r.w / 2
    const cy = r.y + r.h / 2
    for (let k = 0; k < 8; k++) {
      g.save()
      g.translate(cx, cy)
      g.rotate((k / 8) * Math.PI * 2)
      g.beginPath()
      g.ellipse(0, -15, 6, 13, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
    fill('matte', '#5e0e0b')
    g.beginPath()
    g.arc(cx, cy, 6, 0, Math.PI * 2)
    g.fill()
  }

  // ---- silk drapes: red with gold borders and a gold band near the hem ----
  {
    const r = SILK
    const gr = g.createLinearGradient(r.x, 0, r.x + r.w, 0)
    gr.addColorStop(0, '#8d160f')
    gr.addColorStop(0.5, '#a91d14')
    gr.addColorStop(1, '#8d160f')
    fill('silk', gr)
    g.fillRect(r.x, r.y, r.w, r.h)
    fill('gold', goldGrad(r))
    g.fillRect(r.x + 6, r.y, 14, r.h)
    g.fillRect(r.x + r.w - 20, r.y, 14, r.h)
    g.fillRect(r.x, r.y + r.h - 46, r.w, 12)
    g.fillRect(r.x, r.y + r.h - 26, r.w, 5)
  }

  // ---- valance: red with a gilt top band and a scalloped gold fringe ----
  {
    const r = VALANCE
    fill('silk', '#9b1a12')
    g.fillRect(r.x, r.y, r.w, r.h)
    fill('gold', goldGrad(r))
    g.fillRect(r.x, r.y + 6, r.w, 10)
    for (let x = r.x; x < r.x + r.w; x += 32) {
      g.beginPath()
      g.arc(x + 16, r.y + r.h - 22, 14, 0, Math.PI)
      g.fill()
    }
    g.fillRect(r.x, r.y + r.h - 24, r.w, 4)
  }

  // ---- banner (phuon): yellow silk with a red border and a swallow-tail hem (cut out with alpha) ----
  {
    const r = BANNER
    fill('silk', '#c4952f')
    g.fillRect(r.x, r.y, r.w, r.h)
    fill('silk', '#a21c13')
    g.fillRect(r.x, r.y, 12, r.h)
    g.fillRect(r.x + r.w - 12, r.y, 12, r.h)
    g.fillRect(r.x, r.y, r.w, 16)
    g.fillRect(r.x, r.y + r.h - 70, r.w, 10)
    // lotus medallion and stacked lozenges down the centre
    const cx = r.x + r.w / 2
    for (let k = 0; k < 5; k++) {
      g.save()
      g.translate(cx, r.y + 70)
      g.rotate((k - 2) * 0.42)
      g.beginPath()
      g.ellipse(0, -14, 8, 18, 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
    for (let k = 0; k < 4; k++) {
      const y = r.y + 150 + k * 70
      g.beginPath()
      g.moveTo(cx, y - 20)
      g.lineTo(cx + 14, y)
      g.lineTo(cx, y + 20)
      g.lineTo(cx - 14, y)
      g.closePath()
      g.fill()
    }
    if (!orm) {
      // swallow-tail cut: transparent notch at the bottom centre
      g.save()
      g.globalCompositeOperation = 'destination-out'
      g.beginPath()
      g.moveTo(r.x + 2, r.y + r.h)
      g.lineTo(cx, r.y + r.h - 54)
      g.lineTo(r.x + r.w - 2, r.y + r.h)
      g.closePath()
      g.fill()
      g.restore()
    }
  }

  // ---- palette ----
  PAL_NAMES.forEach((name, i) => {
    fill(name === 'ceramic' || name === 'waxWhite' || name === 'waxRed' ? 'gloss' : 'matte', PALETTE_COLORS[name])
    g.fillRect(i * PAL_CELL, PAL_Y, PAL_CELL, PAL_CELL)
  })
}

function makeCanvas() {
  const c = document.createElement('canvas')
  c.width = ATLAS_W
  c.height = ATLAS_H
  return c
}

const colorCanvas = makeCanvas()
const ormCanvas = makeCanvas()

function texture(c: HTMLCanvasElement, srgb: boolean) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export const atlasColor = texture(colorCanvas, true)
export const atlasOrm = texture(ormCanvas, false)

function repaint() {
  draw(colorCanvas.getContext('2d')!, false)
  draw(ormCanvas.getContext('2d')!, true)
  atlasColor.needsUpdate = true
  atlasOrm.needsUpdate = true
}
repaint()

// The characters come from a tiny subset of Noto Serif TC (SIL Open Font License, only the 19 glyphs
// used here); the atlas is painted again once it has loaded, since few devices have such a font.
if (typeof FontFace !== 'undefined') {
  new FontFace('HallHanzi', `url(${hanziFontUrl}) format("woff2")`, { weight: '700' })
    .load()
    .then((f) => {
      document.fonts.add(f)
      repaint()
    })
    .catch(() => {
      // keep the system-font rendering
    })
}

/** Maps a geometry's [0, 1] UVs into an atlas region (in place). */
export function toRegion<T extends THREE.BufferGeometry>(geo: T, r: Region): T {
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    uv.setXY(i, (r.x + u * r.w) / ATLAS_W, 1 - (r.y + (1 - v) * r.h) / ATLAS_H)
  }
  uv.needsUpdate = true
  return geo
}

/** Gives every vertex the UV of a palette colour (in place): a flat colour from the shared atlas. */
export function paint<T extends THREE.BufferGeometry>(geo: T, name: PaletteName): T {
  const i = PAL_NAMES.indexOf(name)
  const u = (i * PAL_CELL + PAL_CELL / 2) / ATLAS_W
  const v = 1 - (PAL_Y + PAL_CELL / 2) / ATLAS_H
  let uv = geo.attributes.uv as THREE.BufferAttribute | undefined
  if (!uv) {
    uv = new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)
    geo.setAttribute('uv', uv)
  }
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u, v)
  uv.needsUpdate = true
  return geo
}
