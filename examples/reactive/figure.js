// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import {
  BoxGeometry, CapsuleGeometry, Color, Group, Mesh, MeshStandardMaterial, Quaternion,
  SphereGeometry, Vector3, Float32BufferAttribute, AnimationMixer
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const up = new Vector3(0, 1, 0)
const names = {
  idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', crouch: 'Crouch_Idle_Loop', sneak: 'Crouch_Fwd_Loop',
  prone: 'Crawl_Idle_Loop', crawl: 'Crawl_Fwd_Loop', slide: 'Slide_Loop', drive: 'Driving_Loop',
  jump: 'Jump_Start', air: 'Jump_Loop', land: 'Jump_Land'
}

function paint(colour, roughness = 0.83) {
  return new MeshStandardMaterial({ color: colour, roughness })
}
function add(parent, geometry, material, x, y, z) {
  const part = new Mesh(geometry, material)
  part.position.set(x, y, z); part.castShadow = true; part.receiveShadow = true; parent.add(part)
  return part
}
function block(parent, material, x, y, z, w, h, d) {
  return add(parent, new BoxGeometry(w, h, d), material, x, y, z)
}
function ball(parent, material, x, y, z, a, b, c) {
  const mesh = add(parent, new SphereGeometry(1, 20, 12), material, x, y, z)
  mesh.scale.set(a, b, c)
  return mesh
}
function bar(parent, material, radius) {
  return add(parent, new CapsuleGeometry(radius, 1, 4, 10), material, 0, 0, 0)
}

// The central tread block is the IK contact at y = -16.5 mm. Recess
// the grooves without moving that datum. Dirt remains in the grooves
// and along the sidewall after the high points are rubbed clean.
function outsole(boot, x, suffix) {
  const shape = new BoxGeometry(0.123, 0.033, 0.29, 10, 4, 42)
  const p = shape.attributes.position, deposits = new Float32Array(p.count)
  const tint = new Float32BufferAttribute(new Float32Array(p.count * 3), 3)
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), y = p.getY(i), v = p.getZ(i), z = v / 0.145
    const tip = Math.max(0, Math.abs(z) - 0.65) / 0.35
    const heel = Math.min(1, Math.max(0, -z * 2.8))
    const groove = Math.sin((v - 0.53 * Math.abs(u)) * 84 + 1.57) < -0.17
    p.setX(i, u * (1 - 0.32 * tip ** 2 - 0.13 * heel))
    if (y < -0.015 && groove) p.setY(i, y + 0.005)
    const patch = Math.sin(213 * v + 113 * u) * Math.sin(136 * u - 301 * y)
    deposits[i] = Math.min(1, Math.max(0, 0.51 - 18 * y + 0.34 * patch + (groove ? 0.24 : -0.17)))
  }
  shape.computeVertexNormals(); shape.setAttribute('color', tint)
  const rubber = new MeshStandardMaterial({ vertexColors: true, roughness: 0.81 })
  const sole = add(boot, shape, rubber, x, 0.0165, 0.042)
  sole.name = 'sole_' + suffix
  const base = new Color(0x202428), clay = new Color(0x77533a), snow = new Color(0xcedded), c = new Color()
  function coat(mud, frost, water) {
    for (let i = 0; i < p.count; i++) {
      const t = deposits[i]
      c.copy(base).lerp(clay, t * mud).lerp(snow, t * t * frost).toArray(tint.array, i * 3)
    }
    rubber.roughness = 0.81 - 0.36 * water
    tint.needsUpdate = true
  }
  coat(0, 0, 0)
  return coat
}

function outfit(root) {
  const ink = paint(0x182634), tape = paint(0xf5ebca), red = paint(0xe85620), rubber = paint(0x202428), glass = paint(0x244258, 0.19)
  const jacket = new Color(0xe6541c), pants = new Color(0x283d4b), gloves = new Color(0x172837), stripe = new Color(0xffcc66)
  root.traverse(o => {
    if (!o.isSkinnedMesh) return
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false
    const primary = o.material.name === 'M_Main'
    o.material.dispose()
    o.material = primary ? new MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }) : ink
    if (!primary) return
    const p = o.geometry.attributes.position, colours = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i)
      const colour = y < 0.23 || x > 0.70 || y > 1.52 ? gloves
        : y < 1.02 ? pants : (y > 1.34 && y < 1.375) || (x > 0.54 && x < 0.582) ? stripe : jacket
      colour.toArray(colours, 3 * i)
    }
    o.geometry.setAttribute('color', new Float32BufferAttribute(colours, 3))
  })
  // Add equipment in the measured bind pose, then parent it to the
  // corresponding joint while preserving each world transform.
  const pack = new Group(), helmet = new Group()
  root.add(pack, helmet)
  const bag = add(pack, new CapsuleGeometry(0.135, 0.16, 5, 14), ink, 0, 1.30, -0.18)
  bag.scale.set(1.09, 1, 0.64)
  block(pack, paint(0x465964), 0, 1.31, -0.245, 0.218, 0.243, 0.062)
  block(pack, tape, 0, 1.37, -0.279, 0.187, 0.026, 0.007)
  for (const x of [-0.079, 0.079]) block(pack, ink, x, 1.30, -0.283, 0.017, 0.26, 0.008)
  ball(helmet, red, 0, 1.736, -0.008, 0.136, 0.123, 0.142)
  ball(helmet, rubber, 0, 1.681, 0.003, 0.138, 0.061, 0.147)
  ball(helmet, glass, 0, 1.683, 0.080, 0.126, 0.058, 0.085)
  root.updateMatrixWorld(true)
  root.getObjectByName('spine_03').attach(pack)
  root.getObjectByName('Head').attach(helmet)
  const soles = []
  for (const suffix of ['l', 'r']) {
    const foot = root.getObjectByName('foot_' + suffix)
    const at = foot.getWorldPosition(new Vector3())
    const boot = new Group(); root.add(boot)
    soles.push(outsole(boot, at.x, suffix))
    ball(boot, ink, at.x, 0.062, 0.057, 0.067, 0.057, 0.151)
    block(boot, tape, at.x, 0.077, -0.079, 0.075, 0.019, 0.01)
    foot.attach(boot)
  }
  function coat(side, mud, frost, water) { soles[side < 0 ? 0 : 1](mud, frost, water) }
  return { pack, coat }
}

function leg(root, side) {
  const suffix = side < 0 ? '_l' : '_r'
  const hip = root.getObjectByName('thigh' + suffix), knee = root.getObjectByName('calf' + suffix)
  const ankle = root.getObjectByName('foot' + suffix), toe = root.getObjectByName('ball' + suffix)
  const a = hip.getWorldPosition(new Vector3()), b = knee.getWorldPosition(new Vector3()), c = ankle.getWorldPosition(new Vector3())
  const sole = root.getObjectByName('sole' + suffix)
  const offset = new Vector3(0, -0.0165, 0).applyMatrix4(sole.matrixWorld).sub(c).negate()
  return { hip, knee, ankle, toe, sole, offset, side, a, b, c, target: new Vector3(), aim: new Quaternion(),
    upper: a.distanceTo(b), lower: b.distanceTo(c), rest: ankle.getWorldQuaternion(new Quaternion()), toeRest: toe.quaternion.clone() }
}

const A = new Vector3(), B = new Vector3(), C = new Vector3(), D = new Vector3(), Q = new Quaternion(), R = new Quaternion()
function orient(joint, child, goal) {
  A.setFromMatrixPosition(joint.matrixWorld)
  B.setFromMatrixPosition(child.matrixWorld).sub(A).normalize()
  C.subVectors(goal, A).normalize()
  Q.setFromUnitVectors(B, C)
  joint.getWorldQuaternion(R).premultiply(Q)
  joint.parent.getWorldQuaternion(Q).invert()
  joint.quaternion.multiplyQuaternions(Q, R)
  joint.updateMatrixWorld(true)
}
function solve(l, forward, right) {
  const { hip, knee, ankle, toe, upper, lower, a, b, target } = l
  a.setFromMatrixPosition(hip.matrixWorld)
  D.subVectors(target, a)
  const len = Math.max(0.001, D.length())
  D.multiplyScalar(1 / len)
  const along = (upper * upper - lower * lower + len * len) / (2 * len)
  const bend = Math.sqrt(Math.max(0, upper * upper - along * along))
  b.copy(forward).addScaledVector(right, l.side * 0.21).projectOnPlane(D).normalize()
    .multiplyScalar(bend).addScaledVector(D, along).add(a)
  orient(hip, knee, b)
  orient(knee, ankle, target)
  knee.getWorldQuaternion(Q).invert()
  ankle.quaternion.multiplyQuaternions(Q, l.aim)
  toe.quaternion.copy(l.toeRest)
  ankle.updateMatrixWorld(true)
}

function ankleTarget(l, foot) {
  // Measure the ankle offset in the bind pose and rotate it with the sole.
  Q.setFromUnitVectors(up, foot.normal)
  const yaw = Math.atan2(foot.forward.x, foot.forward.z)
  l.aim.setFromAxisAngle(up, yaw).premultiply(Q)
  l.target.copy(l.offset).applyQuaternion(l.aim).add(foot.pos)
  l.aim.multiply(l.rest)
  return l
}

// Keep a dragging wrist on the freshly cut surface. Preserve the elbow
// plane of the source animation, including its outstretched free arm.
function arm(root, side) {
  const upper = root.getObjectByName('upperarm_' + side), fore = root.getObjectByName('lowerarm_' + side)
  const hand = root.getObjectByName('hand_' + side)
  const a = upper.getWorldPosition(new Vector3()), b = fore.getWorldPosition(new Vector3())
  const target = hand.getWorldPosition(new Vector3())
  const first = a.distanceTo(b), last = b.distanceTo(target)
  return function trace(touch, i) {
    target.setFromMatrixPosition(hand.matrixWorld)
    const floor = touch(i, target, 0.046)
    if (floor <= target.y) return
    target.y = floor
    a.setFromMatrixPosition(upper.matrixWorld)
    D.subVectors(target, a)
    const length = Math.max(D.length(), 0.001)
    D.multiplyScalar(1 / length)
    const x = (first * first - last * last + length * length) / (2 * length)
    const y = Math.sqrt(Math.max(0, first * first - x * x))
    b.setFromMatrixPosition(fore.matrixWorld).sub(a).projectOnPlane(D).setLength(y).addScaledVector(D, x).add(a)
    orient(upper, fore, b)
    orient(fore, hand, target)
  }
}

function animated(gltf) {
  const root = gltf.scene
  const { pack, coat } = outfit(root)
  const legs = [leg(root, -1), leg(root, 1)]
  const leftArm = arm(root, 'l'), rightArm = arm(root, 'r')
  const mixer = new AnimationMixer(root), actions = {}
  for (const key of Object.keys(names)) {
    const clip = gltf.animations.find(c => c.name === names[key])
    if (!clip) throw new Error('Missing clip ' + names[key])
    const action = mixer.clipAction(clip)
    action.weight = 0; action.play(); action.paused = true
    actions[key] = action
  }
  const metrics = { error: 0, reach: 0 }
  let lowering = 0
  const keys = Object.keys(actions)
  function pose(state, dt, snap) {
    const { feet, motion, phase, forward, right } = state
    const active = actions[motion], fast = motion === 'jump' || motion === 'air' || motion === 'land'
    const t = snap ? 1 : 1 - Math.exp(-(fast ? 33 : 18) * dt)
    if (snap) mixer.stopAllAction()
    for (let k = 0; k < keys.length; k++) {
      const a = actions[keys[k]]
      if (snap) { a.play(); a.paused = true }
      a.weight += ((a === active ? 1 : 0) - a.weight) * t
      if (a.weight < 0.0001) a.weight = 0
    }
    active.time = active.getClip().duration * phase
    mixer.update(0)
    pack.visible = !state.drive
    root.position.copy(state.origin); root.rotation.set(state.pitch, Math.PI - state.heading, state.roll, 'YXZ')
    root.updateMatrixWorld(true)
    metrics.error = metrics.reach = 0
    if (!state.ik) { lowering = 0; return }
    let drop = 0
    for (let i = 0; i < 2; i++) {
      const l = ankleTarget(legs[i], feet[i])
      A.setFromMatrixPosition(l.hip.matrixWorld).sub(l.target)
      const reach = l.upper + l.lower - 0.003
      const allow = Math.sqrt(Math.max(0.001, reach * reach - A.x * A.x - A.z * A.z))
      drop = Math.max(drop, A.y - allow)
    }
    // Anticipate contact with the swinging leg and release a reach
    // correction gradually, especially when walking down a dune.
    lowering = snap ? drop : Math.max(drop, lowering - dt * 0.86)
    root.position.y -= lowering
    root.updateMatrixWorld(true)
    for (let i = 0; i < 2; i++) {
      const l = legs[i]
      solve(l, forward, right)
      if (!feet[i].planted) continue
      // Measure the transformed visible outsole, not the IK target.
      l.c.set(0, -0.0165, 0).applyMatrix4(l.sole.matrixWorld)
      metrics.error = Math.max(metrics.error, l.c.distanceTo(feet[i].pos))
      measurePlant(feet[i], l.c, state)
      metrics.reach = Math.max(metrics.reach, l.a.distanceTo(l.target))
    }
  }
  function drag(touch, slide) {
    leftArm(touch, 0)
    if (!slide) {
      rightArm(touch, 1)
      for (let i = 0; i < 2; i++) touch(i + 2, A.setFromMatrixPosition(legs[i].knee.matrixWorld), 0.079)
    }
  }
  return { root, pose, drag, coat, metrics, rigged: true, release() { mixer.stopAllAction(); mixer.uncacheRoot(root) } }
}

function measurePlant(foot, world, state) {
  if (foot.firstSample) {
    foot.anchor.copy(world)
    foot.firstSample = false
  }
  state.maxDrift = Math.max(state.maxDrift, Math.hypot(world.x - foot.anchor.x, world.z - foot.anchor.z))
  state.driftSamples++
}

function mannequin() {
  const root = new Group(), torso = new Group(), ink = paint(0x223342), accent = paint(0xf06022)
  const white = paint(0xffedc4), left = paint(0x12bbc1), right = paint(0xf4c357)
  root.add(torso)
  ball(torso, accent, 0, 0.25, 0, 0.23, 0.38, 0.164)
  ball(torso, ink, 0, 0.706, 0.026, 0.143, 0.162, 0.138)
  block(torso, white, 0, 0.711, 0.129, 0.21, 0.047, 0.073)
  block(torso, ink, 0, 0.26, -0.151, 0.22, 0.29, 0.115)
  block(torso, white, 0, 0.30, -0.212, 0.18, 0.035, 0.01)
  const limbs = [-1, 1].map(side => {
    const marker = side < 0 ? left : right, shoe = new Group()
    root.add(shoe)
    block(shoe, ink, 0, 0.046, 0, 0.118, 0.092, 0.28)
    block(shoe, marker, 0, 0.08, -0.11, 0.12, 0.052, 0.068)
    return { side, shoe, knee: ball(root, marker, 0, 0, 0, 0.088, 0.088, 0.088), thigh: bar(root, ink, 0.085),
      shin: bar(root, ink, 0.064), arm: bar(root, accent, 0.064), hand: ball(root, marker, 0, 0, 0, 0.075, 0.075, 0.075) }
  })
  function span(part, a, b) {
    part.position.lerpVectors(a, b, 0.5)
    D.subVectors(b, a); part.scale.y = D.length() * 0.84
    part.quaternion.setFromUnitVectors(up, D.normalize())
  }
  function pose(s) {
    const low = s.motion === 'prone' || s.motion === 'crawl', bent = s.motion === 'sneak' || s.motion === 'crouch' || s.motion === 'land'
    const sit = s.motion === 'drive', slide = s.motion === 'slide'
    root.position.copy(s.origin); root.rotation.set(s.pitch, Math.PI - s.heading, s.roll, 'YXZ')
    torso.position.set(0, low || slide ? 0.13 : bent || sit ? 0.53 : 0.87, low || sit ? -0.26 : 0)
    torso.rotation.x = low ? 1.49 : slide ? -0.83 : bent ? 0.4 : 0
    root.updateMatrixWorld(true)
    for (let i = 0; i < 2; i++) {
      const f = s.feet[i], l = limbs[i], side = l.side
      A.copy(torso.position); A.x -= side * 0.11
      if (s.ik) {
        B.copy(f.pos); root.worldToLocal(B)
        l.shoe.quaternion.setFromUnitVectors(up, f.normal).multiply(Q.setFromAxisAngle(up, Math.atan2(f.forward.x, f.forward.z)))
        l.shoe.quaternion.premultiply(R.copy(root.quaternion).invert())
      } else {
        B.set(-side * 0.156, s.air > 0 ? 0.16 : 0.025, low ? -1.02 : slide ? 0.84 : sit ? 0.26 : side * 0.15)
        l.shoe.rotation.set(low ? -1.4 : 0, 0, 0)
      }
      l.shoe.position.copy(B)
      if (s.ik && f.planted) measurePlant(f, C.copy(B).applyMatrix4(root.matrixWorld), s)
      B.y += 0.096
      C.lerpVectors(A, B, 0.5)
      C.z += low ? 0 : sit ? 0.18 : Math.sqrt(Math.max(0.002, 0.167 - 0.25 * A.distanceToSquared(B)))
      if (sit || slide) C.y += 0.25
      l.knee.position.copy(C); span(l.thigh, A, C); span(l.shin, C, B)
      A.set(-side * 0.255, 0.445, 0).applyQuaternion(torso.quaternion).add(torso.position)
      B.copy(A); B.y -= low ? 0.066 : sit ? 0.1 : 0.49
      B.z += low ? 0.4 : sit ? 0.35 : s.ik ? -l.shoe.position.z * 0.9 : 0.16
      l.hand.position.copy(B); span(l.arm, A, B)
    }
  }
  function drag(touch) {
    root.updateMatrixWorld(true)
    for (let i = 0; i < 2; i++) touch(i, A.setFromMatrixPosition(limbs[i].hand.matrixWorld), 0.059)
  }
  return { root, pose, drag, rigged: false, metrics: { error: 0, reach: 0 }, release() {} }
}

export async function makeFigure(url) {
  if (url) {
    try {
      const loader = new GLTFLoader()
      const gltf = await loader.loadAsync(url)
      return animated(gltf)
    } catch { /* Keep the fallback available when an optional rig cannot load. */ }
  }
  return mannequin()
}
