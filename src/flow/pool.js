// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
const { cos, sin, min, max, abs } = Math
export function debrisPool(f, capacity, onImpact, onImmersion) {
  const large = [],
    twigs = [],
    bodies = [],
    obstacle = new Int32Array(f.depth.length),
    half = f.size / 2
  function add(kind, x, z, length, radius, angle = 0) {
    if (bodies.length >= capacity) return null
    const b = {
      kind,
      x,
      z,
      length,
      radius,
      angle,
      pitch: 0,
      stack: 0,
      y: f.at(x, z),
      vx: 0,
      vz: 0,
      turn: 0,
      held: false,
      dirt: 0,
      snag: null,
      release: 0,
    }
    if (
      !['twig', 'stone', 'branch', 'trunk'].includes(kind) ||
      !(length > 0 && radius > 0 && Number.isFinite(x + z + angle + length + radius))
    )
      throw new RangeError('Invalid debris')
    if (kind !== 'twig') large.push(b)
    else twigs.push(b)
    bodies.push(b)
    return b
  }
  // Closest point on a capsule axis.
  function along(b, x, z, c = cos(b.angle), s = sin(b.angle)) {
    return max(-b.length / 2, min(b.length / 2, (x - b.x) * c + (z - b.z) * s))
  }
  // Each bit represents a large body. Union the bins intersecting a
  // capsule's bounding square and visit contacts in stable insertion order.
  const bins = 16,
    words = Math.ceil(capacity / 32)
  const cells = new Uint32Array(bins * bins * words),
    hits = new Uint32Array(words)
  function bin(x) {
    return max(0, min(bins - 1, Math.floor(((x + half) * bins) / f.size)))
  }
  function candidates(b, k) {
    const r = b.length * 0.5 + b.radius + 0.09
    const l = bin(b.x - r),
      right = bin(b.x + r),
      top = bin(b.z - r),
      bottom = bin(b.z + r)
    const word = k >>> 5,
      mask = 1 << (k & 31)
    hits.fill(0, 0, word + 1)
    for (let row = top; row <= bottom; row++)
      for (let col = l; col <= right; col++) {
        const address = (row * bins + col) * words
        for (let j = 0; j <= word; j++) hits[j] |= cells[address + j]
        cells[address + word] |= mask
      }
  }
  // Held trunks intercept small tracers before their centres enter the
  // depleted cell under the wood. Release them if the trunk moves away.
  const barriers = new Array(capacity)
  let barrierCount = 0
  function caught(b, k) {
    if (b.snag) {
      const a = b.snag
      const t = along(a, b.x, b.z)
      const gap = Math.hypot(b.x - a.x - t * cos(a.angle), b.z - a.z - t * sin(a.angle))
      if (a.held && gap < a.radius + b.length && f.stats.ticks < b.release) {
        b.y = max(a.y + b.radius, f.at(b.x, b.z))
        return true
      }
      b.snag = null
      b.release = f.stats.ticks + 45
    }
    if (f.stats.ticks < b.release) return false
    for (let j = 0; j < barrierCount; j++) {
      const a = barriers[j],
        t = along(a, b.x, b.z)
      const x = b.x - a.x - t * cos(a.angle),
        z = b.z - a.z - t * sin(a.angle)
      if (x * b.vx + z * b.vz >= 0 || Math.hypot(x, z) > a.radius + b.length * 0.53) continue
      b.vx = b.vz = b.turn = 0
      b.snag = a
      b.release = f.stats.ticks + 80 + (k % 120)
      b.y = max(a.y + b.radius, f.at(b.x, b.z))
      return true
    }
    return false
  }
  function advance(dt) {
    barrierCount = 0
    for (let j = 0; j < large.length; j++) if (large[j].held) barriers[barrierCount++] = large[j]
    cells.fill(0)
    obstacle.fill(-1)
    for (let k = 0; k < bodies.length; k++) {
      const b = k < large.length ? large[k] : twigs[k - large.length],
        stone = b.kind === 'stone',
        small = b.kind === 'twig'
      const i = f.index(b.x, b.z),
        h = f.depth[i],
        lift = min(1, h / b.radius)
      // Grass catches low-draft brush after the crest passes. Deep
      // water floats it free again. Only the gully supplies a bank mask.
      const pinned = small && h < 0.31 && f.bankGrip?.(b.x, b.z)
      const drag = stone ? 0.09 : pinned ? 0 : lift,
        c = cos(b.angle),
        s = sin(b.angle)
      if (lift > 0.5 && b.dirt <= 0.5) onImmersion?.(b, h)
      b.dirt = max(b.dirt, lift)
      if (small && !b.held && b.snag && caught(b, k)) continue
      if (!b.held) {
        // The rolling nose makes contact before the centre is submerged.
        // Transfer momentum to loose pieces on the dry side of the front.
        if (!pinned && f.channel && h < 0.05 && (!stone || b.radius < 0.21)) {
          const upstream = f.index(b.x, b.z - max(0.48, 1.6 * f.cell))
          if (f.depth[upstream] > 0.36 && f.ground[i] < f.ground[upstream] + 0.26) {
            b.vz += 0.18 * max(0, f.v[upstream]) * (stone ? 0.37 : 0.79)
            b.vx += 0.09 * f.u[upstream]
          }
        }
        b.vx += 0.15 * (drag * f.u[i] - b.vx)
        b.vz += 0.15 * (drag * f.v[i] - b.vz)
        // Long, forked pieces respond to the local velocity difference
        // across their ends. Limit alignment, particularly in a pile.
        const yaw = (c * f.v[i] - s * f.u[i]) * (c * f.u[i] + s * f.v[i])
        if (f.channel && !stone) {
          const dx = 0.42 * b.length * c,
            dz = 0.42 * b.length * s
          const a = f.index(b.x - dx, b.z - dz),
            d = f.index(b.x + dx, b.z + dz)
          const shear = (f.v[d] - f.v[a]) * c - (f.u[d] - f.u[a]) * s
          const spin = (drag * (0.024 * yaw + 0.37 * shear)) / (1 + 8 * b.stack)
          b.turn = 0.945 * b.turn + 0.055 * spin
          b.angle += dt * max(-0.57, min(0.57, b.turn))
        } else {
          b.turn = 0.91 * b.turn + 0.12 * drag * yaw
          b.angle += dt * max(-2, min(2, b.turn))
        }
        b.x += dt * b.vx
        b.z += dt * b.vz
      }
      if (f.recycle && !stone && !b.held && b.z > half - 0.25) {
        f.recycle(b, k)
        b.vx = b.vz = b.stack = 0
      }
      if (small && !b.held && barrierCount && caught(b, k)) continue
      let support = 0
      // A twig only tests the largest obstacle covering its cell.
      if (!small) candidates(b, k)
      let word = 0
      while (true) {
        let j
        if (small) {
          if (word++ || obstacle[i] < 0) break
          j = obstacle[i]
        } else {
          while (word <= k >>> 5 && !hits[word]) word++
          if (word > k >>> 5) break
          const bits = hits[word]
          j = word * 32 + 31 - Math.clz32(bits & -bits)
          hits[word] = bits & (bits - 1)
        }
        const a = large[j]
        if (a.held && b.held) continue
        const reach = (a.length + b.length) / 2 + a.radius + b.radius
        if (abs(a.x - b.x) > reach || abs(a.z - b.z) > reach) continue
        const ax = cos(a.angle),
          az = sin(a.angle)
        const bx = cos(b.angle),
          bz = sin(b.angle)
        let t = along(a, b.x, b.z, ax, az),
          q = 0
        for (let l = 0; l < 3; l++) {
          q = along(b, a.x + t * ax, a.z + t * az, bx, bz)
          t = along(a, b.x + q * c, b.z + q * s, ax, az)
        }
        let dx = b.x + q * c - a.x - t * ax,
          dz = b.z + q * s - a.z - t * az,
          d = Math.hypot(dx, dz)
        if (d < 1e-6) {
          dx = -az * 0.001
          dz = ax * 0.001
          d = 0.001
        }
        if (d >= a.radius + b.radius) continue
        if (f.channel && !stone && !b.held && !small) {
          b.turn += (0.048 * q * (c * dz - s * dx)) / d
        }
        if (
          f.channel &&
          !stone &&
          a.kind !== 'stone' &&
          !b.held &&
          h > 0.04 &&
          (a.held || a.stack > 0.01 || abs(a.vz) < 1.4)
        ) {
          support = max(support, min(0.68, a.stack + a.radius + b.radius))
          b.vz *= 0.76
          b.vx *= 0.8
          if (support < 0.68) continue
        }
        const push = (a.radius + b.radius - d) / max(0.001, d),
          share = b.held ? 0 : a.held || small ? 1 : 0.5
        b.x += dx * push * share
        b.z += dz * push * share
        a.x -= dx * push * (1 - share)
        a.z -= dz * push * (1 - share)
        if (abs(b.vx - a.vx) + abs(b.vz - a.vz) > 1) onImpact?.(a, b)
      }
      b.stack += 0.3 * (support - b.stack)
      const steps = small ? 1 : Math.ceil((b.length / f.cell) * 2)
      for (let j = 0; j <= steps; j++) {
        const t = b.length * (j / steps - 0.5),
          x = b.x + c * t,
          z = b.z + s * t,
          p = f.index(x, z)
        if (!b.held && h > 0.001 && f.ground[p] > f.ground[i] + h + b.radius) {
          b.turn -= dt * t * 3
          b.vx *= 0.62
          b.vz *= 0.62
          b.x -= c * Math.sign(t) * dt
          b.z -= s * Math.sign(t) * dt
        }
        if (!small && (obstacle[p] < 0 || large[obstacle[p]].radius < b.radius)) obstacle[p] = k
        if (!small)
          f.block[p] = min(
            1.2,
            f.block[p] +
              b.radius *
                (f.channel
                  ? stone
                    ? 0.12
                    : b.held
                      ? 1.62
                      : b.stack > 0.04
                        ? 0.58
                        : 0.145
                  : stone
                    ? 0.55
                    : 0.45) *
                min(1, b.length / f.cell),
          )
      }
      b.x = min(half, max(-half, b.x))
      b.z = min(half, max(-half, b.z))
      // Brush fitted per vertex in the gully needs only a centre probe
      // here. Its host transform never drives the contact or flow solve.
      if (small && f.flexibleBrush && !b.held) {
        b.y = f.at(b.x, b.z) + b.radius * (0.51 - 0.26 * lift) + b.stack
        b.pitch = 0
        continue
      }
      const x = c * b.length * 0.45,
        z = s * b.length * 0.45
      const left = f.at(b.x - x, b.z - z),
        right = f.at(b.x + x, b.z + z)
      b.pitch = stone ? 0 : Math.atan2(right - left, b.length * 0.9)
      b.y = stone
        ? f.substrate(b.x, b.z) - b.radius * 0.18
        : max(f.substrate(b.x, b.z), (left + right) * 0.5, f.at(b.x, b.z) - 0.04) +
          b.radius * (0.51 - 0.26 * lift) +
          b.stack
      if (b.held && f.channel) {
        // The displaced column under the log cannot support it. Use the
        // waterlines on the two sides of the axis instead.
        const reach = max(2 * f.cell, 2 * b.radius)
        const up = f.at(b.x + s * reach, b.z - c * reach)
        const down = f.at(b.x - s * reach, b.z + c * reach)
        b.y = max(f.substrate(b.x, b.z) + b.radius * 0.7, (up + down) * 0.5)
      }
    }
  }
  return { add, bodies, advance }
}
