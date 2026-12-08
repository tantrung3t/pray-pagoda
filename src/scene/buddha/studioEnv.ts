import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

const cache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>()

/**
 * A small studio environment (prefiltered once per renderer) that gives the bronze statues something
 * to reflect even indoors. It must be cached outside React: a useMemo inside a component that renders
 * while models are still loading is thrown away at every Suspense retry, and each attempt used to
 * leave a 4 MB half-float cube map behind on the GPU (15 of them, 60 MB, on a typical load).
 */
export function studioEnvironment(gl: THREE.WebGLRenderer) {
  let tex = cache.get(gl)
  if (!tex) {
    const pm = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    tex = pm.fromScene(room, 0.04).texture
    room.dispose()
    pm.dispose()
    cache.set(gl, tex)
  }
  return tex
}
