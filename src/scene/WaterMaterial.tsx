import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { world } from '../lib/world'
import { assetUrl } from '../lib/assetUrl'
import { useStore } from '../store'
import { QUALITY } from '../lib/quality'

const normals = new THREE.TextureLoader().load(assetUrl('textures/waternormals.jpg'))
normals.wrapS = normals.wrapT = THREE.RepeatWrapping

/**
 * Water surface: glossy PBR material that reflects the sky environment, with two layers of
 * scrolling normal maps for ripples. `flow` moves the ripples like a current: its velocity in m/s
 * along the mesh's +u / +v directions. `uvPerMeter` is the mesh's UV scale (UV units per metre),
 * used to turn that velocity into a texture scroll speed.
 */
export function WaterMaterial({
  flow = [0, 0],
  uvPerMeter = 1,
  opacity = 0.88,
  deep = '#1d3b33',
  repeat = 0.25,
}: {
  flow?: [number, number]
  uvPerMeter?: number
  opacity?: number
  deep?: string
  repeat?: number
}) {
  // the clear-coat layer (a second specular lobe with its own ripples) is left out on low quality
  const clearcoat = QUALITY[useStore((s) => s.quality)].waterClearcoat
  const mat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      color: deep,
      roughness: 0.06,
      metalness: 0,
      transparent: true,
      opacity,
      envMapIntensity: 0.9,
      normalMap: normals,
      normalScale: new THREE.Vector2(0.35, 0.35),
      clearcoat: clearcoat ? 1 : 0,
      clearcoatRoughness: 0.05,
      clearcoatNormalMap: normals.clone(),
      clearcoatNormalScale: new THREE.Vector2(0.25, 0.25),
    })
    m.normalMap = normals.clone()
    m.normalMap.wrapS = m.normalMap.wrapT = THREE.RepeatWrapping
    m.clearcoatNormalMap!.wrapS = m.clearcoatNormalMap!.wrapT = THREE.RepeatWrapping
    m.normalMap.repeat.set(repeat, repeat)
    m.clearcoatNormalMap!.repeat.set(repeat * 2.3, repeat * 2.3)
    m.normalMap.needsUpdate = true
    m.clearcoatNormalMap!.needsUpdate = true
    return m
  }, [deep, opacity, repeat, clearcoat])
  useEffect(() => () => mat.dispose(), [mat])
  const base = useMemo(() => new THREE.Color(deep), [deep])
  useFrame((_, dt) => {
    const a = mat.normalMap!.offset
    const b = mat.clearcoatNormalMap!.offset
    // current in texture units per second; raising a texture's offset moves the visible pattern
    // towards -u / -v, so the current is subtracted to carry the ripples along +flow
    const fu = flow[0] * uvPerMeter * repeat
    const fv = flow[1] * uvPerMeter * repeat
    // the small constant terms are a gentle shimmer that also keeps still water alive
    a.x += (0.012 - fu) * dt
    a.y += (0.008 - fv) * dt
    // the finer clearcoat layer (2.3x the tiling) rides the current 1.3x faster, for parallax
    b.x -= (0.009 + fu * 2.3 * 1.3) * dt
    b.y += (0.013 - fv * 2.3 * 1.3) * dt
    mat.color.copy(base).multiplyScalar(1 - world.night * 0.6)
  })
  return <primitive object={mat} attach="material" />
}
