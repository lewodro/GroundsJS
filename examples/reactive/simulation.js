// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { Vector3 } from 'three'

const dt = 1 / 60, up = new Vector3(0, 1, 0)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x) }
const mix = (a, b, t) => a + (b - a) * t
const sample = () => ({ normal: [0, 1, 0] })
function foot(side) {
  return { side, pos: new Vector3(), forward: new Vector3(), normal: up.clone(), start: new Vector3(), goal: new Vector3(),
    last: new Vector3(), anchor: new Vector3(), firstSample: true, planted: true, impact: 0, age: 1,
    point: sample(), sink: 0, cut: 0, sound: false, coated: false, pressure: 1, water: 0 }
}
function project(hit, mark) {
  mark.x = hit.position.x; mark.z = hit.position.z
  mark.dx = hit.forward.x; mark.dz = hit.forward.z
  if (hit.from) { mark.fromX = hit.from.x; mark.fromZ = hit.from.z }
}
function place(hit, surface) { hit.position.y = surface.height }

// The host can run the surface alone. When the contact library is supplied,
// use its projected samples, sole loads, tyre sectors, particles and sounds.
export function makeSimulation(ground, figure, vehicle, contacts, effects, play) {
  const port = contacts?.createGroundContacts({ ground, project, place }), soles = contacts?.createSoles()
  const s = {
    x: 0, z: 0, speed: 0, steer: 0, heading: 0, forward: new Vector3(0, 0, -1), right: new Vector3(1, 0, 0),
    feet: [foot(-1), foot(1)], origin: new Vector3(), motion: 'idle', posture: 'stand', drive: false,
    time: 0, gait: 0, phase: 0, ik: true, pitch: 0, air: 0, landing: 0, sink: 0, grip: 0, distance: 0,
    steps: 0, light: 1, maxError: 0, maxDrift: 0, maxSink: 0, roll: 0, driftSamples: 0
  }
  const hit = {
    id: 0, kind: 'foot', side: 1, speed: 0, time: 0, age: 0, landing: false, impact: 0, hard: false, submerged: false,
    tyre: false, drag: false, changed: false, pressure: 1, width: 0, length: 0, slip: 0, travel: 0,
    position: new Vector3(), up, right: new Vector3(), forward: new Vector3(), from: null
  }
  const mark = {}, point = sample(), here = sample(), lastBody = new Vector3(), tmp = new Vector3()
  const slopeAt = sample(), across = new Vector3()
  const chassisNormal = new Vector3(), alongRoad = new Vector3(), crossRoad = new Vector3()
  const dragged = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  const touching = new Uint8Array(4)
  const snow = ground.material === 'snow', dune = ground.material === 'sand' || ground.material === 'wetSand'
  let serial = 0, flight = 0, takeoff = 0, base = 0, stride = 0.54, down = false, previousMotion = ''
  let direction = 1, bodyReady = false, travelSinceKick = 0, spin = false, compression = 0, resting = true, firstStride = 1
  const wheels = contacts?.tyreStream({
    capacity: 4, sample: port.sample,
    onRoll(roll) {
      // The contact frame follows the slope. Gravity still points down.
      roll.up.copy(up); roll.forward.projectOnPlane(up).normalize()
      roll.right.crossVectors(roll.forward, up)
      effects.wheel(roll, s.light, dt)
      if (roll.id === 3) play(roll)
    }
  })

  function press(kind, pos, forward, from, width, length, pressure, impact, side, drag, slip = 0, travel = 0, sole = null) {
    hit.id = ++serial; hit.kind = kind; hit.tyre = kind === 'tyre'; hit.side = side; hit.drag = drag
    hit.width = width; hit.length = length; hit.time = s.time; hit.speed = Math.abs(s.speed)
    hit.impact = impact; hit.landing = impact >= 1; hit.travel = travel; hit.slip = slip
    hit.position.copy(pos); hit.forward.copy(forward); hit.right.crossVectors(forward, up); hit.from = from
    hit.pressure = pressure
    if (port) {
      port.sample(hit)
      if (sole) {
        // Pickup is a discrete event, even when the load ramps over several ticks.
        if (!sole.coated) {
          soles.touch(hit)
          figure.coat?.(side, hit.mud, hit.snow, hit.water)
          sole.coated = true; sole.pressure = hit.pressure; sole.water = hit.depth
        }
        hit.pressure = pressure * sole.pressure
        hit.depth = Math.max(hit.depth, sole.water)
      }
      hit.changed = port.press(hit)
    } else {
      mark.fromX = mark.fromZ = undefined
      project(hit, mark)
      mark.kind = kind; mark.width = width; mark.length = length; mark.side = side
      mark.drag = drag; mark.pressure = pressure; mark.impact = impact; mark.slip = slip; mark.travel = travel
      hit.changed = ground.stamp(mark)
      ground.surfaceAt(pos.x, pos.z, point)
      hit.position.y = point.height; hit.sinkDepth = point.sinkDepth
    }
    return hit
  }
  function axes() {
    const x = Math.sin(s.heading), z = -Math.cos(s.heading)
    s.forward.set(x, 0, z); s.right.set(-z, 0, x)
  }
  function locate(p, side, lead) {
    return p.set(s.x, 0, s.z).addScaledVector(s.right, side).addScaledVector(s.forward, lead)
  }
  function incline(p, v, r, tolerance) {
    const x = v.x * r, z = v.z * r
    const a = ground.surfaceAt(p.x - x, p.z - z, slopeAt)
    const raw = a.undisturbed, height = a.height
    const b = ground.surfaceAt(p.x + x, p.z + z, slopeAt)
    const slope = (raw - b.undisturbed) / (2 * r)
    return clamp((height - b.height) / (2 * r), slope - tolerance, slope + tolerance)
  }
  function surface(f) {
    const p = f.pos, sample = ground.surfaceAt(p.x, p.z, f.point)
    p.y = sample.height; f.sink = sample.sinkDepth
    // Bridge tread grooves without mistaking a steep wall for the
    // ground slope. A boot can still lie flat against a steep dune.
    across.crossVectors(f.forward, up)
    const pitch = incline(p, f.forward, 0.097, 0.115), roll = incline(p, across, 0.036, 0.093)
    f.normal.copy(up).addScaledVector(f.forward, pitch).addScaledVector(across, roll).normalize()
    s.maxSink = Math.max(s.maxSink, f.sink)
  }
  function plant(f, lead, impact, snap = false) {
    if (lead === null) f.pos.copy(f.goal)
    else locate(f.pos, f.side * 0.113, lead)
    f.forward.copy(s.forward)
    f.planted = f.firstSample = true; f.coated = false
    f.age = snap ? 0.114 : 0; f.impact = impact; f.sound = !snap; f.cut = 0
    f.goal.copy(f.pos)
    if (!snap) s.steps++
  }
  function load(f) {
    const previous = f.age
    if (previous <= 0.114) {
      const t = smooth((previous + dt) / 0.114)
      const strike = press('foot', f.pos, f.forward, null, 0.158, 0.319, t, f.impact, f.side, false, 0, 0, f)
      f.cut += strike.excavated ?? 0
      if (f.sound && t > 0.67) {
        f.sound = false
        strike.excavated = f.cut
        effects?.footfall(strike, s.light, dt)
        play(strike)
      }
    }
    f.age += dt
  }
  function swing(f, u, moving) {
    const starting = f.planted
    if (starting) { f.start.copy(f.pos); f.last.copy(f.pos); f.planted = false }
    const pace = moving ? clamp(Math.abs(s.speed) / 0.67, 0, 1) : 0
    const lead = mix(0.038, stride * (0.45 + 0.96 * (1 - u)), pace) * direction
    locate(tmp, f.side * 0.113, lead)
    // In a worn snow path the boot can move closer to the centreline.
    // Probe ahead while swinging only. A planted foot must stay locked.
    if (snow) {
      const packed = ground.surfaceAt(tmp.x, tmp.z, point).compaction
      const inset = 0.038 * smooth((packed - 0.14) / 0.54)
      tmp.addScaledVector(s.right, -f.side * inset)
    }
    if (starting) f.goal.copy(tmp)
    else {
      tmp.x -= f.goal.x; tmp.z -= f.goal.z
      f.goal.addScaledVector(tmp, Math.min(1, 0.054 / Math.max(0.0001, Math.hypot(tmp.x, tmp.z))))
    }
    ground.surfaceAt(f.goal.x, f.goal.z, point)
    f.goal.y = mix(point.undisturbed, point.height, smooth((u - 0.49) / 0.46))
    f.pos.lerpVectors(f.start, f.goal, smooth(u))
    f.pos.addScaledVector(s.right, f.side * 0.034 * Math.sin(Math.PI * u))
    f.forward.lerp(s.forward, 0.32).normalize()
    // Roll off the toe, then present the heel to the approaching slope.
    // Fade the swing rotation before either contact becomes locked.
    const toe = direction * (0.32 * Math.sin(2 * Math.PI * u) + 0.13 * Math.sin(Math.PI * u))
    const slope = incline(f.goal, f.forward, 0.125, 0)
    f.normal.lerp(tmp.copy(up).addScaledVector(f.forward, slope + toe).normalize(), 0.52).normalize()
    const raise = (s.posture === 'crouch' ? 0.098 : Math.abs(s.speed) > 2 ? 0.263 : 0.152) + (snow ? 0.068 : 0)
    f.pos.y += Math.sin(Math.PI * u) * raise
    if (snow && Math.hypot(f.pos.x - f.last.x, f.pos.z - f.last.z) > 0.047) {
      // The trailing shin cuts a shallower channel between the planted
      // wells. The floor is shared by all subsequent passes through it.
      // Test clearance at the toe and the trailing heel. A lifted boot
      // does not dig on its way over the lip. The front of a moving boot
      // can break fresh snow while its centre is still in an older hole.
      const level = ground.surfaceAt(f.pos.x, f.pos.z, point).undisturbed
      const submerged = level + 0.134 * Math.abs(toe) - Math.min(f.pos.y, f.last.y)
      if (submerged > 0) {
        const power = clamp(0.096 + submerged / ground.depth, 0.11, 0.85)
        const brush = press('foot', f.pos, s.forward, f.last, 0.188, 0.239, power, 0, f.side, true)
        if (brush.changed && (brush.excavated > 0.006 || u < 0.38)) effects?.scuff(brush, s.light, dt)
      }
      f.last.copy(f.pos)
    }
  }
  function restFeet(impact = 0.35, snap = false) {
    for (let i = 0; i < 2; i++) {
      const f = s.feet[i]
      plant(f, i ? -0.114 : 0.118, impact, snap)
      if (snap) load(f)
    }
    if (snap) { surface(s.feet[0]); surface(s.feet[1]) }
    s.gait = 0.025; resting = true; firstStride = 1
  }
  function followFeet(moving, run, angular) {
    const crouch = s.posture === 'crouch'
    if (s.landing > 0.21) moving = false
    const running = smooth((Math.abs(s.speed) - 1.47) / 1.23)
    const grade = Math.abs(incline(s.origin, s.forward, 0.32, 0))
    stride = (crouch ? 0.39 : mix(snow ? 0.491 : 0.578, snow ? 0.77 : 0.86, running)) *
      (1 - 0.27 * smooth(grade / 0.76))
    const step = Math.max(Math.abs(s.speed) * dt, Math.abs(angular) * stride * 1.46)
    const settling = !moving && (!s.feet[0].planted || !s.feet[1].planted)
    if (moving) {
      // Start with the leading boot as support. A half-length first
      // stride keeps the trailing knee out of the ground after a stop.
      if (resting) {
        const a = tmp.copy(s.feet[0].pos).sub(s.origin).dot(s.forward) * direction
        const b = tmp.copy(s.feet[1].pos).sub(s.origin).dot(s.forward) * direction
        s.gait = a >= b ? 0.024 : 0.524
        firstStride = clamp(stride / (stride * 0.48 + Math.max(a, b, -0.08)), 1, 2.2)
        resting = false
      }
      s.gait = (s.gait + step * firstStride / (2 * stride)) % 1
    } else if (settling) s.gait = (s.gait + dt * 1.45) % 1
    else resting = true
    for (let i = 0; i < 2; i++) {
      const f = s.feet[i], t = (s.gait + i * 0.5) % 1, support = mix(0.538, 0.42, running)
      if (t >= support && (moving || !f.planted)) swing(f, (t - support) / (1 - support), moving)
      else {
        if (!f.planted) {
          plant(f, null, mix(0.51, 0.83, running))
          firstStride = 1
        }
        load(f)
      }
    }
    let grip = 0, weight = 0, sink = 0
    for (let i = 0; i < 2; i++) {
      const f = s.feet[i]
      if (!f.planted) continue
      // The other foot may have moved this lip during the same tick.
      surface(f)
      const w = smooth(f.age / 0.145)
      grip += f.point.grip * w; sink += f.sink * w; weight += w
    }
    if (weight > 0.35) {
      s.grip = grip / weight; s.sink = sink / weight
      compression = mix(compression, s.sink, 0.19)
    }
    const floor = ground.surfaceAt(s.x, s.z, point).undisturbed - compression
    base += clamp(floor - base, -0.064, 0.064)
    s.origin.set(s.x, base, s.z)
    s.motion = moving || settling ? (crouch ? 'sneak' : run && running > 0.21 ? 'run' : 'walk') : crouch ? 'crouch' : 'idle'
    s.phase = moving || settling ? s.gait : (s.time / 2.5) % 1
    if (s.landing > 0) {
      s.landing -= dt; s.motion = 'land'; s.phase = 0.21 + (0.34 - s.landing) * 1.56
    }
  }
  function body(slide, snap) {
    const move = Math.abs(s.speed) > 0.015, offset = slide ? 0.135 : -0.24
    locate(tmp, slide ? 0.018 * Math.sin(s.distance * 2.7) : 0, offset)
    const distance = Math.hypot(tmp.x - lastBody.x, tmp.z - lastBody.z)
    if (!bodyReady || distance > 0.052) {
      const contact = press('body', tmp, s.forward, bodyReady ? lastBody : null,
        slide ? 0.52 + 0.037 * Math.sin(s.distance * 4.3) : 0.68, slide ? 1.43 : 1.98,
        slide ? 0.88 + 0.063 * Math.cos(s.distance * 2.2) : 0.94, 0.29, 1, false)
      travelSinceKick += distance
      if (!snap && bodyReady && travelSinceKick > 0.19) {
        effects?.scuff(contact, s.light, dt); travelSinceKick = 0
      }
      lastBody.copy(tmp); bodyReady = true
    }
    ground.surfaceAt(s.x, s.z, point)
    s.sink = point.sinkDepth; s.grip = point.grip; s.maxSink = Math.max(s.maxSink, s.sink)
    s.pitch = Math.atan(incline(tmp.set(s.x, 0, s.z), s.forward, 0.46, 0.07))
    // A temporal filter on world height would lift a fast slider above
    // the dune. Only damp local irregularities around its moving slope.
    base = point.height
    s.origin.set(s.x, base + (slide ? 0.038 : 0.018), s.z); s.ik = false
    s.motion = slide ? 'slide' : move ? 'crawl' : 'prone'
    s.phase = move ? (s.distance / (slide ? 4.65 : 0.95)) % 1 : (s.time / 2.33) % 1
  }
  function touch(i, pos, radius) {
    const sample = ground.surfaceAt(pos.x, pos.z, point)
    if (sample.height < pos.y - radius - 0.012) { touching[i] = 0; return sample.height + radius }
    const p = dragged[i]
    if (!touching[i] || Math.hypot(p.x - pos.x, p.z - pos.z) > 0.039) {
      const width = 2.45 * radius
      const pressure = clamp((sample.undisturbed - pos.y + radius) / (0.46 * ground.depth), 0.14, 1)
      press('body', pos, s.forward, touching[i] ? p : null, width, width * 1.53, pressure, 0.11, i % 2 ? 1 : -1, true)
      p.copy(pos); touching[i] = 1
    }
    return ground.at(pos.x, pos.z) + radius
  }
  function drive(snap) {
    let sink = 0, grip = 0
    // Project the wheelbase onto the grade instead of stretching it
    // horizontally. The tyre on the inside of a turn travels less.
    tmp.set(s.x, 0, s.z)
    const pitch = incline(tmp, s.forward, 1.025, 0), roll = incline(tmp, s.right, 0.784, 0)
    chassisNormal.copy(up).addScaledVector(s.forward, pitch).addScaledVector(s.right, roll).normalize()
    alongRoad.copy(s.forward).addScaledVector(up, -pitch).normalize()
    crossRoad.crossVectors(alongRoad, chassisNormal).normalize()
    for (let i = 0; i < 4; i++) {
      const w = vehicle.wheels[i], tangent = Math.tan(s.steer)
      const angle = s.heading + (w.front ? Math.atan2(2.05 * tangent, 2.05 - w.side * tangent) : 0)
      w.forward.set(Math.sin(angle), 0, -Math.cos(angle)); w.axle.crossVectors(w.forward, up)
      const p = w.position, oldX = p.x, oldZ = p.z
      p.copy(tmp).addScaledVector(crossRoad, w.side).addScaledVector(alongRoad, w.longitudinal)
      const grade = incline(p, w.forward, 0.34, 0), bank = incline(p, w.axle, 0.23, 0)
      w.up.copy(up).addScaledVector(w.forward, grade).addScaledVector(w.axle, bank).normalize()
      w.forward.addScaledVector(up, -grade).normalize(); w.axle.crossVectors(w.forward, w.up).normalize()
      const x = p.x - oldX, z = p.z - oldZ, y = -(w.up.x * x + w.up.z * z) / w.up.y
      const path = snap ? 0 : Math.sign(s.speed) * Math.hypot(x, y, z)
      const rolling = spin && !w.front ? 7.9 * dt : path
      w.angularSpeed = rolling / (w.radius * dt)
      w.travel += rolling
      const slip = Math.abs(rolling - path)
      const distance = Math.hypot(p.x - w.stamp.x, p.z - w.stamp.z)
      if (snap || distance > 0.033 || slip > 0.001) {
        press('tyre', p, w.forward, snap ? null : w.stamp, w.width, 0.275, 0.91, 0.07, 1, false, slip, w.travel)
        w.stamp.copy(p)
      }
      ground.surfaceAt(p.x, p.z, point)
      p.y = point.height; w.center.copy(p).addScaledVector(w.up, w.radius)
      sink += point.sinkDepth; grip += point.grip
    }
    wheels?.update(vehicle, s, dt, s.time)
    s.sink = sink / 4; s.grip = grip / 4; s.maxSink = Math.max(s.maxSink, s.sink)
    vehicle.pose(s); s.ik = false; s.motion = 'drive'; s.phase = (s.time / 1.667) % 1
  }
  function change(posture, snap = false) {
    if (s.air > 0 || !['stand', 'crouch', 'prone', 'slide', 'drive'].includes(posture)) return
    if (posture === 'slide' && !dune) posture = 'prone'
    const wasDrive = s.drive, wasLow = s.posture === 'slide' || s.posture === 'prone'
    s.posture = posture; s.drive = posture === 'drive'; s.ik = !s.drive
    s.landing = 0; s.pitch = s.roll = 0; bodyReady = false; travelSinceKick = 0
    touching.fill(0)
    vehicle.root.visible = s.drive
    if (wasDrive !== s.drive) { s.speed = 0; s.steer = 0; wheels?.reset() }
    if (s.drive) { for (const w of vehicle.wheels) w.travel = 0; drive(true) }
    else if (posture === 'prone' || posture === 'slide') { s.speed = posture === 'slide' ? 1.2 : 0; body(posture === 'slide', true) }
    else {
      if (wasLow || wasDrive) { s.speed = 0; stand() }
      followFeet(false, false, 0)
    }
    figure.pose(s, dt, snap || s.drive !== wasDrive)
    if (snap && (posture === 'prone' || posture === 'slide')) figure.drag(touch, posture === 'slide')
  }
  function stand() {
    restFeet(0.35, true)
    base = (s.feet[0].pos.y + s.feet[1].pos.y) / 2
    compression = (s.feet[0].sink + s.feet[1].sink) / 2
    s.origin.set(s.x, base, s.z)
  }
  function reset(posture = 'stand', history = true) {
    if (!['stand', 'crouch', 'prone', 'slide', 'drive'].includes(posture)) posture = 'stand'
    ground.clear(); ground.move(0, 0); effects?.clear(); soles?.reset(); wheels?.reset()
    figure.coat?.(-1, 0, 0, 0); figure.coat?.(1, 0, 0, 0)
    s.x = s.z = s.speed = s.steer = s.heading = s.time = s.distance = s.air = s.landing = 0
    s.steps = s.maxError = s.maxDrift = s.maxSink = s.driftSamples = serial = 0
    s.drive = spin = down = false; s.posture = 'stand'; direction = 1; axes()
    s.ik = true; s.pitch = 0; bodyReady = false; travelSinceKick = 0; previousMotion = ''
    s.origin.set(0, 0, 0)
    if (history && posture !== 'drive') {
      // A short approach gives the first frame a scale and a readable path.
      for (let i = 10; i > 0; i--) {
        const z = i * 0.48 - 0.086, side = i % 2 ? -1 : 1
        const x = side * 0.115 + 0.245 * Math.sin(z * 0.9) * Math.min(1, z / 2)
        ground.stamp({ x, z, side, dx: -0.12 * Math.cos(z * 0.9), dz: -1, width: 0.158, pressure: 0.94 })
        if (snow) ground.stamp({ x, z, fromX: x + 0.055 * Math.cos(z), fromZ: z + 0.49, side, drag: true,
          pressure: 0.36 + 0.07 * Math.cos(i * 3.64), width: 0.2, length: 0.25 })
      }
      ground.step(0.68)
    }
    if (posture !== 'drive' && posture !== 'prone' && posture !== 'slide') stand()
    change(posture, true)
  }

  function tick(input) {
    s.time += dt
    const turn = clamp(input.turn ?? 0, -1, 1), throttle = clamp(input.move ?? 0, -1, 1)
    const prone = s.posture === 'prone', slide = s.posture === 'slide', crouch = s.posture === 'crouch'
    const run = !!input.run && !prone && !crouch && !s.drive
    ground.surfaceAt(s.x, s.z, here)
    const resistance = here.resistance
    spin = s.drive && !!input.spin && throttle > 0
    const top = s.drive ? 10.4 : prone ? 0.62 : crouch ? 1.04 : run ? 3.65 : 1.67
    const target = spin ? 0 : top * throttle * (1 - resistance * (s.drive ? 0.21 : 0.32))
    if (slide) {
      const gradient = (ground.at(s.x - s.forward.x * 0.83, s.z - s.forward.z * 0.83) -
        ground.at(s.x + s.forward.x * 0.83, s.z + s.forward.z * 0.83)) / 1.66
      s.speed = clamp(s.speed + dt * (9.81 * (gradient - s.grip * 0.33) - 0.079 * s.speed * s.speed + throttle), 0, 6.4)
    } else if (s.air <= 0) {
      const accel = s.drive ? (spin || throttle === 0 ? 9.5 : 5.9) : 11
      const velocity = s.landing > 0.21 ? 0 : target
      s.speed += clamp(velocity - s.speed, -accel * dt, accel * dt)
    }
    s.steer = mix(s.steer, turn * 0.48, 0.14)
    const steering = s.drive ? Math.atan(0.5 * Math.tan(s.steer)) : 0
    const angular = s.drive ? 2 * Math.sin(steering) * s.speed * dt / 2.05 : turn * dt * (slide ? 0.9 : 2.24)
    s.heading += angular; axes()
    if (Math.abs(s.speed) > 0.03) direction = Math.sign(s.speed)
    const heading = s.heading + steering - (s.drive ? angular * 0.5 : 0)
    s.x += Math.sin(heading) * s.speed * dt; s.z -= Math.cos(heading) * s.speed * dt
    s.distance += Math.abs(s.speed) * dt
    ground.move(s.x, s.z); ground.step(dt)
    s.ik = true; s.pitch = 0
    if (s.drive) drive(false)
    else if (prone || slide) body(slide, false)
    else {
      if (input.jump && !down && s.air <= 0 && s.landing <= 0) {
        s.air = dt; flight = 0.74; takeoff = base
        s.feet[0].planted = s.feet[1].planted = false
      }
      if (s.air > 0) {
        const t = s.air / flight
        const target = ground.surfaceAt(s.x, s.z, point).undisturbed
        s.ik = false; s.sink = s.grip = 0
        s.origin.set(s.x, mix(takeoff, target, t) + 4.905 * s.air * (flight - s.air), s.z)
        s.motion = t < 0.43 ? 'jump' : 'air'; s.phase = t < 0.43 ? 0.29 + t * 0.72 : t * 0.47
        s.air += dt
        if (s.air >= flight) {
          s.ik = true; s.air = 0; s.landing = 0.34; base = target
          compression = 0; s.speed *= 0.3
          restFeet(1); followFeet(false, false, 0)
        }
      } else followFeet(Math.abs(s.speed) > 0.02 || Math.abs(angular) > 0.0001, run, angular)
    }
    down = !!input.jump
    effects?.update(dt)
    figure.pose(s, dt, previousMotion === 'drive' && !s.drive)
    if (prone || slide) figure.drag(touch, slide)
    previousMotion = s.motion
    s.maxError = Math.max(s.maxError, figure.metrics.error)
  }
  return { state: s, tick, change, reset }
}
