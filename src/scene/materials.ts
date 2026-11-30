import * as THREE from 'three'
import { pbr, pbrUv } from './pbr'

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}





export const M = {
  /** curved roof surfaces (UVs laid out in metres) */
  tile: pbrUv('roof', { repeat: [0.42, 0.42], normalScale: 1.3, side: THREE.DoubleSide, tint: '#c9b3a4' }),
  /** ridges, caps and other roof-tile coloured solids */
  tileSolid: pbr('roof', { scale: 1.2, tint: '#b49c8c' }),
  lacquer: pbr('paintedwood', { tint: '#8e1d16', detail: 0.85, roughness: 0.72, scale: 1.4 }),
  wood: pbr('wood', { tint: '#6d4429', detail: 0.75, scale: 1.6, roughness: 0.85 }),
  darkWood: pbr('wood', { tint: '#3d2617', detail: 0.75, scale: 1.6, roughness: 0.8 }),
  gold: new THREE.MeshStandardMaterial({ color: '#d2a645', metalness: 1, roughness: 0.28 }),
  bronze: new THREE.MeshStandardMaterial({ color: '#7a5a32', metalness: 1, roughness: 0.38 }),
  stone: pbr('stonewall', { scale: 1.6, tint: '#d9d2c6' }),
  stonePlain: pbr('rock', { scale: 1.3, tint: '#c8c2b6', detail: 0.5 }),
  wall: pbr('plaster', { tint: '#d1a456', detail: 0.85, scale: 2.6, normalScale: 0.8 }),
  grass: pbr('grass', { scale: 3.2, tint: '#d6e0c6', ao: 0.6 }),
  ground: pbr('ground', { scale: 3, ao: 0.6 }),
  floor: pbr('tiles', { scale: 1.2, tint: '#8a4a32', normalScale: 0.8, roughness: 0.75 }),
  courtyard: pbr('tiles', { scale: 2.4, tint: '#c4b2a0', normalScale: 1.2 }),
  path: pbr('paving', { scale: 1.8, normalScale: 1.2 }),
  ash: new THREE.MeshStandardMaterial({ color: '#b9b2a6', roughness: 1 }),
  stub: new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.7 }),
  incense: new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: '#3f6b2a', roughness: 0.9, flatShading: true }),
  leafDark: new THREE.MeshStandardMaterial({ color: '#2f5321', roughness: 0.9, flatShading: true }),
  trunk: pbr('bark', { scale: 1.1, tint: '#cdbba8' }),
  rock: pbr('rock', { scale: 1.4, tint: '#d4cfc4' }),
  mountain: pbr('ground', { scale: 30, tint: '#8a9a78', ao: 0.3, normalScale: 2 }),
}

export function plaqueTexture(text: string, w = 512, h = 128) {
  return canvasTexture(
    w,
    h,
    (g) => {
      g.fillStyle = '#2a120c'
      g.fillRect(0, 0, w, h)
      g.strokeStyle = '#d2a645'
      g.lineWidth = 8
      g.strokeRect(8, 8, w - 16, h - 16)
      g.fillStyle = '#e8c15e'
      g.font = `600 ${Math.floor(h * 0.42)}px "Noto Serif", Georgia, serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(text, w / 2, h / 2 + 4)
    },
    false,
  )
}

/** Vertical board texture: one word per line, top to bottom. */
export function verticalTexture(text: string, w = 96, h = 768) {
  return canvasTexture(
    w,
    h,
    (g) => {
      g.fillStyle = '#5a140e'
      g.fillRect(0, 0, w, h)
      g.strokeStyle = '#d2a645'
      g.lineWidth = 6
      g.strokeRect(6, 6, w - 12, h - 12)
      g.fillStyle = '#ecc860'
      const words = text.split(/\s+/)
      const size = Math.min(w * 0.42, (h - 40) / words.length / 1.35)
      g.font = `600 ${Math.floor(size)}px "Noto Serif", Georgia, serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const step = (h - 40) / words.length
      words.forEach((word, i) => g.fillText(word, w / 2, 20 + step * (i + 0.5), w - 16))
    },
    false,
  )
}
