// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Added local sun directions and explicit bilinear sampling of float fields.
import { Quaternion } from 'three'
import { CELL, HASH_GLSL } from './hash.js'
import { BASE_GLSL } from './surfaces/base.js'
import { bed } from './surfaces/bed.js'
import { gravel } from './surfaces/gravel.js'
import { lawn } from './surfaces/lawn.js'

// Shading and height queries share the patch's XZ coordinates. Callers give
// the sun in world space, including when a parent rotates the whole patch.
export function localSun(group, uniform) {
  const world = uniform.value.clone(), rotation = new Quaternion()
  return direction => {
    if (direction) world.copy(direction).normalize()
    uniform.value.copy(world).applyQuaternion(group.getWorldQuaternion(rotation).invert())
  }
}

// Simple radiance shaders use one sun and a sky irradiance term.
export const SCENE_LIGHT = `
  vec3 sceneSun=vec3(0.), sceneSky=ambientLightColor;
  #if NUM_DIR_LIGHTS > 0
    sceneSun=directionalLights[0].color;
  #endif
  #if NUM_HEMI_LIGHTS > 0
    sceneSky+=hemisphereLights[0].skyColor;
  #endif
  sceneSky*=.318309886;
  sceneSun*=.318309886;`

// Float32 heights and track distances need explicit filtering on some devices.
export const LINEAR_FIELD = `
vec4 linearField(sampler2D field, vec2 uv){
  ivec2 dims=textureSize(field,0);
  vec2 q=clamp(uv*vec2(dims)-.5,vec2(0.),vec2(dims)-1.);
  ivec2 a=ivec2(q), b=min(a+ivec2(1),dims-ivec2(1));
  vec2 f=fract(q);
  return mix(mix(texelFetch(field,a,0),texelFetch(field,ivec2(b.x,a.y),0),f.x),
             mix(texelFetch(field,ivec2(a.x,b.y),0),texelFetch(field,b,0),f.x),f.y);
}`

/** Inputs shared by every ground material. gMap channels: looseness, damp, contact, wear. In createGround the last one holds the distance to the lawn. */
export const INPUT_GLSL = /* glsl */`
#define CELL ${CELL}
varying vec3 gWp; varying vec4 gState; uniform sampler2D gGravel, gGravelN, gLawn, gNoise, gMap; uniform vec4 gBox; uniform vec3 gSun, gTint; uniform float gWet, gStones, gSpill;
${HASH_GLSL}
${LINEAR_FIELD}
float gAo = 1., gLit = 1.;
vec3 gInfo(vec2 p){ return texture2D(gMap, (p - gBox.xy)/gBox.zw).rgb; }
${BASE_GLSL}`
const PARS = steps => `
uniform mat4 modelViewMatrix;
#define RELIEF ${steps}
${INPUT_GLSL}${gravel.pars}${lawn.pars}${bed.pars}`
const COLOUR = /* glsl */`{ mat3 basis = mat3(modelViewMatrix); vec2 p = gWp.xz; vec3 V = normalize(vViewPosition)*basis, col, wn = normalize(normal*basis); gDx = dFdx(p); gDy = dFdy(p); float dist = length(vViewPosition), rough = 1., fx = length(gDx), fy = length(gDy), fp = min(max(fx, fy), 4.*min(fx, fy)); vec3 info = gInfo(p); vec2 n = vec2(0.);
  if (gState.x < .5) { col = gravel(p, info, fp, dist, V, n, rough);
    // Earth crumbles from the lawn edge and runs out unevenly into the gravel
    if (gSpill > 0.) { float d = texture2D(gMap, (p - gBox.xy)/gBox.zw).a; if (d < gSpill*1.8) { vec3 q = gTex(p*1.3, 1.3), r = gTex(mat2(.8,.6,-.6,.8)*p*6.1, 6.1); float e = 1. - smoothstep(.1, 1., d/gSpill + (q.r - .5)*1.1 + (r.g - .5)*.7); col = mix(col, vec3(.150,.112,.070)*(.55 + .9*r.b)*(1. - .3*info.g), .85*e); n *= 1. - .4*e; } } }
  else if (gState.x < 1.5) col = lawnBase(p, info, fp);
  else { bool edge = gState.x < 2.5; col = soil(p, gWp.y, edge, n); if (edge) { wn = normalize(wn + vec3(0., .8, 0.));
    // The sod hangs over the cut in tufts
    if (gSpill > 0.) { vec3 q = texture2D(gNoise, vec2(p.x + p.y, p.x - p.y)*2.3).rgb; float sod = smoothstep(-.05, .12, gState.z - .25 - .55*q.r); col = mix(col*.62, lawnTone(p)*(.40 + .55*gState.z), sod); } } }
#ifdef COVER
  if (gState.x < 1.5 || gState.x > 2.5) plantCover(p, dist, col, n);
#endif
  diffuseColor.rgb = col; roughnessFactor = rough; vec3 bump=vec3(n.x, 0., n.y); normal = normalize(basis*(wn+bump-wn*dot(wn,bump))); }`

export function patchGround(material, uniforms, steps, cover = false) {
  material.customProgramCacheKey = () => `grounds-${steps}-${cover}`
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 groundState; varying vec4 gState; varying vec3 gWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngState = groundState; gWp = transformed;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${cover ? '#define COVER' : ''}${PARS(steps)}`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + COLOUR)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectSpecular *= gAo; reflectedLight.directDiffuse *= gLit; reflectedLight.directSpecular *= gLit*.35;')
  }
  return material
}
