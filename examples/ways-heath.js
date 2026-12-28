// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { smooth, swellNoise as noise } from '../src/surfaces/base.js'

// Peat carries soft lobes above a darker, torn underlayer. The coarse
// lobes move the support mesh, fine stems only affect light at the surface.
export const peatCover = {
  name:'peatCover', title:'Heath moss', family:'living',
  step:{kind:'grass',material:'grass',hard:false},
  depth:()=>0,
  swell(x,z){
    const shift=noise(x*1.6,z*1.6,42)
    const ridge=noise(x*.45,z*.45,39)
    const shelf=smooth(.42,.77,noise(x*1.35,z*1.35,97))*(1-smooth(.48,.69,ridge))
    const hummock=smooth(.26,.73,noise(x*2.9+ridge,z*2.3-shift,529))
    return shelf*(.08+.21*hummock)+.084*(noise(x*3+shift,z*3-shift,618)-.5)
  },
  glsl:`
    float mossLobe(vec2 p){
      vec3 warp=gTex(p*.19,.19);
      float bank=gTex(p*.39+warp.rg*.09,.39).b;
      float bud=gTex(p*1.32+warp.gb*.15,1.32).g;
      return smoothstep(.19,.74,.62*bank+.38*bud);
    }
    void peatCoverSurface(vec2 p,inout Surface s){
      float lobe=mossLobe(p);
      vec3 pigment=gTex(p*.046,.046);
      vec3 fibre=gTex(p*5.2+pigment.rg,5.2);
      vec3 fleck=gTex(p*13.4+fibre.gb*.08,13.4);
      float damp=smoothstep(.22,.74,pigment.r+.23*(1.-lobe));
      vec3 cap=mix(vec3(.26,.205,.048),vec3(.118,.136,.027),damp);
      float cover=smoothstep(.21,.56,lobe+.35*(fibre.r-.5));
      s.colour=mix(vec3(.04,.026,.014),cap,cover);
      s.colour*=.42+.69*fibre.b+.46*fleck.g;
      s.ao=.48+.51*lobe;
      s.rough=.96;
      s.pores=.49;
      float e=max(.006,gFp);
      s.slope=.037*(lobe-vec2(mossLobe(p+vec2(e,0.)),mossLobe(p+vec2(0.,e))))/e;
      s.slope+=(fibre.rg-.5)*.51;
    }
  `
}

// Clip inclined faces out of a warped core. Duplicate triangle vertices
// share the same displacement so chipped faces meet at closed seams.
export function basalt(T,variant=0){
  const geo=new T.IcosahedronGeometry(1,3)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const fault=noise(4*x+z,4*y-z,81+variant)
    const seam=x+.45*z-.28*y+.16*variant
    const chip=Math.max(0,1-7*Math.abs(seam))*(.08+.21*fault)
    // Intersect a tilted block with two fracture planes.
    const block=1/Math.max(1.21*Math.abs(x+.21*z),1.52*Math.abs(y-.13*x),1.17*Math.abs(z-.18*y))
    const cut=Math.min(block,1.08/Math.max(.1,x+.72*z+.53*y),.98/Math.max(.1,-z+.82*y-.68*x))
    const r=cut*(.86+.29*fault-chip)
    const cap=variant===1?Math.min(.34-.14*x,.51+.42*z,y*r):
      variant===2?Math.min(.81+.46*x,.65-.55*x-.38*z,y*r):Math.min(.57+.36*x,.71-.42*z,y*r)
    p.setXYZ(i,Math.max(-.71+y*.19,x*r*(variant===2?.71:1)),cap+.038*fault-chip*.52,Math.min(.64+.27*y,z*r))
  }
  geo.computeVertexNormals()
  return geo
}

// Woody fans with short opposing sprays and late flowers at the tips.
export function heather(T){
  const vertices=[], colours=[]
  function fan(x,y,z,u,v,h,c){
    vertices.push(x-u,y,z-v,x+u,y,z+v,x+v,y+h,z-u)
    colours.push(c*.38,c*.38,c*.32,c*.7,c*.7,c*.6,c,c,c)
  }
  for(let j=0;j<13;j++){
    const a=2.4*j, x=Math.cos(a), z=Math.sin(a), reach=.33+.56*Math.sin(7*j+.41)**2
    for(let i=0;i<6;i++){
      const t=i/6,r=reach*t
      const u=x*r,v=z*r,y=t*(1.15-reach*.53)
      if(!i){
        vertices.push(-z*.018,-.22,x*.018,z*.018,-.22,-x*.018,x*reach,.99-reach*.45,z*reach)
        colours.push(.23,.18,.12,.32,.24,.14,.56,.45,.29)
      }
      if(i===5 && j%3!==0){
        // Bells alternate around the last internode. Their open skirts
        // face down and away from the stem instead of forming a spear.
        for(let k=0;k<5;k++){
          const spin=a+2.4*k, run=.027*k
          const q=u+x*run+.032*Math.cos(spin), b=v+z*run+.032*Math.sin(spin)
          const h=y+.031*k+.025*Math.cos(j), size=.043-.003*k
          for(let petal=0;petal<3;petal++){
            const l=spin+2.0944*petal, r=l+2.0944
            vertices.push(q,h+.042,b,q+size*Math.cos(l),h-.015,b+size*Math.sin(l),
              q+size*Math.cos(r),h-.015,b+size*Math.sin(r))
            colours.push(1.42,.84,1.53,.81,.39,.78,1.07,.59,1.24)
          }
        }
      }
      fan(u,y,v,z*.065,-x*.065,.17,.45+t*.46)
      fan(u,y,v,x*.085,z*.085,.15,.65+t*.38)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geo.computeVertexNormals()
  return geo
}

// Reserve plan area for the buried part of each boulder. Smaller
// fragments can settle in the remaining spaces without stacking slabs.
export function screeBed(){
  const stride=768, occupied=new Uint8Array(stride*stride)
  return (x,z,r)=>{
    if(r<.068) return r
    const u=Math.round((x+30)*12),v=Math.round((z+30)*12)
    if(occupied[v*stride+u]) return r*.21
    const reach=Math.ceil(r*16)
    for(let i=-reach;i<=reach;i++) for(let j=-reach;j<=reach;j++){
      if(i*i+j*j<=(r*16)**2) occupied[(v+j)*stride+u+i]=1
    }
    return r
  }
}
