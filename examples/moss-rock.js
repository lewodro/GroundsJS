// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { hash4 } from '../src/hash.js'
import * as T from 'three'
import { smooth, swellNoise } from '../src/surfaces/base.js'

// The largest plates stop at the foot of the split. Small chips travel
// farther over the apron, with a bias towards the two fracture mouths.
export function scree(ground,size) {
  const shape=new T.IcosahedronGeometry(1,0)
  const chips=new T.InstancedMesh(shape,new T.MeshStandardMaterial({roughness:.92}),720)
  const pose=new T.Object3D(), tint=new T.Color()
  chips.count=0
  for(let i=0;i<720;i++){
    const [u,v,w,t]=hash4(i,0,912)
    const [a,b,c,d]=hash4(i,0,913)
    const x=i>=460 ? (u-.5)*5 : (i%3===0 ? -.21 : i%3===1 ? .43 : 0)+(u-.5)*(i%3===2 ? 1.9 : .42)
    const z=i>=460 ? (v-.5)*4 : .15-.26*x+.103+.49*v**3+.043*(a-.5)
    if(Math.max(Math.abs(x),Math.abs(z))>size*.5) continue
    const y=ground.at(x,z)
    if(y>.139 || Math.abs(ground.at(x,z-.024)-y)>.045) continue
    const radius=i>=460 ? .006+.023*w*w : .005+.067*w**4*(1-.82*v)
    pose.position.set(x,y+.053*radius,z)
    pose.rotation.set(.41*(b-.5),t*6.28,.6*(c-.5))
    pose.scale.set(radius,radius*(.21+.46*a),radius*(.37+.49*d))
    pose.updateMatrix()
    chips.setMatrixAt(chips.count,pose.matrix)
    chips.setColorAt(chips.count++,tint.setHex(0x73685b).multiplyScalar(.42+1.16*b))
  }
  chips.castShadow=chips.receiveShadow=true
  ground.group.add(chips)
}

// Detached flakes collect below local breaks of slope. Keep their broad
// axes roughly parallel to the parent face, with sparse fines farther out.
export function talus(ground,width,quality,distance) {
  const count=quality==='high'?5400:quality==='medium'?2100:620
  const shape=new T.IcosahedronGeometry(1,1)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const r=.62+.65*swellNoise(2*x+y,z-y,797)
    p.setXYZ(i,r*x,Math.min(.64,r*y+.23*x),r*z)
  }
  shape.computeVertexNormals()
  const stone=new T.MeshStandardMaterial({roughness:.93,map:ground.uniforms.gMineral.value})
  stone.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 grain=texture2D(map,vMapUv*.41);
      float vein=texture2D(map,vMapUv*.075).r;
      diffuseColor.rgb*=max(.15,.83+1.57*(grain.r-.5)+1.15*(vein-.5));
    `)
  }
  const mesh=new T.InstancedMesh(shape,stone,count)
  const pose=new T.Object3D(), tint=new T.Color()
  mesh.count=0
  const extent=9
  for(let i=0;i<count;i++){
    const [a,b,c,d]=hash4(i,0,1684)
    const x=(a-.5)*extent,z=(b-.68)*extent
    if(Math.max(Math.abs(x),Math.abs(z))>width*.5-.09) continue
    const gap=distance(x,z)
    if(gap<.046 || gap>1.3) continue
    const pocket=swellNoise(2*x+z,2*z,796)
    if(c>pocket*(.13+1.6*Math.exp(-3.3*gap))) continue
    const [u,v,w,t]=hash4(i,0,1685)
    const dx=distance(x+.025,z)-gap,dz=distance(x,z+.025)-gap
    const r=.006+.076*d**3*Math.exp(-1.9*gap)
    pose.rotation.set(.53*(u-.5),Math.atan2(dx,dz)+.92*(v-.5),.4*(t-.5))
    pose.position.set(x,ground.at(x,z)-.057*r,z)
    pose.scale.set(r,r*(.19+.38*w),r*(.39+.42*u))
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count,pose.matrix)
    mesh.setColorAt(mesh.count++,tint.setHex(t>.56?0x766751:0x62615e).multiplyScalar(.45+.93*v))
  }
  mesh.castShadow=mesh.receiveShadow=true
  ground.group.add(mesh)
}
