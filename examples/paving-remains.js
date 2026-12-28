// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { InstancedMesh, Matrix4, Vector3, Color, DodecahedronGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createPavingMaterial } from '../src/paving.js'
import { hash4 } from '../src/hash.js'
import { swellNoise } from '../src/surfaces/base.js'

// Chip a small set of limestone blocks in local space. Duplicate
// vertices on a bevel must erode together to keep the surface closed.
function brokenBlock(seed) {
  const shape=new RoundedBoxGeometry(1,1,1,3,.14)
  const p=shape.attributes.position
  const [a,b,c]=hash4(seed,74,129)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const rough=swellNoise(6*x+3*y,5*z-4*y,141+seed)-.5
    const fault=Math.max(0,Math.sign(a-.5)*x+Math.sign(b-.5)*y+Math.sign(c-.5)*z-.92)
    const scale=1-.46*fault+.087*rough
    p.setXYZ(i,x*scale+.042*y*(a-.5),y*scale+.082*(c-.5)*x,z*scale+.057*rough)
  }
  shape.computeVertexNormals()
  return shape
}

// Broken retaining courses. Each fall of rubble follows a low section
// of the wall and dies out before the central tesserae.
export function remains(ground) {
  const matrix=new Matrix4(), scale=new Vector3(), color=new Color()
  const material=createPavingMaterial({vertexColors:false,roughness:.93})
  const blocks=Array.from({length:9},(_,i)=>new InstancedMesh(brokenBlock(i),material,1000))
  const chips=new InstancedMesh(new DodecahedronGeometry(),material,12000)
  for(const mesh of [...blocks,chips]) mesh.count=0
  function place(mesh,x,y,z,w,h,d,yaw,tint) {
    matrix.makeRotationY(yaw).scale(scale.set(w,h,d)).setPosition(x,y,z)
    mesh.setMatrixAt(mesh.count,matrix)
    mesh.setColorAt(mesh.count++,color.setHex(0xb49873).multiplyScalar(tint))
  }
  for(let side=-1;side<=1;side++){
    let base=[]
    for(let row=0;row<8;row++){
      const course=[]
      let u=(side ? -4 : -3.2)-row%2*.23
      for(let i=0;u<(side ? 3.7 : 3.2);i++){
        const [a,b,c,d]=hash4(i,row,132+side)
        const span=.21+.44*a
        u+=span/2
        const rise=swellNoise(u*.58,side*3.1,727)
        const offset=.055*(b-.5)
        const x=side ? side*(3.28+offset) : u
        const z=side ? u : -4.25+offset
        const yaw=side*Math.PI/2+.088*(c-.5)
        const supported=!row || base.reduce((total,[left,right])=>
          total+Math.max(0,Math.min(right,u+span/2)-Math.max(left,u-span/2)),0)>.69*span
        if(supported && row<Math.floor(9*rise+.8*d)) {
          course.push([u-span/2,u+span/2])
          const block=blocks[Math.floor(9*hash4(i,row,213+side)[0])]
          const slump=.044*(swellNoise(u*1.6,side,111)-.5)
          place(block,x,.069+.169*row+slump,z,span+.007,.178+.022*d,.36+.084*b,
            yaw+.19*(d-.5),(.41+.58*c)*(.57+.43*Math.min(1,row/3)))
        }
        if(!row) for(let j=0;j<90;j++){
          const [f,g,h,t]=hash4(i,j,588+side)
          const r=.003+.061*h**6
          const v=.12+g*g*(1.24-rise)
          const px=x+(side ? -side*v : (f-.5)*span)
          const pz=z+(side ? (f-.5)*span : v)
          place(chips,px,ground.at(px,pz)+.29*r,pz,r,r*.75,r*1.35,t*6,.24+.73*f)
        }
        u+=span/2
      }
      base=course
    }
  }
  for(const mesh of [...blocks,chips]) {
    mesh.castShadow=mesh.receiveShadow=true
    ground.group.add(mesh)
  }
  ground.setContacts([{shape:(x,z)=>Math.min(z+4.05,3.08-Math.abs(x)),reach:.39}])
}
