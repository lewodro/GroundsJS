// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import {
  PCFShadowMap, Scene, WebGLRenderer
} from 'three'
import { createReactiveGround } from '../../src/index.js'
import { makeFigure } from './figure.js'
import { makeVehicle } from './vehicle.js'
import { makeSimulation } from './simulation.js'
import { makeLandscape, siteHeight } from './landscape.js'
import { chaseCamera } from './camera.js'
import { compareHeights, timeGround } from './measure.js'

const query = new URLSearchParams(location.search), $ = id => document.getElementById(id)
const canvas = document.querySelector('canvas'), screen = document.documentElement
const surfaces = ['snow', 'mud', 'sand', 'wetSand'], tiers = ['high', 'medium', 'low']
const still = query.has('still'), rawSeed = Number(query.get('seed') ?? 815)
const seed = Number.isFinite(rawSeed) ? rawSeed : 815
const scene = new Scene(), rig = chaseCamera(), camera = rig.camera
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
renderer.setPixelRatio(Math.min(1.5, devicePixelRatio))
const events = new AbortController()
const listen = (target, key, fn, options) => target.addEventListener(key, fn, { ...options, signal: events.signal })
const keyState = new Set(), controls = { move: 0, turn: 0, jump: false, run: false, spin: false }
let site = surfaces.includes(query.get('ground')) ? query.get('ground') : 'snow'
let quality = tiers.includes(query.get('quality')) ? query.get('quality') : 'high'
let evening = query.get('light') === 'evening', paused = false, measuring = false, lost = false, disposed = false
let ground, landscape, sim, audio, sounds, last = 0, debt = 0, request = 0, activeUntil = 0, previousHint = ''
let restored = 0, gamepad = false, readyMs = 0, frames = 0, priming = true, jumpQueued = false
let weather = query.get('refill') ?? 'off', lastRefill = 0
const padButtons = new Uint8Array(18)
screen.classList.toggle('clean', query.has('clean'))

// A host can supply a rig or contact module in the import map.
function optional(name) {
  try { return import.meta.resolve(name) } catch { return null }
}
const contactModule = optional('ground-contacts')
const [figure, contacts] = await Promise.all([
  makeFigure(query.get('rig') !== '0' && optional('ground-rig')),
  query.get('contacts') === '0' || !contactModule ? null : import(contactModule)
    .then(m => typeof m.createGroundContacts === 'function' ? m : null).catch(() => null)
])
const vehicle = makeVehicle(), effects = contacts?.createGroundEffects(scene, { capacity: 480, seed })
scene.add(figure.root, vehicle.root)
$('rig').textContent = (figure.rigged ? 'Animated rig' : 'Marked mannequin') + (contacts ? ' · Contacts' : ' · Surface only')
$('sound').disabled = !contacts
if (!contacts) $('sound').title = 'Contact library unavailable'

function releaseBuffers(root) {
  const materials = new Set(), geometry = new Set(), skeletons = new Set()
  root.traverse(o => {
    if (o.geometry) geometry.add(o.geometry)
    if (o.material) materials.add(o.material)
    if (o.skeleton) skeletons.add(o.skeleton)
    if (o.isInstancedMesh) o.dispose()
  })
  for (const g of geometry) g.dispose()
  for (const m of materials) m.dispose()
  for (const sk of skeletons) sk.dispose()
}
function disposeTree(root) {
  releaseBuffers(root); root.removeFromParent()
}
function removeSite() {
  if (!ground) return
  ground.dispose(); disposeTree(landscape.group); landscape.dispose()
}
function play(hit) { if (sounds && !paused && !measuring) sounds(hit) }
function setLight(value) {
  evening = value
  landscape.light(evening)
  sim.state.light = evening ? 0.83 : 1
  $('light').querySelector('span').textContent = evening ? 'Evening' : 'Day'
  $('light').setAttribute('aria-pressed', String(evening))
}
function setWeather(mode) {
  const snow = site === 'snow'
  weather = snow && mode === 'snow' ? 'snow' : mode === 'wind' && (snow || site === 'sand') ? 'wind' : 'off'
  ground.setWeather({ wind: weather === 'wind' ? 1 : 0, snowfall: weather === 'snow' ? 0.005 : 0 })
  $('refill').value = weather; $('refill').disabled = !snow && site !== 'sand'
  $('refill').options[2].disabled = !snow
}
function open(name, level = quality, mode = 'stand', history = true) {
  if (!surfaces.includes(name) || !tiers.includes(level)) throw new RangeError('Unknown lab preset')
  removeSite()
  site = name; quality = level
  ground = createReactiveGround({ material: site, height: siteHeight(site), quality, seed })
  scene.add(ground.group)
  landscape = makeLandscape(scene, ground, seed)
  sim = makeSimulation(ground, figure, vehicle, contacts, effects, play)
  sim.reset(mode, history); setLight(evening); setWeather(weather)
  ground.uniforms.debugView.value = Number($('inspect').value)
  $('quality').value = level
  for (const button of document.querySelectorAll('[data-material]'))
    button.setAttribute('aria-pressed', String(name === button.dataset.material))
  previousHint = ''
  if (priming) { rig.update(sim.state, ground, 0, true); ground.update(); landscape.update(sim.state, camera) }
  else draw(0, true)
}
function selectView(name) {
  rig.select(name); $('view').value = name
  draw(0, true)
}
const actions = { idle: 'Standing', walk: 'Walking', run: 'Running', jump: 'Jumping', air: 'Airborne',
  land: 'Landing', crouch: 'Crouched', sneak: 'Crouched', prone: 'Prone', crawl: 'Crawling', drive: 'Driving', slide: 'Sliding' }
function telemetry(s) {
  $('action').textContent = paused ? 'Paused' : actions[s.motion]
  $('depth').textContent = Math.round(s.sink * 100) + ' cm'
  $('grip').textContent = Math.round(s.grip * 100) + '%'
  $('speed').textContent = Math.abs(s.speed).toFixed(1) + ' m/s'
  const mode = s.posture
  const hint = paused ? 'paused' : mode + gamepad
  if (previousHint === hint) return
  previousHint = hint
  const prone = mode === 'prone', slide = mode === 'slide', bent = mode === 'crouch'
  const hints = paused ? [[gamepad ? 'Start' : 'P', 'Resume']]
    : slide ? [[gamepad ? 'L' : 'A D', 'Steer'], [gamepad ? '↓' : 'F', 'Stand'], [gamepad ? 'Y' : 'V', 'Drive']]
    : prone ? [[gamepad ? 'L' : 'WASD', 'Crawl'], [gamepad ? 'B' : 'X', 'Stand'], [gamepad ? 'Y' : 'V', 'Drive']]
    : gamepad ? [['L', 'Move'], ['R', 'Look'], ['A', s.drive ? 'Brake' : 'Jump'], ['Y', s.drive ? 'Exit' : 'Drive'], ['LB', 'Surface']]
    : s.drive ? [['W S', 'Drive'], ['A D', 'Steer'], ['Space', 'Brake'], ['W + Space', 'Spin'], ['V', 'Exit']]
    : [['WASD', 'Move'], [bent ? 'C' : 'Shift', bent ? 'Stand' : 'Run'], ['Space', 'Jump'],
      ...(bent ? [] : [['C', 'Crouch']]), ['X', 'Lie down'], ['V', 'Drive']]
  if (!paused && !slide && !s.drive && (site === 'sand' || site === 'wetSand')) hints.push([gamepad ? '↓' : 'F', 'Slide'])
  $('keys').replaceChildren()
  for (const [k, label] of hints) {
    const span = document.createElement('span'), key = document.createElement('kbd')
    key.textContent = k; span.append(key, label); $('keys').append(span)
  }
}
function draw(seconds = 0, cut = false) {
  if (lost || disposed) return
  rig.update(sim.state, ground, seconds, cut)
  ground.update(); landscape.update(sim.state, camera)
  renderer.render(scene, camera); frames++
  if (cut || frames % 5 === 0 || still || paused) telemetry(sim.state)
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = camera.aspect < 0.8 ? 58 : 45
  camera.updateProjectionMatrix()
  if (sim) draw(0, true)
}
function help(open) {
  $('settings').hidden = !open; $('options').setAttribute('aria-expanded', String(open))
}
async function toggleSound() {
  if (!contacts) return
  if (sounds) { sounds.dispose(); sounds = null }
  else {
    audio ??= new AudioContext()
    await audio.resume()
    sounds = contacts.footSound(audio)
  }
  $('sound').setAttribute('aria-pressed', String(!!sounds))
}
function command(key) {
  const s = sim.state
  if (key === 'KeyH') help($('settings').hidden)
  if (key === 'Escape') help(false)
  if (key === 'KeyM') toggleSound()
  if (key === 'KeyL') setLight(!evening)
  if (key === 'KeyR') { sim.reset(s.drive ? 'drive' : 'stand', false); rig.select('follow'); $('view').value = 'follow' }
  if (key === 'KeyP') { paused = !paused; debt = 0 }
  if (key === 'KeyV') sim.change(s.drive ? 'stand' : 'drive')
  if (key === 'KeyX' && !s.drive) sim.change(s.posture === 'prone' ? 'stand' : 'prone')
  if (key === 'KeyC' && !s.drive) sim.change(s.posture === 'crouch' ? 'stand' : 'crouch')
  if (key === 'KeyF' && !s.drive && (site === 'sand' || site === 'wetSand')) sim.change(s.posture === 'slide' ? 'stand' : 'slide')
  if (/^Digit[1-4]$/.test(key)) open(surfaces[+key[5] - 1], quality, s.drive ? 'drive' : 'stand')
  draw(0, true); wake()
}
const padActions = { 1: 'KeyX', 2: 'KeyC', 3: 'KeyV', 8: 'KeyR', 9: 'KeyP', 12: 'KeyL', 13: 'KeyF' }
function axis(v) { return Math.abs(v) > 0.155 ? Math.sign(v) * (Math.abs(v) - 0.155) / 0.845 : 0 }
function input(dt) {
  controls.move = Number(keyState.has('KeyW') || keyState.has('ArrowUp')) - Number(keyState.has('KeyS') || keyState.has('ArrowDown'))
  controls.turn = Number(keyState.has('KeyD') || keyState.has('ArrowRight')) - Number(keyState.has('KeyA') || keyState.has('ArrowLeft'))
  controls.run = keyState.has('ShiftLeft') || keyState.has('ShiftRight')
  controls.jump = jumpQueued || keyState.has('Space'); controls.spin = sim.state.drive && controls.jump
  jumpQueued = false
  if (gamepad) {
    const pads = navigator.getGamepads()
    let pad = null
    for (let i = 0; i < pads.length; i++) if (pads[i]?.connected) { pad = pads[i]; break }
    if (!pad) { gamepad = false; padButtons.fill(0); return }
    const b = pad.buttons
    controls.move ||= -axis(pad.axes[1] ?? 0) || ((b[7]?.value ?? 0) - (b[6]?.value ?? 0))
    controls.turn ||= axis(pad.axes[0] ?? 0); controls.run ||= !!b[5]?.pressed
    controls.jump ||= !!b[0]?.pressed; controls.spin = sim.state.drive && controls.jump
    const yaw = axis(pad.axes[2] ?? 0), pitch = axis(pad.axes[3] ?? 0)
    if (yaw || pitch) { rig.orbit(-yaw * dt * 2.4, pitch * dt * 1.65); activeUntil = performance.now() + 1600 }
    for (let i = 0; i < padButtons.length; i++) {
      const now = !!b[i]?.pressed
      if (now && !padButtons[i]) {
        if (i === 4) command('Digit' + ((surfaces.indexOf(site) + 1) % 4 + 1))
        else if (padActions[i]) command(padActions[i])
      }
      padButtons[i] = +now
    }
  }
  if (sim.state.drive && controls.jump && controls.move <= 0) controls.move = 0
}

function wake() {
  activeUntil = performance.now() + 2600
  if (!request && !disposed && !lost && !still && !measuring && !document.hidden) {
    last = performance.now(); request = requestAnimationFrame(frame)
  }
}
function frame(now) {
  request = 0
  if (measuring || disposed || lost || document.hidden) return
  const seconds = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now; debt += seconds
  const count = Math.floor(debt * 60 + 1e-8)
  if (count > 0) {
    debt -= count / 60; input(count / 60)
    if (controls.move || controls.turn || controls.jump || Math.abs(sim.state.speed) > 0.001) activeUntil = now + 2600
    const active = now < activeUntil
    if (!paused && (active || (weather !== 'off' && ground.stats.active))) {
      for (let i = 0; i < count; i++) sim.tick(controls)
      if (active || now - lastRefill >= 125) {
        draw(count / 60); lastRefill = now
      }
    }
  }
  const refilling = weather !== 'off' && ground.stats.active > 0
  if (!request && ((!paused && (now < activeUntil || refilling)) || gamepad)) request = requestAnimationFrame(frame)
}

function summary() {
  const s = sim.state
  return { material: site, quality, evening, rigged: figure.rigged, contacts: !!contacts, readyMs, frames, restored, paused,
    x: s.x, z: s.z, time: s.time, speed: s.speed, pose: s.motion, depth: s.sink, maxSink: s.maxSink,
    steps: s.steps, errorMm: figure.metrics.error * 1000, worstMm: Math.max(s.maxError, figure.metrics.error) * 1000,
    driftMm: s.maxDrift * 1000, plantedSamples: s.driftSamples,
    particles: effects?.stats.alive, active: ground.stats.active, bytes: ground.stats.bytes, memory: renderer.info.memory }
}
function advance(seconds, control = {}) {
  const ticks = Math.round(seconds * 60)
  if (!(ticks >= 0 && ticks <= 3600)) throw new RangeError('Advance up to one minute at a time')
  for (let i = 0; i < ticks; i++) {
    sim.tick(control)
    if (i < ticks - 1) rig.update(sim.state, ground, 1 / 60, false)
  }
  draw(1 / 60); telemetry(sim.state)
  return summary()
}
async function measure(n = 24, upload = true, motion) {
  function nextPose() {
    sim.tick(motion)
    rig.update(sim.state, ground, 1 / 60, false)
    ground.update(); landscape.update(sim.state, camera)
  }
  measuring = true
  try { return await timeGround(renderer, scene, camera, ground, n, upload, motion && nextPose) }
  finally { measuring = false; wake() }
}
function heights(width, samples) {
  const result = compareHeights(renderer, scene, ground, width, samples)
  draw()
  return result
}
function dispose() {
  if (disposed) return
  disposed = true; events.abort(); cancelAnimationFrame(request)
  sounds?.dispose(); audio?.close(); effects?.dispose(); removeSite()
  figure.release(); disposeTree(figure.root); disposeTree(vehicle.root); renderer.dispose()
}

listen(window, 'keydown', e => {
  if (e.target instanceof HTMLSelectElement || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
  keyState.add(e.code)
  if (e.code === 'Space' && !e.repeat && !paused) jumpQueued = true
  if (!e.repeat && /^(Digit[1-4]|Key[HMLRPVXCF]|Escape)$/.test(e.code)) command(e.code)
  wake()
})
listen(window, 'keyup', e => { keyState.delete(e.code); wake() })
listen(window, 'blur', () => { keyState.clear(); jumpQueued = false })
listen(window, 'resize', resize)
listen(window, 'gamepadconnected', () => { gamepad = true; wake() })
listen(window, 'gamepaddisconnected', () => { padButtons.fill(0); wake() })
listen(document, 'visibilitychange', () => { keyState.clear(); wake() })
listen(window, 'pagehide', e => { if (!e.persisted) dispose() })
listen(canvas, 'webglcontextlost', e => {
  e.preventDefault(); lost = true
  cancelAnimationFrame(request); request = 0
  $('loading').textContent = 'Restoring the field…'; $('loading').hidden = false
  releaseBuffers(figure.root); releaseBuffers(vehicle.root)
  releaseBuffers(landscape.group); landscape.release()
  if (effects) releaseBuffers(effects.cloud)
})
listen(canvas, 'webglcontextrestored', () => {
  lost = false; restored++; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
  draw(); $('loading').hidden = true; wake()
})
listen(canvas, 'pointerdown', e => { canvas.setPointerCapture(e.pointerId); canvas.focus() })
listen(canvas, 'pointermove', e => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  rig.orbit(-e.movementX * 0.006, e.movementY * 0.005)
  if (still || paused) draw(0, true)
  wake()
})
listen(canvas, 'dblclick', () => { selectView('follow'); wake() })
listen(canvas, 'wheel', e => { e.preventDefault(); rig.dolly(e.deltaY * 0.0011); if (still || paused) draw(0, true); wake() }, { passive: false })
for (const el of document.querySelectorAll('[data-material]')) listen(el, 'click', () => {
  if (el.dataset.material !== site) open(el.dataset.material, quality, sim.state.drive ? 'drive' : 'stand')
  canvas.focus(); wake()
})
for (const [id, key] of [['light', 'KeyL'], ['sound', 'KeyM'], ['reset', 'KeyR'], ['options', 'KeyH'], ['close', 'Escape']])
  listen($(id), 'click', () => { command(key); canvas.focus() })
listen($('refill'), 'change', e => { setWeather(e.target.value); canvas.focus(); wake() })
listen($('quality'), 'change', e => { open(site, e.target.value, sim.state.posture); canvas.focus(); wake() })
listen($('view'), 'change', e => { selectView(e.target.value); canvas.focus(); wake() })
listen($('inspect'), 'change', e => { ground.uniforms.debugView.value = +e.target.value; draw(); canvas.focus() })

resize()
open(site, quality, query.get('mode') ?? 'stand', !query.has('fresh'))
const drive = vehicle.root.visible
vehicle.root.visible = true
if (effects) effects.cloud.visible = true
await renderer.compileAsync(scene, camera)
priming = false
vehicle.root.visible = drive
if (effects) effects.cloud.visible = false
selectView(query.get('view') ?? 'follow')
$('loading').hidden = true
try { gamepad = !!navigator.getGamepads?.().some(pad => pad?.connected) }
catch { /* Embedding pages may disable the Gamepad API. Keyboard and mouse still work. */ }
readyMs = Math.round(performance.now())
window.lab = {
  renderer, scene, camera, vehicle, figure, effects, open, advance, command, summary, draw, measure, heights, dispose,
  view: selectView, light(value) { setLight(value); draw(0, true) },
  debug(value) { ground.uniforms.debugView.value = value; draw() },
  get ground() { return ground }, get state() { return sim.state }
}
wake()
