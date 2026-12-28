// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// The clock includes frame pacing. GPU queries cover only renderer.render.
// Poll the oldest query without stalling or reusing an outstanding query.
export function measure(gl, frames, draw, done, schedule = requestAnimationFrame) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const queries = []
  if (ext) {
    for (let i = 0; i < Math.min(16, frames); i++) {
      const q = gl.createQuery()
      if (!q) break
      queries.push(q)
    }
  }
  let issued = 0,
    read = 0,
    elapsed = 0,
    invalid = false
  let start,
    frame = 0,
    ms,
    waits = 0
  function tick(now) {
    if (frame === 0) start = now
    if (frame === frames && ms === undefined) ms = (now - start) / frames
    if (queries.length && gl.getParameter(ext.GPU_DISJOINT_EXT)) invalid = true
    while (!invalid && read < issued) {
      const q = queries[read % queries.length]
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break
      elapsed += gl.getQueryParameter(q, gl.QUERY_RESULT)
      read++
    }
    if (frame < frames) {
      const sample = !invalid && issued - read < queries.length
      draw(frame, sample ? ext.TIME_ELAPSED_EXT : 0, sample ? queries[issued++ % queries.length] : null)
      frame++
      schedule(tick)
    } else if (!invalid && read < issued && waits++ < 120) {
      schedule(tick)
    } else {
      for (const q of queries) gl.deleteQuery(q)
      done(ms, !invalid && read && read === issued ? elapsed / read / 1e6 : null, read)
    }
  }
  schedule(tick)
}

export function benchmark(params, presets, renderer, scene, camera, textures, aimLight, createSurfaces) {
  const key = params.get('bench')
  const frames = Number(params.get('frames') ?? 300)
  const output = document.querySelector('output')
  document.querySelector('#catalog').hidden = true
  document.querySelector('#viewer').hidden = false
  document.querySelector('nav').hidden = true
  document.querySelector('footer span').hidden = true
  document.querySelector('#walk').hidden = true
  const back = document.querySelector('#grid')
  back.onclick = () => location.assign(location.pathname)
  if (!Object.hasOwn(presets, key) || !Number.isSafeInteger(frames) || frames < 1) {
    output.textContent =
      'Use a positive integer frame count and one of these presets — ' + Object.keys(presets).join(', ')
    return
  }
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  const label = key + ' · 1280 × 720 · ' + frames + ' frames · ' + gpu
  output.textContent = label + ' · Measuring…'
  renderer.setSize(1280, 720, false)
  renderer.domElement.style.aspectRatio = '16/9'
  renderer.domElement.style.height = 'auto'
  camera.aspect = 16 / 9
  camera.updateProjectionMatrix()
  const ground = createSurfaces({ textures, size: [12, 12], quality: 'high', ...presets[key] })
  scene.add(ground.group)
  let peak = 0
  function draw(i, target, query) {
    const t = i / frames,
      z = 4 - 6 * t,
      x = 0.32 * Math.sin(6.283185 * t)
    camera.position.set(x, 1.7, z)
    camera.rotation.set(-0.86, 0.09 * Math.cos(6.283185 * t), 0, 'YXZ')
    aimLight(x, z)
    ground.update(camera, t * 6)
    if (query) gl.beginQuery(target, query)
    renderer.render(scene, camera)
    if (query) gl.endQuery(target)
    peak = Math.max(peak, renderer.info.render.triangles)
  }
  // With a 12 m plot the high quality range populates every grass tile here.
  draw(0, 0, null)
  peak = 0
  measure(gl, frames, draw, (ms, gpuMs, n) => {
    const timing = gpuMs === null ? 'GPU timing unavailable' : gpuMs.toFixed(2) + ' GPU ms (' + n + ' samples)'
    output.textContent = label + ' · ' + ms.toFixed(2) + ' ms/frame · ' + timing + ' · ' + peak + ' peak triangles'
    scene.remove(ground.group)
    ground.dispose()
  })
}
