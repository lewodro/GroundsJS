// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import {
  BackSide, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Fog, Group,
  HemisphereLight, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Quaternion, ShaderMaterial, SphereGeometry, SRGBColorSpace, Uint16BufferAttribute, Vector3
} from 'three'
import { grain, noise, smooth } from '../../src/reactive/terrain.js'

const { abs, sin, cos, tanh, PI } = Math
const axis = new Vector3(0, 1, 0)
export function siteHeight(material) {
  const sand = material === 'sand' || material === 'wetSand'
  if (sand) return (x, z) => 4.13 * tanh((z + 4.6) / 6.14) - 2.62 +
    0.054 * sin(x * 0.83 + z * 0.3) + 0.61 * sin(x * 0.253 + z * 0.164) * sin(x * 0.41 - z * 0.073)
  const rise = material === 'snow' ? 1 : 0.46
  return (x, z) => rise * (0.062 * sin(x * 1.03 - 0.29 * z) + 0.053 * cos(z * 0.73) +
    smooth(2.4, 12, Math.abs(x)) * (0.88 + 0.59 * sin(0.35 * z + 0.36 * x) + 0.47 * cos(x * 0.78 - z * 0.21)) +
    0.39 * sin(0.22 * x) * cos(0.21 * z))
}

function sky() {
  const uniforms = {
    horizon: { value: new Color() }, zenith: { value: new Color() },
    sun: { value: new Vector3() }, warm: { value: new Color() }
  }
  const material = new ShaderMaterial({
    uniforms, side: BackSide, depthWrite: false,
    vertexShader: `varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
    uniform vec3 horizon, zenith, sun, warm;
    void main(){
      vec3 d=normalize(ray);
      float mu=max(0.,dot(d,sun));
      float air=1.-exp(-max(0.,d.y)*3.4);
      vec3 rgb=mix(horizon,zenith,air);
      rgb+=warm*(.22*pow(mu,12.)+.43*pow(mu,132.)+.88*smoothstep(.99980,.99993,mu));
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`
  })
  const mesh = new Mesh(new SphereGeometry(185, 32, 18), material)
  mesh.renderOrder = -5; mesh.frustumCulled = false
  return mesh
}

// Two distant folds. Break their crests with successively smaller ridges.
// Bake their light and haze into vertices each time the sun changes.
function ridge(seed, sand, layer) {
  const segments = 884, bands = 35, n = (segments + 1) * (bands + 1)
  const positions = new Float32Array(3 * n), colours = new Float32Array(3 * n)
  const faces = new Uint16Array(6 * segments * bands)
  let f = 0
  for (let b = 0; b <= bands; b++) for (let i = 0; i <= segments; i++) {
    const k = b * (segments + 1) + i, t = i / segments * 2 * PI, u = b / bands
    const radius = 37 + 47 * layer + u * (47 + layer * 19)
    const x = sin(t) * radius, z = -cos(t) * radius
    const basin = noise(x * 0.045, z * 0.045, seed)
    const vein = 1 - abs(noise(x * 0.087 + basin * 1.44, z * 0.085, seed + 2)) * 2
    const stone = noise(x * 0.28 + vein, z * 0.28, seed + 3) + 0.39 * noise(x * 0.74, z * 0.74, seed + 19)
    const crest = Math.exp(-((u - 0.69 - 0.062 * sin(7 * t)) ** 2) * 11.6)
    const cut = 0.87 + 0.39 * sin(3 * t + layer * 6.78) - 0.24 * cos(t * 7 - layer * 1.8)
    const h = (0.033 + 0.063 * layer) * cut + basin * 0.086 + vein * 0.034 + stone * 0.024
    const y = (sand ? 0.67 : 1) * radius * (h * crest + u * 0.02) - 2.4 * (1 - u)
    positions[k * 3] = x; positions[k * 3 + 1] = y; positions[k * 3 + 2] = z
    if (i < segments && b < bands) {
      faces[f++] = k; faces[f++] = k + 1; faces[f++] = k + segments + 1
      faces[f++] = k + 1; faces[f++] = k + segments + 2; faces[f++] = k + segments + 1
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new Float32BufferAttribute(colours, 3))
  g.setIndex(new Uint16BufferAttribute(faces, 1)); g.computeVertexNormals()
  const mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false }))
  mesh.renderOrder = -3; mesh.frustumCulled = false
  const p = new Vector3(), normal = new Vector3(), col = new Color()
  function shade(sun, horizon, evening) {
    const low = new Color(sand ? 0x8c4e31 : evening ? 0x443c50 : 0x2d475b)
    const cool = new Color(sand ? 0xc98d5a : evening ? 0x746e85 : 0x94b2cd)
    const bright = new Color(sand ? 0xf2c078 : evening ? 0xffc798 : 0xfafcff)
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(g.attributes.position, i)
      normal.fromBufferAttribute(g.attributes.normal, i)
      const elev = p.y / p.length(), warm = Math.max(0, normal.dot(sun))
      const frost = smooth(0.026, 0.144, elev + (normal.y - 0.45) * 0.094)
      const fog = 0.43 + 0.18 * layer + 0.52 * (1 - smooth(-0.02, 0.074, elev))
      col.copy(low).lerp(cool, frost).lerp(bright, warm * (0.11 + 0.87 * frost))
        .lerp(horizon, Math.min(1, fog))
      g.attributes.color.setXYZ(i, col.r, col.g, col.b)
    }
    g.attributes.color.needsUpdate = true
  }
  return { mesh, shade }
}

// Paint one branch, not a view of a tree. The needles and the little
// pillows of snow are baked once and mip-filtered on curved boughs.
function frond(seed, winter) {
  const canvas = document.createElement('canvas')
  canvas.width = 384; canvas.height = 256
  const ctx = canvas.getContext('2d')
  let count = 0
  const rand = () => grain(++count, seed, 53)
  function twig(a, b, x, y, width, colour) {
    ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(x, y)
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke()
  }
  ctx.lineCap = 'round'
  const dark = winter ? '#172e31' : '#212d19', green = winter ? '#2e5144' : '#495631'
  twig(0, 128, 343, 128, 11, '#514433')
  for (let i = 0; i < 53; i++) {
    const t = i / 53, side = i % 2 ? 1 : -1, a = t * 336, b = 128 + (rand() - 0.5) * 13
    const x = a + (0.52 + rand() * 0.4) * (112 - 72 * t)
    const y = b + side * (0.65 + 0.35 * rand()) * (98 - t * t * 84)
    twig(a, b, x, y, 4, dark)
    for (let j = 0; j < 19; j++) {
      const u = j / 19, sign = j % 2 ? 1 : -1
      const px = a + (x - a) * u, py = b + (y - b) * u
      const lx = px + 4 + rand() * 19, ly = py + side * 4 + sign * (3 + 15 * rand())
      twig(px, py, lx, ly, 2.6, rand() > 0.42 ? green : dark)
      for (let k = 0; k < 5; k++) twig(lx, ly, lx + rand() * 11, ly + 14 * (rand() - 0.5), 1.4, k < 3 ? dark : green)
    }
  }
  if (winter) for (let i = 0; i < 46; i++) {
    if (rand() < 0.15) continue
    const t = i / 46, sign = i % 2 ? 1 : -1, size = 0.53 + 0.65 * rand()
    const length = (0.55 + rand() * 0.37) * (84 - t * t * 67)
    for (let j = 0; j < 10; j++) {
      const u = j / 10, x = 33 + 289 * t + u * (94 - 66 * t)
      const y = 128 + sign * u * length
      const r = (8 + 14 * rand()) * size * (1 - 0.62 * u)
      ctx.fillStyle = '#91a5b8'
      ctx.beginPath(); ctx.ellipse(x - 1, y + sign * 2, 1.26 * r, 0.82 * r, sign * 0.65, 0, PI * 2); ctx.fill()
      ctx.fillStyle = rand() > 0.36 ? '#eff6ff' : '#dce8f3'
      ctx.beginPath(); ctx.ellipse(x, y, 1.12 * r, r * 0.77, sign * 0.65, 0, PI * 2); ctx.fill()
    }
  }
  ctx.fillStyle = '#48382a'; ctx.fillRect(0, 0, 20, 20)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 2
  return map
}

function spruce(seed) {
  let serial = 0
  const rand = () => grain(++serial, seed, 491)
  const position = [], colour = [], uv = [], faces = []
  function vertex(x, y, z, s, t, tone) {
    position.push(x, y, z); colour.push(tone, tone, tone); uv.push(s, t)
  }
  for (let i = 0; i <= 8; i++) {
    const a = i * PI / 4
    vertex(cos(a) * 0.019, -0.07, sin(a) * 0.019, 0.024, 0.96, 0.74)
    vertex(cos(a) * 0.002, 1, sin(a) * 0.002, 0.024, 0.96, 0.96)
    if (i < 8) { const j = i * 2; faces.push(j, j + 1, j + 2, j + 1, j + 3, j + 2) }
  }
  for (let level = 0; level < 22; level++) {
    const t = level / 22, base = 0.165 + 0.856 * t, twist = rand() * 2 * PI, count = 9 - Math.floor(4 * t)
    for (let j = 0; j < count; j++) {
      if (rand() < 0.095) continue
      const angle = twist + (j + rand() * 0.46) * 2 * PI / count, x = cos(angle), z = sin(angle)
      const reach = 0.009 + (1 - t) ** 0.79 * (0.131 + rand() * 0.086), y = base + (rand() - 0.5) * 0.035
      const bend = (1 - t) * (0.016 + rand() * 0.063) - t * 0.028
      const tone = 0.68 + rand() * 0.29, lean = (rand() - 0.5) * 0.058, width = reach * (0.36 + rand() * 0.18)
      for (let k = 0; k < 3; k++) for (let side = -1; side <= 1; side++) {
        const d = k / 2, w = side * width * (k ? 1 : 0.75)
        const h = y - bend * d - (k === 1 ? 0.06 * reach : 0) - abs(w) * 0.69 + side * lean * (1 - t)
        const i = position.length / 3
        vertex(x * d * reach - z * w, h, z * d * reach + x * w,
          d, (1 + side * 0.965) * 0.5, (0.4 + d * 0.6) * tone)
        if (k < 2 && side < 1) faces.push(i, i + 1, i + 3, i + 1, i + 4, i + 3)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('color', new Float32BufferAttribute(colour, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(faces); g.computeVertexNormals()
  return g
}

function verge(ground, seed) {
  const winter = ground.material === 'snow', dune = ground.material === 'sand' || ground.material === 'wetSand'
  const group = new Group(), matrix = new Matrix4(), q = new Quaternion(), coord = new Vector3(), scale = new Vector3()
  const foliage = dune ? null : new MeshLambertMaterial({
    vertexColors: true, side: DoubleSide, map: frond(seed, winter), alphaTest: 0.39
  })
  const stone = new MeshLambertMaterial({ color: dune ? 0x956447 : winter ? 0x6a7377 : 0x524738, flatShading: true })
  const rocks = new InstancedMesh(new IcosahedronGeometry(1, 0), stone, 240)
  rocks.castShadow = rocks.receiveShadow = true; group.add(rocks)
  const trees = []
  if (!dune) for (let i = 0; i < 3; i++) {
    const tree = new InstancedMesh(spruce(seed + i), foliage, 92)
    tree.frustumCulled = false; tree.castShadow = true
    trees.push(tree); group.add(tree)
  }
  rocks.frustumCulled = false
  let cx = Infinity, cz = Infinity
  function move(x, z) {
    const u = Math.round(x / 4), v = Math.round(z / 4)
    if (cx === u && cz === v) return
    cx = u; cz = v; rocks.count = 0
    for (const tree of trees) tree.count = 0
    for (let i = u - 10; i <= u + 10; i++) for (let j = v - 10; j <= v + 10; j++) {
      const a = grain(i, j, seed), b = grain(i, j, seed + 17), c = grain(i, j, seed + 25)
      const px = (i + a) * 4, pz = (j + b) * 4
      if (abs(px) < 6.3 + 1.4 * sin(pz * 0.5) || (i - u) ** 2 + (j - v) ** 2 > 107) continue
      const floor = ground.at(px, pz), product = 0.5 + 0.5 * sin(i * 0.73 - j * 0.38)
      if (!dune && c < 0.27 + 0.51 * product) {
        const tree = trees[Math.floor(b * 3)], h = 2.6 + a * 4.6 + 1.7 * product
        if (tree.count < tree.instanceMatrix.count) {
          const spread = h * (0.74 + grain(i, j, seed + 75) * 0.51)
          coord.set(px, floor - 0.22, pz); scale.set(spread, h * (0.9 + c * 0.25), spread)
          tree.setMatrixAt(tree.count++, matrix.compose(coord, q.setFromAxisAngle(axis, b * 6.28), scale))
        }
      } else if (c > (dune ? 0.872 : 0.64)) {
        const h = (dune ? 0.42 : 1.08) * (0.18 + a)
        coord.set(px, floor - h * 0.18, pz); scale.set(h, h * (0.52 + 0.35 * a), h * 1.21)
        rocks.setMatrixAt(rocks.count++, matrix.compose(coord, q.setFromAxisAngle(axis, b * 6.28), scale))
      }
    }
    for (const tree of trees) tree.instanceMatrix.needsUpdate = true
    rocks.instanceMatrix.needsUpdate = true
  }
  return { group, move, dispose() { foliage?.map.dispose() } }
}

export function makeLandscape(scene, ground, seed) {
  const dome = sky(), sand = ground.material === 'sand' || ground.material === 'wetSand', rim = verge(ground, seed)
  const near = ridge(seed + 47, sand, 0), distant = ridge(seed + 91, sand, 1)
  const sun = new DirectionalLight(), hemi = new HemisphereLight()
  const group = new Group(), direction = new Vector3(), direct = new Color(), ambient = new Color()
  sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.00021; sun.shadow.radius = 1.48
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 0.8, far: 49 })
  const across = new Vector3(), vertical = new Vector3()
  const texel = 22 / sun.shadow.mapSize.x
  scene.fog = new Fog(0xcfdfea, 8, 41)
  group.add(dome, near.mesh, distant.mesh, rim.group, sun, sun.target, hemi); scene.add(group)
  function light(evening) {
    const horizon = scene.fog.color.setHex(evening ? 0xe9ad83 : sand ? 0xf0dfc3 : 0xc3d7e4)
    const u = dome.material.uniforms
    u.horizon.value.copy(horizon); u.zenith.value.setHex(evening ? 0x4c5f8c : 0x5087bb)
    u.warm.value.setHex(evening ? 0xffb76e : 0xfff1d8)
    direction.set(evening ? -0.88 : -0.66, evening ? 0.236 : 0.72, evening ? -0.412 : -0.43).normalize()
    u.sun.value.copy(direction)
    across.crossVectors(axis, direction).normalize(); vertical.crossVectors(direction, across)
    direct.setRGB(evening ? 1.97 : 1.13, 1.04, evening ? 0.57 : 0.91)
    ambient.setRGB(evening ? 0.122 : 0.255, evening ? 0.191 : 0.388, evening ? 0.36 : 0.571)
    ground.setSun(direction, direct, ambient)
    sun.color.setHex(evening ? 0xffb979 : 0xffefd7); sun.intensity = evening ? 3.56 : 3.1
    hemi.color.setHex(evening ? 0xa2b4ee : 0xd5e6ff); hemi.groundColor.setHex(sand ? 0xd2a979 : ground.material === 'snow' ? 0xb8cfe1 : 0x917152)
    hemi.intensity = evening ? 1.52 : 1.91
    near.shade(direction, horizon, evening); distant.shade(direction, horizon, evening)
  }
  function update(s, camera) {
    const y = ground.surfaceAt(s.x, s.z, support).undisturbed
    const focus = sun.target.position.set(s.x, y, s.z)
    const a = across.dot(focus), b = vertical.dot(focus)
    focus.addScaledVector(across, Math.round(a / texel) * texel - a)
      .addScaledVector(vertical, Math.round(b / texel) * texel - b)
    sun.position.copy(focus).addScaledVector(direction, 25)
    dome.position.copy(camera.position)
    near.mesh.position.set(camera.position.x, y - 0.55, camera.position.z)
    distant.mesh.position.copy(near.mesh.position)
    rim.move(s.x, s.z)
  }
  const support = { normal: [0, 1, 0] }
  function release() {
    rim.dispose(); sun.shadow.dispose()
    sun.shadow.map = sun.shadow.mapPass = null
  }
  return { group, light, update, release, dispose() { release(); group.removeFromParent() } }
}
