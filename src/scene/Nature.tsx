import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { M } from './materials'
import { world } from '../lib/world'

function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/** Low-poly old tree (bodhi / banyan). */
export function Tree({ position, scale = 1, seed = 1, dark = false }: { position: [number, number, number]; scale?: number; seed?: number; dark?: boolean }) {
  const blobs = useMemo(() => {
    const r = rng(seed * 9973)
    return Array.from({ length: 6 }, () => ({
      p: [(r() - 0.5) * 2.6, 3.6 + r() * 1.6, (r() - 0.5) * 2.6] as [number, number, number],
      s: 1.1 + r() * 0.9,
    }))
  }, [seed])
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.5 + seed) * 0.012
  })
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.6, 0]} material={M.trunk} castShadow>
        <cylinderGeometry args={[0.22, 0.38, 3.2, 7]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.5, 3.1, 0.1]} rotation={[0, 0, -s * 0.7]} material={M.trunk}>
          <cylinderGeometry args={[0.08, 0.14, 1.4, 5]} />
        </mesh>
      ))}
      <group ref={ref}>
        {blobs.map((b, i) => (
          <mesh key={i} position={b.p} scale={b.s} material={dark || i % 2 ? M.leafDark : M.leaf} castShadow receiveShadow>
            <icosahedronGeometry args={[1, 1]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Bamboo clump. */
export function Bamboo({ position, count = 9, seed = 3 }: { position: [number, number, number]; count?: number; seed?: number }) {
  const stalks = useMemo(() => {
    const r = rng(seed * 7919)
    return Array.from({ length: count }, () => ({
      x: (r() - 0.5) * 1.6,
      z: (r() - 0.5) * 1.6,
      h: 4.5 + r() * 3,
      lean: (r() - 0.5) * 0.15,
    }))
  }, [count, seed])
  return (
    <group position={position}>
      {stalks.map((s, i) => (
        <group key={i} position={[s.x, 0, s.z]} rotation={[s.lean, 0, -s.lean]}>
          <mesh position={[0, s.h / 2, 0]}>
            <cylinderGeometry args={[0.04, 0.06, s.h, 5]} />
            <meshStandardMaterial color="#7d9a3c" roughness={0.6} />
          </mesh>
          <mesh position={[0, s.h - 0.4, 0]} scale={[0.7, 1.4, 0.7]} material={M.leaf} castShadow>
            <icosahedronGeometry args={[0.6, 0]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Distant mountains fading into the fog. */
export function Mountains() {
  const peaks = useMemo(() => {
    const r = rng(42)
    return Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2 + r() * 0.2
      const d = 95 + r() * 40
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, h: 18 + r() * 30, w: 22 + r() * 25 }
    })
  }, [])
  return (
    <group>
      {peaks.map((p, i) => (
        <mesh key={i} position={[p.x, p.h / 2 - 2, p.z]}>
          <coneGeometry args={[p.w, p.h, 6]} />
          <meshStandardMaterial color={i % 2 ? '#4d6b4f' : '#5a7a5a'} roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  )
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
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} material={M.rock} castShadow receiveShadow>
      <dodecahedronGeometry args={[1, 0]} />
    </instancedMesh>
  )
}

export const BANYAN = new THREE.Vector3(-10.5, 0, 11.8)

/** Old banyan tree (cay da): thick buttressed trunk, spreading canopy and hanging aerial roots. */
export function Banyan() {
  const r = useMemo(() => rng(777), [])
  const parts = useMemo(() => {
    const blobs = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2 + r() * 0.4
      const d = i === 0 ? 0 : 1.6 + r() * 2.6
      return { p: [Math.cos(a) * d, 5.4 + r() * 1.4 - d * 0.15, Math.sin(a) * d] as [number, number, number], s: [1.9 + r(), 1.1 + r() * 0.4, 1.9 + r()] as [number, number, number] }
    })
    const roots = Array.from({ length: 34 }, () => {
      const a = r() * Math.PI * 2
      const d = 1.2 + r() * 3.4
      const len = 1.2 + r() * 2.8
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, top: 4.6 - d * 0.2, len }
    })
    const branches = Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + 0.3
      return { a, tilt: 1.05 + r() * 0.2, len: 3 + r() }
    })
    return { blobs, roots, branches }
  }, [r])
  return (
    <group position={BANYAN}>
      {/* main trunk and buttress roots */}
      <mesh position={[0, 2.2, 0]} material={M.trunk} castShadow receiveShadow>
        <cylinderGeometry args={[0.65, 1.05, 4.4, 9]} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2
        return (
          <group key={i} position={[Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0]} rotation={[0, -a, 0]}>
            <mesh position={[0, 0.45, 0]} rotation={[0, 0, 0.55]} scale={[1, 1, 0.45]} material={M.trunk} castShadow>
              <coneGeometry args={[0.45, 1.4, 6]} />
            </mesh>
          </group>
        )
      })}
      {/* secondary trunks grown from old aerial roots */}
      {[[1.4, 0.8, 0.12], [-1.1, 1.3, -0.1], [0.3, -1.6, 0.08]].map(([x, z, lean], i) => (
        <mesh key={i} position={[x, 2.1, z]} rotation={[lean, 0, -lean]} material={M.trunk} castShadow>
          <cylinderGeometry args={[0.18, 0.3, 4.2, 7]} />
        </mesh>
      ))}
      {parts.branches.map((b, i) => (
        <group key={i} position={[0, 4, 0]} rotation={[0, -b.a, 0]}>
          <mesh position={[b.len / 2, 0.5, 0]} rotation={[0, 0, -b.tilt]} material={M.trunk} castShadow>
            <cylinderGeometry args={[0.14, 0.3, b.len, 6]} />
          </mesh>
        </group>
      ))}
      {parts.blobs.map((b, i) => (
        <mesh key={i} position={b.p} scale={b.s} material={i % 3 ? M.leafDark : M.leaf} castShadow receiveShadow>
          <icosahedronGeometry args={[1, 1]} />
        </mesh>
      ))}
      {parts.roots.map((rt, i) => (
        <mesh key={i} position={[rt.x, rt.top - rt.len / 2, rt.z]} material={M.trunk}>
          <cylinderGeometry args={[0.015, 0.025, rt.len, 4]} />
        </mesh>
      ))}
    </group>
  )
}
