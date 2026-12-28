// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { meshHeight } from './moss-fringe.js'
import * as T from 'three'
import { hash4 } from '../src/hash.js'
import { verge } from './moss-garden.js'
import { swellNoise } from '../src/surfaces/base.js'

// One arching pinna-bearing frond. Vary posture and age within each crown.
export function ferns(scene,ground,quality,size,margin=verge){
  const pos=[],rgb=[],height=meshHeight(ground,size)
  const pt=(t,s)=>[t*t*.61+.21*t,1.58*t-1.22*t*t-.47*Math.abs(s),s]
  function tri(a,b,c,light){
    pos.push(...a,...b,...c)
    for(const f of [.38,.85,1.29]) rgb.push(light*f*.143,light*f*.264,light*f*.048)
  }
  const pairs=quality==='low'?8:17
  for(let i=0;i<pairs;i++){
    const t=i/pairs,h=1/pairs
    const a=pt(t,-.006),b=pt(t,.006),c=pt(t+h,-.006),d=pt(t+h,.006)
    tri(a,b,c,1)
    tri(b,c,d,1)
    if(i<2) continue
    for(const sign of [-1,1]){
      const f=t+sign*h*.22
      const length=(.036+.126*Math.sin(3.43*f))*(.92+.11*Math.cos(i*13))
      const root=pt(f,0),rib=pt(f+.027,sign*length*.61)
      rib[1]+=.024
      const tip=pt(f+.064,sign*length)
      for(const wing of [-.023,.022]){
        const edge=pt(f+.026+wing,sign*length*.43)
        tri(root,edge,rib,.59+.38*t)
        tri(edge,rib,tip,.72+.58*t)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.computeVertexNormals()
  const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),2400)
  mesh.count=0
  const pose=new T.Object3D(),tone=new T.Color()
  for(let i=0;i<(quality==='low'?164:395);i++){
    const [a,b,c,d]=hash4(i,0,532)
    const x=(a-.5)*10,z=1.3-b*6.6
    if(margin(x,z)<.06 || Math.abs(x)>1.1*(2.9-z) || c>swellNoise(x*1.6,z,215)) continue
    const y=height(x,z)
    const size=.25+.63*d
    for(let n=0;n<6+6*c&&mesh.count<mesh.instanceMatrix.count;n++){
      const [u,v,w]=hash4(i,n,541)
      pose.position.set(x,y-.042,z)
      pose.rotation.set(0,n*2.4+u,.57*v-.15)
      pose.scale.setScalar(size*(.53+.62*w))
      pose.updateMatrix()
      mesh.setMatrixAt(mesh.count,pose.matrix)
      mesh.setColorAt(mesh.count++,tone.setRGB(.63+.65*v,.72+.36*u,.58+.42*d))
    }
  }
  mesh.castShadow=mesh.receiveShadow=true
  scene.add(mesh)
}

// Scales overlap along a golden-angle spiral. Fallen cones roll to
// either margin, while needles drift farther onto the worn stones.
export function windfall(scene,ground,size,quality,bankAxis){
  const pos=[],rgb=[],height=meshHeight(ground,size)
  function tri(a,b,c,light){
    pos.push(...a,...b,...c)
    for(const f of [.18,.52,1.34]) rgb.push(light*f*.41,light*f*.179,light*f*.054)
  }
  for(let i=0;i<97;i++){
    const t=i/97,theta=i*2.4,r=.019*Math.sin(.28+t*2.78)**.68
    const scale=(f,k,w)=>[(t-.5)*.084+f,(r+w)*Math.sin(theta+k),(r+w)*Math.cos(theta+k)]
    const root=scale(0,0,-.01),tip=scale(.016,0,.002)
    for(const sign of [-1,1]){
      const flank=scale(.013,.48*sign,0)
      tri(root,flank,tip,.58+.28*Math.sin(i))
      tri(root,flank,scale(.004,.48*sign,-.005),.44)
    }
  }
  function batch(count){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.computeVertexNormals()
    const mesh=new T.InstancedMesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),count)
    mesh.count=0
    mesh.castShadow=mesh.receiveShadow=true
    scene.add(mesh)
    return mesh
  }
  const cones=batch(85),pose=new T.Object3D()
  pos.length=rgb.length=0
  const spread=Math.min(1.38,size*.5-.12)
  for(let i=0;i<(quality==='low'?140:465);i++){
    const [a,b,c,d]=hash4(i,0,7821)
    const z=(b-.64)*Math.min(size*.79,4)
    const x=bankAxis ? -bankAxis(0,z)-.23-a*a*(spread-.55) : (i%2?1:-1)*spread*(1-a*a)
    if(Math.abs(x)>size*.5-.12) continue
    if(i<53 && c>.47){
      pose.position.set(x,height(x,z)+.014,z)
      const dx=.03*Math.cos(6*c),dz=-.03*Math.sin(6*c)
      const pitch=Math.atan2(height(x+dx,z+dz)-height(x-dx,z-dz),.06)
      pose.rotation.set(d,6*c,pitch,"YZX")
      pose.scale.setScalar(.62+.57*d)
      pose.updateMatrix()
      cones.setMatrixAt(cones.count++,pose.matrix)
    }
    for(let n=0;n<10;n++){
      const [u,v,w,t]=hash4(i,n,7831)
      const px=x+.38*(u-.5),pz=z+.51*(v-.5)
      const dx=(.028+.047*t)*Math.sin(4*w+c),dz=.061*Math.cos(4*w+c)
      if(Math.max(Math.abs(px),Math.abs(pz))>size*.5-.09) continue
      const y=height(px,pz)+.002
      tri([px,y,pz],[px+.024*dz,y+.002,pz-.024*dx],
        [px+dx,height(px+dx,pz+dz)+.003,pz+dz],.48+1.23*t)
    }
  }
  const needles=batch(1)
  needles.setMatrixAt(0,new T.Matrix4())
  needles.count=1
}

// Fallen forked twigs span small depressions. Heavier joints lodge
// against the high points. The thinner ends spring back off the mat.
export function brushwood(ground,size,seed){
  const height=meshHeight(ground,size)
  const pos=[],rgb=[]
  function twig(a,b,r,tip,gain){
    const yaw=Math.atan2(b[2]-a[2],b[0]-a[0])
    const side=(p,s,k)=>{
      const offset=Math.cos(k*1.256637)*s
      return [p[0]-Math.sin(yaw)*offset,p[1]+Math.sin(k*1.256637)*s,p[2]+Math.cos(yaw)*offset]
    }
    for(let i=0;i<5;i++){
      const u=side(a,r,i),v=side(a,r,i+1),w=side(b,tip,i),t=side(b,tip,i+1)
      pos.push(...u,...v,...w,...v,...w,...t)
      for(const f of [.68,.96,.78,.96,.78,1.14]) rgb.push(gain*f*.23,gain*f*.096,gain*f*.037)
    }
  }
  const span=Math.min(size-1.1,6)
  for(let i=0;i<(size<4 ? 26 : 127);i++){
    const [a,b,c,d]=hash4(i,0,seed)
    const x=(a-.5)*span,z=(b-.5)*span
    if(z>1.3||c>swellNoise(x*1.4,z*2,seed+7)) continue
    const length=.12+.74*d*d, yaw=6.28*Math.sin(i*17.27)
    let last
    const base=height(x,z)
    for(let n=0;n<8;n++){
      const [u,v,w]=hash4(i,n,seed+21)
      const t=n/7, radius=(.0064-.0049*t)*(.52+.89*d)
      const px=x+length*(t-.5)*Math.cos(yaw)
      const pz=z+length*((t-.5)*Math.sin(yaw)+.046*(v-.5))
      const y=.51*height(px,pz)+.49*base
      const here=[px,y+radius*.42+.013*Math.sin(6*t+c*7),pz]
      if(last) twig(last,here,radius+.0007,radius,.52+.72*c)
      if(n>1&&n<7&&w>.34){
        const angle=yaw+1.93*(v-.5),dx=.12*Math.cos(angle)*u,dz=.12*Math.sin(angle)*u
        twig(here,[px+dx,y+.025*w,pz+dz],radius*.57,.001,.79)
      }
      last=here
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.duff={value:ground.uniforms.gNoise.value}
    shader.vertexShader='varying vec3 wood;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n wood=position;')
    shader.fragmentShader='varying vec3 wood; uniform sampler2D duff;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 grain=texture2D(duff,wood.xz*4.8+wood.y*3.2).rgb;
      float scuff=smoothstep(.57,.72,grain.g);
      diffuseColor.rgb*=max(.15,.83+2.6*(grain.r-.5));
      diffuseColor.rgb+=vec3(.21,.16,.085)*scuff;
    `)
  }
  mesh.castShadow=mesh.receiveShadow=true
  ground.group.add(mesh)
}
