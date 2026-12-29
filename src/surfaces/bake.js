// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Changed pigments to store the published squared values as sRGB while keeping raw data channels.
import { DataTexture, LinearMipmapLinearFilter, LinearFilter, SRGBColorSpace } from 'three'
import { hash4 } from '../hash.js'
import { smooth } from './base.js'

// Nearest and runner-up sites. Their distance difference narrows toward a joint.
export function cell(x, z, pitch, jitter = 0.86) {
  x /= pitch
  z /= pitch
  let first = Infinity,
    second = Infinity,
    id,
    runner,
    u0,
    v0
  const i = Math.floor(x),
    j = Math.floor(z)
  for (let u = i - 1; u <= i + 1; u++)
    for (let v = j - 1; v <= j + 1; v++) {
      const h = hash4(u, v, 239)
      const d = (x - u - 0.5 - jitter * (h[0] - 0.5)) ** 2 + (z - v - 0.5 - jitter * (h[1] - 0.5)) ** 2
      if (d < first) {
        second = first
        runner = id
        first = d
        id = h
        u0 = x - u - 0.5 - jitter * (h[0] - 0.5)
        v0 = z - v - 0.5 - jitter * (h[1] - 0.5)
      } else if (d < second) {
        second = d
        runner = h
      }
    }
  const r = Math.sqrt(first)
  return { edge: (Math.sqrt(second) - r) * pitch * 0.5, r, h: id, runner, u: u0, v: v0, margin: second - first }
}

// Pigment is packed sRGB, gain scales linear reflectance, and depth is in metres.
export const pigment = (rgb, gain = 1, depth = 0) => ({ rgb, gain, depth })
export const pick = (palette, u) => palette[Math.floor(u * palette.length)]
export function joint(rgb, gain, edge, width, depth, grout = 0x594e40) {
  const face = smooth(width * 0.28, width, edge)
  return pigment(face < 0.18 ? grout : rgb, gain * (0.55 + 0.45 * face), depth * (face - 1))
}

// The published shader squared its sampled bytes. Encode those same linear
// values as sRGB so that interpolation and mipmap generation preserve light.
const pigmentLut = Uint8ClampedArray.from({ length: 256 }, (_, value) => {
  const linear = (value / 255) ** 2
  return 255 * (linear <= .0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - .055)
})

const sampleGLSL = `
vec4 bakedPixel;
vec2 bakedSlope;
void readBake(sampler2D atlas,vec2 p,float relief){
  vec2 uv=(p-gBox.xy)/gBox.zw, texel=1./vec2(textureSize(atlas,0));
  vec2 dx=gDx/gBox.zw, dy=gDy/gBox.zw;
  bakedPixel=textureGrad(atlas,uv,dx,dy);
  bakedSlope=vec2(0.);
  if(gDist<14.){
    vec2 neighbour=vec2(textureGrad(atlas,uv+vec2(texel.x,0.),dx,dy).a, textureGrad(atlas,uv+vec2(0.,texel.y),dx,dy).a);
    bakedSlope=clamp((neighbour-bakedPixel.a)*relief/(texel*gBox.zw),-1.,1.)*(1.-smoothstep(6.,14.,gDist));
  }
}`
export function baked(
  name,
  title,
  relief,
  paint,
  { material = 'stone', kind = material, hard = true, swell, rough = 0.89, pitch = 0.005, clods, finish = '', dataMap = false } = {},
) {
  const bakedColour = dataMap ? 'bakedPixel.rgb*bakedPixel.rgb' : 'bakedPixel.rgb'
  return {
    name,
    title,
    step: { kind, material, hard },
    family: hard ? 'paved' : 'loose',
    relief,
    swell,
    paint,
    dataMap,
    pitch,
    clods,
    depth: (x, z) => paint(x, z).depth,
    chunks: [sampleGLSL],
    glsl: `void ${name}Surface(vec2 p,inout Surface s){
      vec3 stain=gTex(mat2(.8,.6,-.6,.8)*p*.087,.087), grit=gTex(p*1.73+stain.rg*.19,1.73);
      s.depth=-bakedPixel.a*${relief.toFixed(5)};
      s.ao=1.-.71*bakedPixel.a;
      s.lit=1.-.31*bakedPixel.a;
      s.colour=${bakedColour}*(.39+.62*grit.r+.60*stain.b);
      s.slope=bakedSlope+(grit.gb-.5)*${(rough * 0.32).toFixed(3)};
      s.rough=${rough.toFixed(3)};
      ${finish}
    }`,
  }
}

export function bakeLayer(l, size, centre) {
  const { paint, pitch, relief, dataMap } = l.surface
  const [w, h] = size.map((v) => Math.min(l.surface.bakeLimit ?? 1120, Math.ceil(v / (pitch * l.scale))))
  const footprint = Math.max(size[0] / w, size[1] / h) / l.scale
  const data = new Uint8ClampedArray(w * h * 4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = centre[0] + ((i + 0.5) / w - 0.5) * size[0],
        z = centre[1] + ((j + 0.5) / h - 0.5) * size[1]
      const { rgb, gain, depth, coverage } = paint(
        (x * l.cos + z * l.sin) / l.scale,
        (z * l.cos - x * l.sin) / l.scale,
        footprint,
      )
      const k = 4 * (i + j * w)
      const g = dataMap ? 1 : Math.sqrt(gain)
      data[k] = (rgb >> 16) * g
      data[k + 1] = ((rgb >> 8) & 255) * g
      data[k + 2] = (rgb & 255) * g
      data[k + 3] = 255 * (coverage ?? -depth / relief)
      if (!dataMap) {
        data[k] = pigmentLut[data[k]]
        data[k + 1] = pigmentLut[data[k + 1]]
        data[k + 2] = pigmentLut[data[k + 2]]
      }
    }
  const map = new DataTexture(new Uint8Array(data.buffer), w, h)
  if (!dataMap) map.colorSpace = SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
