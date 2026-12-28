// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { swellNoise as noise, smooth } from '../src/surfaces/base.js'

export const rowOffset = z => .19*Math.sin(z*.29)+.5*noise(0,z*.13,83)

export function cultivated(x,z) {
  const offset=x-rowOffset(z)
  const row=Math.round(offset/2.7)
  if(!row || Math.abs(row)>9) return 0
  const d=Math.abs(offset-row*2.7)
  return 1-smooth(.16,.62,d+.38*(noise(x*3,z*4,72)-.5))
}

export function furrow(x,z) {
  const bare=cultivated(x,z)
  return bare*(.027+.115*noise(x*4,z*3,87)-.065*Math.cos(13*(x-rowOffset(z))))
}

// Short straw lies along the direction of mowing. Offset each blade in
// its cell and soften the tips below the footprint of a fragment.
export function cutGrass(lawn,sharedLawn=false) {
  return {...lawn,name:'cutGrass',glsl:(sharedLawn?"":lawn.glsl)+`
    void cutGrassSurface(vec2 p,inout Surface s){
      lawnSurface(p,s);
      vec3 patchiness=gTex(p*.135,.135);
      vec3 stubble=gTex(p*vec2(2.4,.78)+.13*patchiness.gb,1.7);
      float dry=smoothstep(.22,.71,patchiness.g+.37*(stubble.r-.5)+.28*gWear);
      vec3 straw=vec3(.39,.265,.116)*(.52+.92*stubble.g);
      s.colour=mix(s.colour,straw,.19+.72*dry);
      vec2 q=vec2(42.,8.)*(p+patchiness.rb*.032);
      vec4 seed=hash4(ivec2(floor(q)),862u);
      vec2 uv=fract(q)-.5;
      float stalk=abs(uv.x+.39*(seed.r-.5)+uv.y*(seed.g-.5));
      float taper=1.-smoothstep(.19,.46,abs(uv.y));
      float blade=(1.-smoothstep(.022,.067+gFp*17.,stalk))*taper*(1.-smoothstep(.004,.016,gFp));
      s.colour=mix(s.colour,vec3(.55,.38,.16)*(.31+seed.b),blade);
      s.slope+=(stubble.rb-.5)*.49;
    }
  `}
}
