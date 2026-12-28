// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as THREE from 'three'
import { getSurface } from '../src/index.js'
import { INPUT_GLSL } from '../src/shading.js'
import { noiseTexture } from '../src/textures.js'

/** Largest difference in metres between depth() in JavaScript and in the shader over 128 × 128 points, plus the share of points off by more than 0.1 mm. */
export function parity(renderer, name) {
  const s = getSurface(name), N = 128, step = 0.0137, target = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType }), scene = new THREE.Scene(), key = s.shader ?? s.name
  if (!s.glsl.includes(`float ${key}Depth(`)) return null
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { gNoise: { value: noiseTexture() } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy*2., 0., 1.); }', fragmentShader: `precision highp float; out vec4 o;\n#define texture2D texture\n#define LEVEL 0\n#define RELIEF 0\n${INPUT_GLSL.replace(/varying (vec\d g\w+);/g, '$1;')}${(s.chunks ?? []).join('')}${s.pars ?? ''}${s.glsl}\nvoid main(){ o = vec4(${key}Depth((floor(gl_FragCoord.xy) - 64.)*${step})); }` })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material); quad.frustumCulled = false; scene.add(quad)
  const out = new Float32Array(N * N * 4); renderer.setRenderTarget(target); renderer.render(scene, new THREE.Camera()); renderer.readRenderTargetPixels(target, 0, 0, N, N, out); renderer.setRenderTarget(null)
  let worst = 0, off = 0, low = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const g = out[(j * N + i) * 4], d = Math.abs(g - s.depth((i - 64) * step, (j - 64) * step)); worst = Math.max(worst, d); if (d > 1e-4) off++; low = Math.min(low, g) }
  target.dispose(); material.dispose(); quad.geometry.dispose(); return { worst, off: off / (N * N), low }
}

/** GPU time in ms at 2560 × 1440: frame with ground minus the same frame without it, median and 90th percentile. */
export async function tempo(renderer, draw, group, frames = 40) {
  const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return null
  async function run(visible) {
    group.visible = visible; const list = []
    for (let i = 0; i < frames + 5; i++) {
      const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); draw(); gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush()
      let tries = 0; while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && tries++ < 400) await new Promise(r => setTimeout(r, 1))
      if (i >= 5 && !gl.getParameter(ext.GPU_DISJOINT_EXT) && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) list.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q)
    }
    list.sort((a, b) => a - b); return [list[list.length >> 1], list[Math.floor(list.length * 0.9)]]
  }
  const empty = await run(false), full = await run(true); group.visible = true
  return { median: full[0] - empty[0], p90: full[1] - empty[0], empty: empty[0] }
}
