// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { boughs } from './moss-spruce.js'
import * as T from 'three'
import { hash4 } from '../src/hash.js'

// Separate the shadow casters from the distant canopy. Old trees carry open lower whorls, young ones
// close the gaps behind them. Individual drooping fans form the crown.
export function grove(scene,ground,size,quality,woodSeed=0,border=false){
  const pos=[],rgb=[],bark=[],barkRGB=[]
  const crown=boughs()
  const far=size>20
  scene.fog=new T.FogExp2(0x9ca99e,far ? .031 : .084)
  function triangle(a,b,c,tone,light){
    pos.push(...a,...b,...c)
    for(const gain of (tone[0]>tone[1]?[.88,.88,.88]:[.43,.84,1.31])) for(const channel of tone) rgb.push(light*gain*channel)
  }
  for(let i=0;i<(woodSeed ? 88 : far?176:118);i++){
    const [a,b,c,d]=hash4(i,0,1247+woodSeed)
    const wing=i>=118
    const back=i>13
    const x=wing ? (i%2 ? 1 : -1)*(3.1+a*6) : back ? 24*(a-.5) : (i%2?1:-1)*(2.8+2.6*a)
    const z=border ? -size*.5-(back ? 10*b : .3+b) : woodSeed ? (back ? -5.8-12*b : -1.6-4*b) : wing ? 6*b-3 : back ? -5.3-12*b : 1-6*b+(x<0 ? 1.65*(d-.5) : 0)
    // Distant whorls do not cast shadows. Cull complete trees only,
    // allowing for their crown radius at the sides of the fixed shot.
    if(!far&&back&&Math.abs(x)>2.6+.86*(2.55-z)) continue
    const y=border ? -.81 : ground.at(x,z) ?? -1.05
    const height=wing ? 1.2+3.3*c : back ? 3+7*c : 3.8+4*c
    const radius=(.024+.018*height)*(.75+.56*b)
    const trunk=(f,angle)=>{
      const flute=Math.cos(5*angle+12*d+2*f)
      const spread=radius*(1-f)*(1+.083*Math.sin(3*angle+6*c)+(.048+.21*Math.exp(-21*f))*flute)
      const bend=radius*Math.sin(f*7)*(d-.5)
      return [x+f*(d-.5)+bend+Math.cos(angle)*spread,y-.24+height*f,z+Math.sin(angle)*spread+.51*bend]
    }
    // Fluted root collars flare out into the actual moss bed.
    const collar=angle=>{
      const reach=radius*(1.53+.68*Math.cos(4*angle+12*d))
      const px=x+reach*Math.cos(angle),pz=z+reach*Math.sin(angle)
      return [px,(ground.at(px,pz) ?? y)-.064,pz]
    }
    const sides=back?9:19
    const rings=back?2:8
    for(let n=0;n<sides;n++){
      const u=n*2*Math.PI/sides,v=(n+1)*2*Math.PI/sides
      const wood=[.18,.118,.074]
      const foot=back||border ? 0 : (.32+.14*d)/height
      const gain=.58+.31*Math.cos(u)
      const start=pos.length
      for(let j=0;j<rings;j++){
        const lo=foot+(1-foot)*(j/rings)**1.55
        const hi=foot+(1-foot)*((j+1)/rings)**1.55
        triangle(trunk(lo,u),trunk(lo,v),trunk(hi,v),wood,gain)
        if(j+1<rings) triangle(trunk(lo,u),trunk(hi,v),trunk(hi,u),wood,gain)
      }
      if(!back&&!border){
        const left=collar(u),right=collar(v)
        triangle(left,right,trunk(foot,v),wood,gain)
        triangle(left,trunk(foot,v),trunk(foot,u),wood,gain)
      }
      if(!back){
        const count=pos.length-start
        bark.push(...pos.splice(-count))
        barkRGB.push(...rgb.splice(-count))
      }
    }
    const count=quality==='low'?44:back ? (far?56:74) : 113
    for(let n=0;n<count;n++){
      const [u,v,w,t]=hash4(i,n,1251)
      const f=1-(back ? .68+.26*d : .58+.25*d)*(n+u)/count
      // Retain the whorl but let neighbours share gaps left by
      // broken branches on the exposed side of each crown.
      const yaw=n*2.4+1.61*t
      if(w<.18+.13*Math.cos(yaw+c*12)) continue
      const length=(.09+.16*height)*Math.pow(1-f,.71)*(.46+.96*w)
      const tip=(r,k,drop)=>[x+f*(d-.5)+length*r*Math.cos(yaw+k),
        y-.24+height*f+length*drop,z+length*r*Math.sin(yaw+k)]
      // Top of the standing frustum is only about seven degrees
      // above the horizon. Keep extra headroom for drooping tips.
      if(!far && y-.24+height*f-.57*length>2.42+.18*(2.55-z)) continue
      const gain=(.38+.96*f)*(.59+.65*v)
      crown.branch(tip,length,yaw,t,gain,quality!=='low' && !woodSeed)
    }
  }
  crown.plant(scene)
  // Rosettes at the wet edge. Each leaf folds along a high midrib
  // then drops back toward the soil. Concentrate them in small runs.
  const firstLeaf=pos.length
  for(let i=0;woodSeed&&!border&&i<(quality==='low'?380:1650);i++){
    const [a,b,c,d]=hash4(i,0,1311)
    const x=(a-.5)*Math.min(size,11),z=(b-.5)*Math.min(size,11)
    const bank=-z-2.6+.78*Math.sin(x*3+woodSeed)
    if(!far&&Math.abs(x)>1+.92*(2.55-z)) continue
    if(bank<-.04 || z>(far ? 5 : 1.3) || c<.28+.26*Math.sin(x*5+z*2)) continue
    const base=ground.at(x,z)-.024
    const scale=.046+.198*d*d
    const tone=[.055+.064*c,.092+.083*d,.017+.024*a]
    for(let n=0;n<11;n++){
      const [u,v,w]=hash4(i,n,1312)
      const yaw=n*2.4+u, dx=Math.cos(yaw), dz=Math.sin(yaw)
      const span=scale*(.44+.61*v)
      const pt=(t,s,h)=>[x+span*(t*dx-s*dz),base+span*h,z+span*(t*dz+s*dx)]
      const root=pt(0,0,0),rib=pt(.54,0,.62+.42*w),tip=pt(1,0,.13+.62*w)
      for(const sign of [-1,1]){
        const edge=pt(.47,.092*sign,.56+.42*w)
        triangle(root,edge,rib,tone,.74+.67*u)
        triangle(edge,rib,tip,tone,.69+.63*v)
      }
    }
  }
  function geometry(p,c){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(c,3))
    g.computeVertexNormals()
    return g
  }
  const foliage=geometry(pos.splice(firstLeaf).concat(bark),rgb.splice(firstLeaf).concat(barkRGB))
  const geo=geometry(pos,rgb)
  const herbs=new T.Mesh(foliage,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
  herbs.castShadow=herbs.receiveShadow=true
  scene.add(herbs)
  const trees=new T.Mesh(geo,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
  trees.material.onBeforeCompile=shader=>{
    shader.uniforms.bark={value:ground.uniforms.gNoise.value}
    shader.vertexShader='varying vec3 twig;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n twig=position;')
    shader.fragmentShader='varying vec3 twig; uniform sampler2D bark;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 uvB=vec2(twig.x+.57*twig.z,twig.y);
      vec3 grain=texture2D(bark,uvB*vec2(.91,.18)).rgb;

      if(diffuseColor.r>diffuseColor.g){
        // Broken plates overlap narrow, mostly vertical cambium splits.
        vec2 fibre=uvB*vec2(5.2,.73)+.37*grain.rg;
        vec3 rough=texture2D(bark,fibre).rgb;
        vec3 chips=texture2D(bark,uvB*vec2(13.,3.8)+.23*rough.gb).rgb;
        float split=rough.g+.26*(chips.b-.5)+.18*(grain.r-.5);
        float recess=1.-smoothstep(.26,.46,split);
        float lip=smoothstep(.43,.5,split)*(1.-smoothstep(.51,.57,split));
        diffuseColor.rgb*=(.37+rough.b+.52*chips.r+.34*lip)*(1.-.72*recess);
        float crust=smoothstep(.57,.78,.62*grain.g+.47*rough.b-.14*twig.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.148,.054)*(.31+grain.b),crust);
      }
    `)
  }
  herbs.material.onBeforeCompile=trees.material.onBeforeCompile
  trees.receiveShadow=true
  scene.add(trees)
}
