// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import {
  BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group,
  Matrix4, Mesh, MeshStandardMaterial, Quaternion, TorusGeometry, Vector3
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const rubber = 0x191d21, graphite = 0x293340, iron = 0x586673, brass = 0xe9a33e, paint = 0x13626a
const radius = 0.422, width = 0.294

// A small open utility truck. Bake the static parts and a single tread
// assembly once. Only hubs, suspension height and steering move at runtime.
function batch() {
  const parts = []
  function add(shape, colour, x, y, z, ax = 0, ay = 0, az = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape
    if (g !== shape) shape.dispose()
    g.deleteAttribute('uv')
    const n = g.attributes.position.count, c = new Color(colour), data = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) c.toArray(data, i * 3)
    g.setAttribute('color', new Float32BufferAttribute(data, 3))
    g.rotateX(ax); g.rotateY(ay); g.rotateZ(az); g.translate(x, y, z); parts.push(g)
  }
  function box(colour, x, y, z, w, h, d, r = 0, tilt = 0) {
    add(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new BoxGeometry(w, h, d), colour, x, y, z, tilt)
  }
  function pipe(colour, r, x1, y1, z1, x2, y2, z2) {
    const d = new Vector3(x2 - x1, y2 - y1, z2 - z1)
    const shape = new CylinderGeometry(r, r, d.length(), 9)
    shape.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()))
    add(shape, colour, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2)
  }
  function finish() {
    const g = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    return g
  }
  return { add, box, pipe, finish }
}
function chassis() {
  const { add, box, pipe, finish } = batch()
  box(rubber, 0, 0.414, 0, 1.24, 0.204, 2.88, 0.062)
  box(paint, 0, 0.621, 0, 1.37, 0.27, 3.04, 0.055)
  box(paint, 0, 0.907, 0.928, 1.4, 0.37, 1.16, 0.075)
  box(graphite, 0, 0.942, 1.51, 0.78, 0.257, 0.046, 0.02)
  for (let i = -3; i <= 3; i++) box(iron, i * 0.093, 0.94, 1.54, 0.023, 0.197, 0.012)
  box(graphite, 0, 0.51, 1.56, 1.74, 0.16, 0.186, 0.042)
  box(graphite, 0, 0.515, -1.59, 1.74, 0.16, 0.186, 0.042)
  box(paint, 0, 0.891, -1.445, 1.42, 0.42, 0.16, 0.035)
  box(graphite, 0, 0.81, -1.546, 0.64, 0.17, 0.043, 0.019)
  box(0xe4ddbc, 0, 0.81, -1.57, 0.43, 0.115, 0.018)
  for (const s of [-1, 1]) {
    const x = 0.668 * s
    // Seats, low doors, running boards, head lamps and roll bars.
    box(paint, x, 0.82, -0.56, 0.139, 0.37, 1.73, 0.041)
    box(graphite, x * 1.13, 0.42, 0, 0.27, 0.1, 1.02, 0.023)
    box(graphite, x * 0.52, 0.832, -0.137, 0.49, 0.16, 0.54, 0.071)
    box(graphite, x * 0.52, 1.112, -0.425, 0.47, 0.64, 0.15, 0.063, -0.14)
    box(iron, x * 0.52, 1.48, -0.474, 0.32, 0.181, 0.13, 0.049)
    box(graphite, x * 1.082, 0.95, 0.03, 0.021, 0.039, 0.153, 0.008)
    box(0xf03522, x * 0.82, 0.92, -1.541, 0.179, 0.14, 0.055, 0.023)
    box(brass, x * 0.82, 1.028, -1.541, 0.179, 0.053, 0.055, 0.015)
    add(new CylinderGeometry(0.103, 0.103, 0.08, 24), 0xffedc1, s * 0.527, 0.92, 1.515, Math.PI / 2)
    pipe(graphite, 0.039, x * 0.91, 1.02, 0.41, x * 0.91, 1.79, 0.214)
    pipe(graphite, 0.044, x * 0.91, 1.01, -0.64, x * 0.91, 1.79, -0.622)
    pipe(graphite, 0.043, x * 0.91, 1.79, -0.622, x * 0.91, 1.79, 0.214)
    pipe(graphite, 0.039, x * 0.91, 1.61, -0.63, x * 0.91, 1.032, -1.34)
    for (const z of [-1.025, 1.025]) {
      box(graphite, x * 1.09, 0.919, z, 0.42, 0.075, 0.83, 0.033)
      box(graphite, x * 1.09, 0.818, z - 0.435, 0.41, 0.058, 0.28, 0.018, -0.82)
      box(graphite, x * 1.09, 0.818, z + 0.435, 0.41, 0.058, 0.28, 0.018, 0.82)
      pipe(rubber, 0.073, 0, radius, z, x, radius, z)
    }
  }
  for (const z of [-0.622, 0.214]) pipe(graphite, 0.043, -0.631, 1.79, z, 0.631, 1.79, z)
  add(new TorusGeometry(0.188, 0.018, 8, 24), rubber, 0.34, 1.232, 0.115, -0.46)
  box(iron, 0.34, 1.225, 0.146, 0.32, 0.025, 0.034)
  box(brass, -0.22, 0.921, -1.014, 0.556, 0.33, 0.46, 0.042)
  for (const x of [-0.403, -0.053]) box(graphite, x, 0.921, -1.014, 0.056, 0.347, 0.47)
  box(graphite, 0.361, 0.964, -1.022, 0.38, 0.406, 0.446, 0.04)
  return finish()
}
function tyre() {
  const { add, finish } = batch()
  add(new CylinderGeometry(0.39, 0.39, 0.271, 32), rubber, 0, 0, 0, 0, 0, Math.PI / 2)
  for (const side of [-1, 1]) {
    add(new TorusGeometry(0.305, 0.087, 9, 36), rubber, side * 0.06, 0, 0, 0, Math.PI / 2)
    add(new CylinderGeometry(0.233, 0.233, 0.037, 32), iron, side * 0.139, 0, 0, 0, 0, Math.PI / 2)
    add(new CylinderGeometry(0.12, 0.158, 0.057, 12), graphite, side * 0.165, 0, 0, 0, 0, Math.PI / 2)
    for (let k = 0; k < 8; k++) {
      const t = k * Math.PI / 4
      add(new CylinderGeometry(0.027, 0.027, 0.025, 10), rubber, side * 0.151, Math.cos(t) * 0.183, Math.sin(t) * 0.183, 0, 0, Math.PI / 2)
    }
    for (let k = 0; k < 28; k++) {
      const t = (k + 0.17 * side) * Math.PI / 14
      const lug = new BoxGeometry(width * 0.49, 0.039, 0.066)
      lug.rotateY(side * 0.31)
      add(lug, k % 5 ? 0x252928 : 0x2a2e2e, side * width * 0.24, Math.cos(t) * (radius - 0.0195), Math.sin(t) * (radius - 0.0195), t)
    }
  }
  return finish()
}

export function makeVehicle() {
  const root = new Group(), material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.14 })
  const body = new Mesh(chassis(), material), wheel = tyre(), wheels = []
  body.castShadow = body.receiveShadow = true; root.add(body)
  for (let i = 0; i < 4; i++) {
    const hub = new Mesh(wheel, material)
    hub.castShadow = hub.receiveShadow = true; root.add(hub)
    wheels.push({ id: i + 1, kind: 'truck', occupied: true, radius, width, hub, front: i < 2,
      side: i % 2 ? 0.784 : -0.784, longitudinal: i < 2 ? 1.025 : -1.025, travel: 0,
      position: new Vector3(), center: new Vector3(), up: new Vector3(0, 1, 0), axle: new Vector3(), forward: new Vector3(),
      angularSpeed: 0, stamp: new Vector3() })
  }
  const basis = new Matrix4(), inverse = new Quaternion(), left = new Vector3()
  function visit(fn) { for (let i = 0; i < 4; i++) fn(wheels[i]) }
  function pose(s) {
    const front = (wheels[0].position.y + wheels[1].position.y) / 2, rear = (wheels[2].position.y + wheels[3].position.y) / 2
    const cross = (wheels[1].position.y + wheels[3].position.y - wheels[0].position.y - wheels[2].position.y) / 2
    s.pitch = Math.asin(Math.max(-0.88, Math.min(0.88, (rear - front) / 2.05)))
    root.position.set(s.x, (front + rear) / 2, s.z)
    s.roll = -Math.asin(Math.max(-0.86, Math.min(0.86, cross / (1.568 * Math.cos(s.pitch)))))
    root.rotation.set(s.pitch, Math.PI - s.heading, s.roll, 'YXZ')
    root.updateMatrixWorld(true)
    inverse.copy(root.quaternion).invert()
    for (let i = 0; i < 4; i++) {
      const w = wheels[i]
      root.worldToLocal(w.hub.position.copy(w.center))
      basis.makeBasis(left.copy(w.axle).negate(), w.up, w.forward)
      w.hub.quaternion.setFromRotationMatrix(basis).premultiply(inverse)
      w.hub.rotateX(w.travel / w.radius)
    }
    s.origin.set(0.34, 0.36, -0.023).applyMatrix4(root.matrixWorld)
  }
  return { root, wheels, pose, visit }
}
