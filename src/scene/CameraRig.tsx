import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { HOTSPOTS } from '../lib/hotspots'
import { useStore } from '../store'

/** Orbit camera that glides smoothly to hotspots or to the point the user clicked. */
export function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((s) => s.camera)
  const focusNonce = useStore((s) => s.focusNonce)
  const walkTo = useStore((s) => s.walkTo)
  const entered = useStore((s) => s.entered)
  const goal = useRef<{ target: THREE.Vector3; cam: THREE.Vector3 } | null>(null)

  useEffect(() => {
    if (focusNonce === 0) return
    const h = HOTSPOTS[useStore.getState().focus]
    goal.current = { target: new THREE.Vector3(...h.target), cam: new THREE.Vector3(...h.camera) }
  }, [focusNonce])

  useEffect(() => {
    if (!walkTo || !controls.current) return
    const t = new THREE.Vector3(walkTo[0], 1.6, walkTo[2])
    const offset = camera.position.clone().sub(controls.current.target)
    // keep the view direction, shorten the distance as if walking
    offset.setLength(THREE.MathUtils.clamp(offset.length(), 5, 9))
    offset.y = Math.max(offset.y, 1.2)
    goal.current = { target: t, cam: t.clone().add(offset) }
  }, [walkTo, camera])

  // dev-only hook so automated screenshots can place the camera
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as Record<string, unknown>).__look = (cam: number[], target: number[]) => {
      goal.current = null
      camera.position.set(cam[0], cam[1], cam[2])
      controls.current?.target.set(target[0], target[1], target[2])
      controls.current?.update()
    }
  }, [camera])

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const cancel = () => (goal.current = null)
    c.addEventListener('start', cancel)
    return () => c.removeEventListener('start', cancel)
  }, [])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    if (!entered) {
      // intro screen: camera slowly drifts in front of the gate
      const t = performance.now() / 1000
      camera.position.set(Math.sin(t * 0.05) * 14, 7, 46 + Math.cos(t * 0.05) * 4)
      c.target.set(0, 3, 6)
      c.update()
      return
    }
    const g = goal.current
    if (!g) return
    const k = 1 - Math.exp(-dt * 1.8)
    c.target.lerp(g.target, k)
    camera.position.lerp(g.cam, k)
    c.update()
    if (c.target.distanceTo(g.target) < 0.01 && camera.position.distanceTo(g.cam) < 0.01) goal.current = null
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={entered}
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      minDistance={1.5}
      maxDistance={40}
      maxPolarAngle={Math.PI * 0.49}
      rotateSpeed={0.5}
      zoomSpeed={0.7}
    />
  )
}
