// World positions of the pagoda's landmarks, shared by the scene, navigation and activity zones.
import * as THREE from 'three'

export const POND = { x: 13, z: 3, rx: 5.6, rz: 4.4 }
export const FALLS = new THREE.Vector3(15.2, 0, -1.25)
export const BANYAN = new THREE.Vector3(-10.5, 0, 11.8)
export const READER_POS: [number, number, number] = [BANYAN.x + 1.45, 0, BANYAN.z - 0.75]
export const WISH_TREE = new THREE.Vector3(8.6, 0, 12.8)
/** Direction from the wish tree towards the courtyard (where visitors stand). */
export const WISH_FRONT = new THREE.Vector3(-0.7, 0, -0.71).normalize()
export const BURNER = new THREE.Vector3(0, 0, -1.5)
export const BELL_TOWER = new THREE.Vector3(-13, 0, 2)
/** Main hall: centre, half extents of the raised platform and its floor height. */
export const HALL = { x: 0, z: -12, halfW: 9, halfD: 6.5, floorY: 0.8 }
export const GATE_Z = 17
