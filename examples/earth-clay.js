// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { flakes } from '../src/surfaces/earth.js'
import { fissure, shrinkage } from '../src/surfaces/earth-clay.js'
import { smooth, swellNoise as noise } from '../src/surfaces/base.js'

// Only the low-energy floor retains suspended clay after inundation.
// Sample the terrain before adding centimetre-scale shrinkage.
export function retention(at, x, z) {
  const level = at(x, z)
  if (level >= .24) return 0
  const dx = at(x + .24, z) - at(x - .24, z)
  const dz = at(x, z + .24) - at(x, z - .24)
  return (1 - smooth(.13, .24, level)) * (1 - smooth(.044, .108, Math.hypot(dx, dz)))
}

export function floodClay(base, at) {
  return {
    ...base,
    paint: undefined,
    chunks: [],
    depth: (x, z) => -.018 * fissure(x, z) * retention(at, x, z),
    swell: (x, z) => .016 * (noise(3 * x, 3 * z, 1276) - .5),
    dress: (...args) => flakes(...args, (x, z) => retention(at, x, z), true),
    glsl: `
      void crackedClaySurface(vec2 p,inout Surface s){
        vec3 stain=gTex(mat2(.8,.6,-.6,.8)*p*.087,.087);
        vec3 grit=gTex(p*1.73+stain.rg*.19,1.73);
        float floorMask=1.-smoothstep(.13,.24,gWp.y+.032*(grit.b-.5));
        float lip=0., stripped=0.;
        s.colour=vec3(.31,.203,.157)*(.68+.56*grit.b);
        s.rough=.94;
        if(gState.x<0. || floorMask>.01){
          ${shrinkage}
          stripped=loss;
        }
        if(gState.x>=0.){
          float bedHeight=gWp.y+.037*p.x+.021*grit.b+.08*stain.r;
          vec3 face=abs(normalize(cross(dFdx(gWp),dFdy(gWp))));
          vec3 bankGrain=mix(gTex(gWp.xy*1.46,1.46),gTex(gWp.zy*1.46,1.46),smoothstep(.2,.8,face.x));
          bankGrain=mix(bankGrain,grit,smoothstep(.72,.99,face.y));
          float seam=smoothstep(.22,.91,sin(47.*bedHeight+2.*bankGrain.b));
          float scree=hash4(ivec2(floor(p*34.)),1424u).x;
          vec3 bank=vec3(.317,.194,.113)*(.67+.39*bankGrain.r+.13*seam+.39*(scree-.5)*(1.-smoothstep(.018,.056,gFp)));
          s.colour=mix(bank,s.colour,floorMask);
          s.slope=mix((bankGrain.rg-.5)*.81,s.slope,floorMask);
          s.lit=mix(1.,s.lit,floorMask);
          s.ao=mix(1.,s.ao,floorMask);
          s.depth*=floorMask;
          // Coarse wash residue stays exposed between islands of clay.
          float residue=max(stripped,1.-floorMask)*(1.-smoothstep(.004,.033,gFp));
          if(residue>.01){
            vec2 bed=p*107.+.43*grit.gr;
            residue*=.26+.74*smoothstep(.29,.77,bankGrain.r+.24*(grit.b-.5));
            float top=-1., tint=0.;
            vec2 tilt=vec2(0.);
            for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
              vec2 o=vec2(i,j);
              vec4 h=hash4(ivec2(floor(bed)+o),1632u);
              vec2 d=(fract(bed)-o-h.rg)/(.17+.49*h.b*h.b);
              vec2 axis=vec2(cos(23.*h.r),sin(23.*h.r));
              float peak=1.-.72*dot(d,d)-.78*abs(dot(axis,d));
              if(peak>top){top=peak;tilt=d;tint=h.a;}
            }
            float grain=smoothstep(-.05,.29,top);
            s.ao*=1.-.62*residue*(1.-grain)*smoothstep(-.97,0.,top);
            s.slope+=residue*grain*tilt;
            s.colour=mix(s.colour,vec3(.29,.169,.103)*(.32+1.6*tint),grain*residue);
          }
        }
      }`
  }
}
