import * as THREE from 'three'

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

/** Traditional clay roof tiles: vertical channels + horizontal rows. */
const tileTex = canvasTexture(128, 128, (g) => {
  g.fillStyle = '#6e4a3a'
  g.fillRect(0, 0, 128, 128)
  for (let x = 0; x < 128; x += 16) {
    const grd = g.createLinearGradient(x, 0, x + 16, 0)
    grd.addColorStop(0, '#4c3027')
    grd.addColorStop(0.5, '#8a5c44')
    grd.addColorStop(1, '#4c3027')
    g.fillStyle = grd
    g.fillRect(x, 0, 16, 128)
  }
  g.fillStyle = 'rgba(30,18,12,0.45)'
  for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 128, 2)
  // moss
  for (let i = 0; i < 120; i++) {
    g.fillStyle = `rgba(70,90,50,${Math.random() * 0.18})`
    g.fillRect(Math.random() * 128, Math.random() * 128, 6, 4)
  }
})

const stoneTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#a29a8d'
  g.fillRect(0, 0, 256, 256)
  const s = 64
  for (let y = 0; y < 256; y += s) {
    for (let x = 0; x < 256; x += s) {
      const v = 150 + Math.random() * 30
      g.fillStyle = `rgb(${v},${v - 6},${v - 16})`
      g.fillRect(x + 2, y + 2, s - 4, s - 4)
    }
  }
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(60,55,45,${Math.random() * 0.15})`
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
  }
})

const grassTex = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#5d7a3a'
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 5000; i++) {
    const v = Math.random()
    g.fillStyle = v > 0.5 ? `rgba(120,150,70,0.35)` : `rgba(40,60,25,0.35)`
    g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 4)
  }
})
// ground UVs are in meters (see Ground.tsx)

const wallTex = canvasTexture(128, 128, (g) => {
  g.fillStyle = '#d9b46a'
  g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = `rgba(${120 + Math.random() * 60},${90 + Math.random() * 40},40,${Math.random() * 0.12})`
    g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3)
  }
  // stains near the base of the wall
  const grd = g.createLinearGradient(0, 128, 0, 80)
  grd.addColorStop(0, 'rgba(70,60,40,0.4)')
  grd.addColorStop(1, 'rgba(70,60,40,0)')
  g.fillStyle = grd
  g.fillRect(0, 80, 128, 48)
})

export const M = {
  tile: new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.85, side: THREE.DoubleSide }),
  lacquer: new THREE.MeshStandardMaterial({ color: '#8c1d18', roughness: 0.45 }),
  wood: new THREE.MeshStandardMaterial({ color: '#5a3520', roughness: 0.7 }),
  darkWood: new THREE.MeshStandardMaterial({ color: '#3b2315', roughness: 0.65 }),
  gold: new THREE.MeshStandardMaterial({ color: '#d2a645', metalness: 0.85, roughness: 0.3 }),
  bronze: new THREE.MeshStandardMaterial({ color: '#7a5a32', metalness: 0.8, roughness: 0.38 }),
  stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95 }),
  stonePlain: new THREE.MeshStandardMaterial({ color: '#8f887c', roughness: 0.95 }),
  wall: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 }),
  grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }),
  ash: new THREE.MeshStandardMaterial({ color: '#b9b2a6', roughness: 1 }),
  stub: new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.7 }),
  incense: new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: '#3f6b2a', roughness: 0.9, flatShading: true }),
  leafDark: new THREE.MeshStandardMaterial({ color: '#2f5321', roughness: 0.9, flatShading: true }),
  trunk: new THREE.MeshStandardMaterial({ color: '#5b4632', roughness: 1 }),
  rock: new THREE.MeshStandardMaterial({ color: '#8a857a', roughness: 1, flatShading: true }),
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
