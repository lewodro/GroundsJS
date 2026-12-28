// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { Vector3 } from 'three'

// Snap in the light's image plane. Rounding world x and z instead would
// still let diagonal shadows slide relative to the texel centres.
export function followSun(light) {
  const {camera,mapSize}=light.shadow
  const offset=light.position.clone().multiplyScalar(12)
  const right=new Vector3().crossVectors(camera.up,offset).normalize()
  const up=new Vector3().crossVectors(offset,right).normalize()
  const pitchX=(camera.right-camera.left)/mapSize.x
  const pitchY=(camera.top-camera.bottom)/mapSize.y
  const target=light.target.position
  return (x,z)=>{
    target.set(x,0,z)
    const u=target.dot(right),v=target.dot(up)
    target.addScaledVector(right,Math.round(u/pitchX)*pitchX-u)
    target.addScaledVector(up,Math.round(v/pitchY)*pitchY-v)
    light.position.copy(target).add(offset)
  }
}
