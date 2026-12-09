import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { world } from '../lib/world'
import { BANYAN } from '../lib/layout'
import { RealTree, rockGeometry } from './Vegetation'

function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/** Large tree (photo-scanned); `scale` 1 is about 9 m tall. */
export function Tree({ position, scale = 1, seed = 1, shadows = true }: { position: [number, number, number]; scale?: number; seed?: number; dark?: boolean; shadows?: boolean }) {
  return <RealTree position={position} size={9 * scale} seed={seed} shadows={shadows} />
}

const BAMBOO_STALK = new THREE.CylinderGeometry(0.04, 0.06, 1, 5)
const BAMBOO_LEAVES = new THREE.IcosahedronGeometry(0.6, 0)
const BAMBOO_MATERIAL = new THREE.MeshStandardMaterial({ color: '#7d9a3c', roughness: 0.6 })

/** Bamboo clump: stalks and leaf tufts instanced (two draw calls per clump instead of two per stalk). */
export function Bamboo({ position, count = 9, seed = 3 }: { position: [number, number, number]; count?: number; seed?: number }) {
  const { stalks, leaves } = useMemo(() => {
    const r = rng(seed * 7919)
    const stalks = new THREE.InstancedMesh(BAMBOO_STALK, BAMBOO_MATERIAL, count)
    const leaves = new THREE.InstancedMesh(BAMBOO_LEAVES, M.leaf, count)
    const base = new THREE.Object3D()
    const part = new THREE.Object3D()
    base.add(part)
    for (let i = 0; i < count; i++) {
      const x = (r() - 0.5) * 1.6
      const z = (r() - 0.5) * 1.6
      const h = 4.5 + r() * 3
      const lean = (r() - 0.5) * 0.15
      base.position.set(x, 0, z)
      base.rotation.set(lean, 0, -lean)
      part.position.set(0, h / 2, 0)
      part.scale.set(1, h, 1)
      base.updateMatrixWorld(true)
      stalks.setMatrixAt(i, part.matrixWorld)
      part.position.set(0, h - 0.4, 0)
      part.scale.set(0.7, 1.4, 0.7)
      base.updateMatrixWorld(true)
      leaves.setMatrixAt(i, part.matrixWorld)
    }
    stalks.computeBoundingSphere()
    leaves.computeBoundingSphere()
    leaves.castShadow = true
    return { stalks, leaves }
  }, [count, seed])
  useEffect(
    () => () => {
      stalks.dispose()
      leaves.dispose()
    },
    [stalks, leaves],
  )
  return (
    <group position={position}>
      <primitive object={stalks} />
      <primitive object={leaves} />
    </group>
  )
}

/** Rolling hills and mountains around the valley, fading into the haze. */
export function Mountains() {
  const geom = useMemo(() => {
    const g = new THREE.RingGeometry(70, 320, 160, 40)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position as THREE.BufferAttribute
    const n = (x: number, z: number) => Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) + 0.5 * Math.sin(x * 0.053 + z * 0.041) + 0.25 * Math.sin(x * 0.11 - z * 0.13 + 2)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const d = Math.hypot(x, z)
      const rise = THREE.MathUtils.smoothstep(d, 70, 170)
      const h = (n(x, z) * 0.5 + 0.6) * rise * (18 + 50 * THREE.MathUtils.smoothstep(d, 120, 300))
      p.setY(i, Math.max(-1, h - 1))
    }
    g.computeVertexNormals()
    return g
  }, [])
  return <mesh geometry={geom} material={M.mountain} receiveShadow />
}

/** Fireflies, only visible at night. */
export function Fireflies({ center, radius = 8, count = 60 }: { center: [number, number, number]; radius?: number; count?: number }) {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const p = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * radius * 2
      p[i * 3 + 1] = 0.3 + Math.random() * 2
      p[i * 3 + 2] = (Math.random() - 0.5) * radius * 2
      seed[i] = Math.random() * 100
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [count, radius])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 1 } }), [])
  useFrame(({ gl }, dt) => {
    if (!mat.current) return
    mat.current.uniforms.uTime.value += dt
    mat.current.uniforms.uNight.value = world.night
    mat.current.uniforms.uScale.value = gl.domElement.height / 0.93
  })
  return (
    <points geometry={geom} position={center} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        vertexShader={/* glsl */ `
          attribute float aSeed;
          uniform float uTime; uniform float uScale;
          varying float vBlink;
          void main(){
            vec3 p = position;
            p.x += sin(uTime*0.3 + aSeed)*0.8;
            p.y += sin(uTime*0.5 + aSeed*2.0)*0.3;
            p.z += cos(uTime*0.25 + aSeed*3.0)*0.8;
            vec4 mv = modelViewMatrix*vec4(p,1.0);
            gl_Position = projectionMatrix*mv;
            gl_PointSize = uScale*0.09/-mv.z;
            vBlink = pow(0.5+0.5*sin(uTime*2.0 + aSeed*5.0), 3.0);
          }`}
        fragmentShader={/* glsl */ `
          uniform float uNight; varying float vBlink;
          void main(){
            float d = length(gl_PointCoord-0.5);
            float a = smoothstep(0.5,0.0,d);
            gl_FragColor = vec4(vec3(1.6,1.8,0.6)*a, a*vBlink*uNight);
          }`}
      />
    </points>
  )
}

/** Scattered decorative rocks. */
export function Rocks({ items }: { items: [number, number, number][] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    items.forEach(([x, z, s], i) => {
      o.position.set(x, s * 0.3, z)
      o.rotation.set(Math.random(), Math.random() * 3, Math.random())
      o.scale.set(s * 1.2, s * 0.8, s)
      o.updateMatrix()
      ref.current!.setMatrixAt(i, o.matrix)
    })
    ref.current!.instanceMatrix.needsUpdate = true
  }, [items])
  return (
    <instancedMesh ref={ref} args={[rockGeometry(3), undefined, items.length]} material={M.rock} castShadow receiveShadow />
  )
}


/** Old banyan tree (cay da): a scanned canopy, a thick trunk and curtains of aerial roots. */
export function Banyan() {
  const roots = useMemo(() => {
    const r = rng(777)
    return Array.from({ length: 46 }, () => {
      const a = r() * Math.PI * 2
      const d = 1.4 + r() * 4.2
      const len = 1.5 + r() * 3.5
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, top: 5.4 - d * 0.18, len }
    })
  }, [])
  return (
    <group position={BANYAN}>
      <RealTree position={[0, 0, 0]} size={13} seed={4} />
      {/* massive trunk with buttress roots and old aerial roots grown into pillars */}
      <mesh position={[0, 1.8, 0]} material={M.trunk} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 1.0, 3.6, 12]} />
      </mesh>
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2
        return (
          <group key={i} position={[Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95]} rotation={[0, -a, 0]}>
            <mesh position={[0, 0.4, 0]} rotation={[0, 0, 0.6]} scale={[1, 1, 0.4]} material={M.trunk} castShadow>
              <coneGeometry args={[0.42, 1.3, 7]} />
            </mesh>
          </group>
        )
      })}
      {[[1.4, 0.8, 0.12], [-1.1, 1.3, -0.1], [0.3, -1.6, 0.08]].map(([x, z, lean], i) => (
        <mesh key={i} position={[x, 2.4, z]} rotation={[lean, 0, -lean]} material={M.trunk} castShadow>
          <cylinderGeometry args={[0.16, 0.26, 4.8, 8]} />
        </mesh>
      ))}
      {roots.map((rt, i) => (
        <mesh key={i} position={[rt.x, rt.top - rt.len / 2, rt.z]} material={M.trunk}>
          <cylinderGeometry args={[0.012, 0.022, rt.len, 4]} />
        </mesh>
      ))}
    </group>
  )
}
