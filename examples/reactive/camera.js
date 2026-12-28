// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { PerspectiveCamera, Vector3 } from 'three'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export function chaseCamera() {
  const camera = new PerspectiveCamera(45, 1, 0.035, 210)
  const target = new Vector3(), eye = new Vector3(), focus = new Vector3(), support = { normal: [0, 1, 0] }
  let view = 'follow', angle = 0, tilt = 0, zoom = 1, heading = 0
  function select(name) { view = name; angle = tilt = 0; zoom = 1 }
  function orbit(x, y) { angle += x; tilt = clamp(tilt + y, -0.46, 1.08) }
  function dolly(by) { zoom = clamp(zoom * Math.exp(by), 0.34, 2.45) }
  function update(s, ground, seconds, cut) {
    const track = view === 'tracks', wide = view === 'wide', side = view === 'side', print = view === 'print'
    const drive = s.drive, low = s.motion === 'prone' || s.motion === 'crawl' || s.motion === 'slide'
    const height = ground.surfaceAt(s.x, s.z, support).undisturbed
    const base = drive ? s.origin.y - 0.36 : s.origin.y
    const back = wide ? 7.3 : print ? 0.81 : track ? 2.05 : side ? (drive ? 5.3 : 3.18) : drive ? 5.91 : low ? 3.26 : 3.97
    const lift = wide ? 5.96 : print ? 0.61 : track ? 0.74 : side ? 0.61 : drive ? 2.13 : low ? 1.26 : 1.57
    const pitch = clamp(Math.atan2(lift, back) + tilt, 0.052, 1.525)
    const radius = Math.hypot(back, lift) * zoom
    const delta = Math.atan2(Math.sin(s.heading - heading), Math.cos(s.heading - heading))
    heading = cut ? s.heading : heading + delta * (1 - Math.exp(-10 * seconds))
    const yaw = heading + angle + (side ? 1.34 : wide ? 0.51 : print ? -0.72 : track ? -0.28 : 0)
    const lead = print ? -0.61 : track ? (drive ? -1.97 : -1.24) : wide ? -0.17 : 0
    const shoulder = print ? -0.058 : track ? (drive ? 0.78 : 0.09) : wide || side || drive ? 0 : 0.36 * clamp(camera.aspect, 0.25, 1)
    target.set(s.x, 0, s.z).addScaledVector(s.forward, lead).addScaledVector(s.right, shoulder)
    const detail = print || track
    const plane = detail ? ground.surfaceAt(target.x, target.z, support).undisturbed : height
    target.y = detail ? plane - (print ? 0.073 : 0.018) : wide ? height + 0.22
      : base + (drive ? 0.98 : low ? 0.31 : s.posture === 'crouch' ? 0.705 : 0.923)
    const az = Math.cos(pitch) * radius
    eye.set(target.x - Math.sin(yaw) * az, plane + Math.sin(pitch) * radius, target.z + Math.cos(yaw) * az)
    // Allow room for the bank behind a downhill subject.
    const deltaY = ground.surfaceAt(eye.x, eye.z, support).undisturbed - plane
    eye.y += clamp(deltaY, -0.31, 4.7) * (wide ? 0.45 : 0.91)
    eye.y = Math.max(eye.y, ground.at(eye.x, eye.z) + 0.115)
    if (s.air > 0) { eye.y += 0.32 * (base - height); target.y -= 0.19 * (base - height) }
    if (cut) { camera.position.copy(eye); focus.copy(target) }
    else {
      camera.position.lerp(eye, 1 - Math.exp(-12 * seconds))
      focus.lerp(target, 1 - Math.exp(-16 * seconds))
    }
    camera.lookAt(focus)
  }
  return { camera, select, update, dolly, orbit, get view() { return view } }
}
