import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { world } from '../lib/world'
import { assetUrl } from '../lib/assetUrl'

const normals = new THREE.TextureLoader().load(assetUrl('textures/waternormals.jpg'))
normals.wrapS = normals.wrapT = THREE.RepeatWrapping

/**
 * Water surface: glossy PBR material that reflects the sky environment, with two layers of
 * scrolling normal maps for ripples. `flow` moves the ripples like a current (m/s).
 */
export function WaterMaterial({ flow = [0, 0], opacity = 0.88, deep = '#1d3b33', repeat = 0.25 }: { flow?: [number, number]; opacity?: number; deep?: string; repeat?: number }) {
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
      clearcoat: 1,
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
  }, [deep, opacity, repeat])
  const base = useMemo(() => new THREE.Color(deep), [deep])
  useFrame((_, dt) => {
    const a = mat.normalMap!.offset
    const b = mat.clearcoatNormalMap!.offset
    a.x += (0.012 + flow[0] * repeat) * dt
    a.y += (0.008 + flow[1] * repeat) * dt
    b.x -= (0.009 - flow[0] * repeat * 2.3) * dt
    b.y += (0.013 + flow[1] * repeat * 2.3) * dt
    mat.color.copy(base).multiplyScalar(1 - world.night * 0.6)
  })
  return <primitive object={mat} attach="material" />
}
