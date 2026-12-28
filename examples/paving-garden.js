// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, DoubleSide, Vector3, Color, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three'
import { hash4 } from '../src/hash.js'

// Low retaining walls with bonded courses and projecting coping.
export function garden(scene, arcade, entrance=false) {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial({roughness:.92}), 1800)
  const scale=new Vector3()
  const matrix = new Matrix4(), color = new Color()
  let count = 0
  for (const side of [-1,0,1]) {
    const limit = arcade ? 7 : side ? 12 : 15
    for (let i=-6;i<=6;i++) {
      const centre=i*3.1
      function block(u,y,w,h,d,tint,gain=1) {
        const along=centre+u
        if(side) matrix.makeScale(d,h,w).setPosition(side*limit,y,along)
        else matrix.makeScale(w,h,d).setPosition(along,y,-limit)
        mesh.setMatrixAt(count,matrix)
        mesh.setColorAt(count++,color.setHex(tint).multiplyScalar(gain))
      }
      // Replace one full bay with a two-leaf service gate. Leave a
      // genuine reveal between the outer hinges and the stone piers.
      if(entrance && !side && i===0) {
        for(const sign of [-1,1]){
          block(sign*1.55,1.08,.61,2.24,.79,0x776b59)
          block(sign*1.55,2.22,.71,.13,.91,0xbaa990)
          block(sign*1.55,2.32,.56,.09,.75,0x968b76)
          for(let k=0;k<11;k++){
            const [a,b]=hash4(sign,k,458)
            const x=.067+k*.111
            const top=1.64+.16*x*x+.016*b
            block(sign*x,.048+top/2,.107,top,.078,0x56493a,.65+.56*a)
          }
          for(const y of [.29,1.42]){
            block(sign*.623,y,1.223,.116,.112,0x463727)
            block(sign*1.014,y,.57,.046,.138,0x211f19)
            block(sign*1.26,y,.048,.207,.175,0x302a22)
          }
          block(sign*.054,.931,.074,1.79,.138,0x372f23)
          block(sign*.104,.867,.102,.164,.185,0x211e19)
        }
        continue
      }
      block(0,.46,3.116,1.42,.395,0x514b40)
      for(let j=0;j<5;j++) for(let k=0;k<4;k++){
        const [a,b]=hash4(i*4+k,j+side*7,467)
        block((k-1.5+(j%2)*.5)*.775,.09+j*.232,.767,.223,.43+.033*b,0x998e77,.58+.56*a)
      }
      block(0,1.19,3.101,.138,.58,0xb6ac99)
      block(1.55,.68,.55,1.64,.72,0x837862)
      block(1.55,1.52,.68,.135,.84,0xc0b398)
      block(1.55,1.625,.53,.093,.7,0xa59c88)
    }
  }
  if(arcade){
    // End the floor at the left parapet with a stone service path
    // and a planted strip. Break the long view behind the grille.
    for(let i=0;i<20;i++){
      const z=-6.66+i*.67
      for(let j=0;j<3;j++){
        const [u,v]=hash4(i,j,513)
        matrix.makeScale(.448,.11,.662).setPosition(-3.64-j*.46,.018+.009*v,z)
        mesh.setMatrixAt(count,matrix)
        mesh.setColorAt(count++,color.setHex(0x877b66).multiplyScalar(.68+.49*u))
      }
    }
    matrix.makeScale(2.23,.152,13.8).setPosition(-5.96,.025,0)
    mesh.setMatrixAt(count,matrix)
    mesh.setColorAt(count++,color.setHex(0x453924))
    for(let i=-1;i<=1;i++){
      matrix.makeScale(.46,.19,2.1).setPosition(i*2.67,.077,-5.84)
      mesh.setMatrixAt(count,matrix)
      mesh.setColorAt(count++,color.setHex(0x766c5b))
    }
  }
  mesh.count=count
  mesh.receiveShadow=true
  scene.add(mesh)
  const trunks = new InstancedMesh(mesh.geometry,mesh.material,96)
  trunks.count=0
  scene.add(trunks)
  // A spray of folded leaves. The same geometry is reused across
  // the garden with independent rotation, scale and light per spray.
  const spray=new BufferGeometry(), points=[], triangles=[]
  for(let i=0;i<14;i++){
    const [a,b,c]=hash4(i,0,464)
    const angle=i*2.39996, x=Math.cos(angle), z=Math.sin(angle)
    const y=1.44*(a-.5), radius=.52+.57*b
    const base=points.length/3
    for(const [u,v,h] of [[.06,0,0],[.47,-.24,.15],[.56,0,.26],[.55,.21,.11],[1,0,-.17]]){
      points.push(radius*u*x+v*z,y+h+.44*u*(c-.5),radius*u*z-v*x)
    }
    triangles.push(base,base+1,base+2,base,base+2,base+3,
      base+1,base+4,base+2,base+2,base+4,base+3)
  }
  spray.setAttribute('position',new Float32BufferAttribute(points,3))
  spray.setIndex(triangles)
  spray.computeVertexNormals()
  const foliage=new MeshStandardMaterial({roughness:1,side:DoubleSide})
  const leaves = new InstancedMesh(spray, foliage, 12000)
  count=0
  for(let i=-7;i<=7;i++){
    const [a,b,c]=hash4(i,0,452)
    const x=i*3.1+a, z=-(arcade ? 8 : 16)-b*4
    for(let k=-2;k<=2;k++) {
      const [lean,fork,reach]=hash4(i,k,465)
      const length=k===0 ? 2.8 : 1.49+.96*reach
      const angle=k===0 ? 0 : k*(.24+.25*lean)
      const thick=k===0 ? .22 : .058+.066*reach
      matrix.makeRotationZ(angle).scale(scale.set(thick,length,thick))
      matrix.setPosition(x-Math.sin(angle)*length*.5,
        k===0 ? 1.4 : .91+.85*fork+Math.cos(angle)*length*.5,z+1)
      trunks.setMatrixAt(trunks.count,matrix)
      trunks.setColorAt(trunks.count++,color.setHex(0x443b32))
    }
    for(let j=0;j<20;j++){
      const [u,v,w]=hash4(i,j,453)
      const dx=3.7*(u-.5), dy=1.48+2*c+1.93*v-dx*dx*.32
      for(let k=0;k<36;k++){
        const [p,q,r,t]=hash4(i*36+k,j,454)
        const size=.054+.301*t*t
        matrix.makeRotationY(6.28*q).scale(scale.set(size,size*.81,size)).setPosition(x+dx+1.61*(p-.5),
          dy+1.31*(q-.5),z+w*2+r)
        leaves.setMatrixAt(count,matrix)
        leaves.setColorAt(count++,color.setHex(a>.64 ? 0x7d7938 : 0x465431)
          .multiplyScalar((.54+q)*(.64+.82*v)))
      }
    }
  }
  if(arcade) for(let j=0;j<1000;j++){
    const [a,b,c,t]=hash4(j,0,513)
    const back=j%2===0, x=back ? 6*(a-.5) : -5.24-1.42*a
    const z=back ? -5.3-1.1*b : b*10-5
    const height=.18+.49*(1+Math.sin(3*x+z*2))*.5
    const size=.083+.21*t
    matrix.makeRotationY(6.28*a).scale(scale.set(size,size*.96,size)).setPosition(x,.17+height*c,z)
    leaves.setMatrixAt(count,matrix)
    leaves.setColorAt(count++,color.setHex(0x586128).multiplyScalar(.45+.93*c))
  }
  leaves.count=count
  scene.add(leaves)
}
