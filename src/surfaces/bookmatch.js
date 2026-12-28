// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { smooth } from './base.js'

// A pair shares a quarry cut. Some neighbours are turned a quarter
// turn or replaced from another block, interrupting the chevrons.
export function bookmatch(base) {
  return {
    ...base,
    depth(x,z) {
      if (Math.abs(x) > 0.6 || Math.abs(z) > 1.2) return base.depth(x,z)
      const edge = t => Math.abs(t - 0.3 * Math.round(t/0.3))
      return -0.0005 * (1 - smooth(0,0.0016,Math.min(edge(x),edge(z))))
    },
    glsl: base.glsl.replace(/}\s*$/, `
      if(abs(p.x)<0.6 && abs(p.y)<1.2){
        vec2 square=p/0.3;
        vec2 pair=floor(square*vec2(0.5,1.));
        vec4 cut=hash4(ivec2(pair),298u);
        vec2 uv=vec2(abs(mod(square.x,2.)-1.),fract(square.y));
        vec4 slab=hash4(ivec2(floor(square)),921u);
        if(slab.a<.32) cut=slab;
        if(slab.b>.73) uv=vec2(uv.y,1.-uv.x);
        float angle=.39+.66*cut.r;
        vec2 axis=vec2(cos(angle),sin(angle)*sign(cut.g-.5));
        vec2 q=mat2(axis,vec2(-axis.y,axis.x))*uv+cut.zw;
        // Split the strata along local faults before sampling fine veins.
        vec3 fault=gTex(q*.23,.77);
        float offset=smoothstep(.48,.52,fault.g+.08*(grit.b-.5));
        q.y+=.045*offset+.016*slab.a;
        vec3 fold=gTex(q*vec2(.036,.122),.36);
        q.y+=.21*(fold.r-.5)+.047*(grit.b-.5);
        vec3 rock=gTex(q*vec2(.085,.56),1.75);
        vec3 strand=gTex(q*vec2(.42,2.1),6.);
        vec4 crystal=textureGrad(gMineral,q*vec2(.31,.81),gDx*2.7,gDy*2.7);
        vec3 lens=gTex(q*vec2(1.34,6.7),19.);
        vec3 wisps=gTex(q*vec2(.65,13.2),41.);
        float bed=.41*rock.r+.28*strand.g+.19*fold.g+.12*slab.g+
          .24*(lens.r-.5)+.21*(wisps.g-.5)+.19*(crystal.r-.5);
        float quartz=smoothstep(.57,.74,bed+.15*(strand.b-.5));
        vec3 stone=mix(vec3(.032,.026,.034),vec3(.39,.363,.338),smoothstep(.34,.66,bed));
        float calcite=abs(strand.r+.18*lens.b+.13*wisps.g-.64);
        stone*=.62+.53*crystal.r;
        stone+=vec3(.18,.167,.152)*gSeam(calcite,.018)*smoothstep(.31,.67,fold.r);
        stone+=.14*gSeam(abs(rock.r-.49+.11*(lens.g-.5)),.017)+quartz*.14+.06*(strand.b-.5);
        vec2 joint=.3*abs(fract(square+.5)-.5);
        float gap=min(joint.x,joint.y);
        float seam=1.-smoothstep(0.,.0016+gFp,gap);
        s.colour=max(vec3(.014),stone)*(.8+.39*cut.b)*(1.-.52*seam*.002/(.002+gFp));
        s.depth=-.0005*seam;
        s.rough=.19+.12*rock.r;
        s.slope=(strand.gb-.5)*.021+(wisps.gb-.5)*.032;
        s.slope+=sign(fract(square)-.5)*.24*(1.-smoothstep(.0006,.0023,joint))*
          (1.-smoothstep(.001,.006,gFp));
      }
    }`)
  }
}
