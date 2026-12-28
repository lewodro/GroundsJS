// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { BoxGeometry, InstancedMesh, Matrix4, Color } from 'three'
import { createPavingMaterial } from '../src/paving.js'
import { hash4 } from '../src/hash.js'

// Widths measured from the study origin. Keep the two incoming tram
// corridors clear and leave the dropped kerbs open to the side streets.
const widths={
  fan:[7,7], segment:[7,7], walk:[6,6], yellow:[7,3.2],
  tramJunction:[7,7], zebraCrossing:[6.8,6.8], brokenAsphalt:[8,3.1]
}
export function frontage(ground,surface,posts) {
  const limits=widths[surface]
  if(!limits) return
  const mesh=new InstancedMesh(new BoxGeometry(),createPavingMaterial({
    vertexColors:false,roughness:.83
  }),2400)
  mesh.count=0
  const m=new Matrix4(), color=new Color()
  for(const sign of [-1,1]){
    const x=sign*limits[sign<0 ? 0 : 1]
    for(let i=-6;i<=4;i++){
      const z=3*i
      if(surface==='tramJunction' && Math.abs(.28*x+.96*z)<6.2) continue
      if((surface==='fan'||surface==='segment'||surface==='brokenAsphalt') && sign<0 && i===-2) continue
      const [a,b,c]=hash4(Math.floor(i/3),sign,521)
      const door=(i+6)%3===1
      const plaster=[0xd3c5a9,0x998876,0xc0ad98,0xb5b3aa][Math.floor(4*a)]
      const base=surface==='fan' ? .11 : ground.at(x,z)
      function part(offset,y,inset,w,h,d,tint,gain=1){
        m.makeScale(d,h,w).setPosition(x-sign*inset,base+y,z+offset)
        mesh.setMatrixAt(mesh.count,m)
        mesh.setColorAt(mesh.count++,color.setHex(tint).multiplyScalar(gain))
      }
      // Turn the two exposed ends into the side street. Recess the
      // return behind the jamb and continue the plinth around the corner.
      if(sign<0 && (i===-1 || i===-3) && ['fan','segment','brokenAsphalt'].includes(surface)){
        const end=i===-3 ? 1 : -1
        part(1.38*end,1.92,-.69,.24,4,1.36,plaster,.87)
        part(1.48*end,3.17,-.69,.18,.135,1.47,0xc7b99f)
        for(let j=0;j<3;j++) for(let k=0;k<2;k++)
          part(1.49*end,.083+.176*j,-.31-.7*k,.17,.17,.69,0x827665,.65+.32*hash4(j,k,345)[0])
      }
      const sill=door ? .09 : .84
      part(0,1.92,-.42,3,4,.34,0x29282a)
      part(0,1.29+sill*.5,-.221,1.42,2.58-sill,.072,door ? 0x39362b : 0x425057,.55+b)
      for(const side of [-1,1]){
        part(1.092*side,1.22,-.11,.816,2.84,.26,plaster)
        part(.719*side,(sill+2.58)*.5,.034,.115,2.58-sill,.144,0xcabda6)
        // Bond the plinth right through the bay, stopping at door reveals.
        const end=door ? .777 : 0
        const span=1.5-end
        const mid=side*(end+span*.5)
        part(mid,.193,.018,span,.64,.105,0x51483e)
        for(let j=0;j<3;j++) {
          const cuts=door ? 1 : 2
          for(let k=0;k<cuts;k++){
            const along=end+span*(k+.5)/cuts
            part(side*along,.061+.176*j,.045,span/cuts-.005,j===0 ? .215 : .172,
              .103,0x827665,.68+.27*hash4(i,j+k*3,712+side)[0])
          }
        }
        part(mid,.521,.048,span,.054,.145,0xa29580)
        part(mid,.481,.047,span,.017,.127,0x493f35)
      }
      part(0,3.29,-.11,3,1.42,.26,plaster)
      part(0,2.63,.068,1.72,.13,.216,0xd7c9b3)
      part(0,3.17,.094,3,.135,.21,0xc7b99f)
      part(0,sill*.5-.061,-.082,1.4,sill+.12,.23,door ? 0x685f54 : plaster)
      part(0,sill,.077,1.65,.105,.254,0x9d9383)
      for(const r of [-1,0,1])
        part(r*.622,1.29+.5*sill,-.14,.056,2.58-sill,.102,0x302a22)
      part(0,2.08,-.132,1.3,.061,.092,0x302a22)
      if(door){
        for(const s of [-1,1]) for(const y of [.56,1.54])
          part(.316*s,y,-.151,.474,.789,.115,0x484031,.57+c)
        part(0,.034,.258,1.77,.098,.42,0x92867a)
      }
    }
  }
  if(surface!=='tramJunction'){
    // A cross street closes the long view. Keep the distant houses in
    // the same draw as the street bays. The near windows remain recessed.
    for(let i=-3;i<=4;i++){
      const [a,b,c]=hash4(i,0,323)
      const x=5.1*i,z=(surface==='fan'||surface==='segment' ? -19.64 : -18.9)-.42*b,height=5.56+2.6*c
      function bay(dx,y,dz,w,h,d,tint,gain=1){
        m.makeScale(w,h,d).setPosition(x+dx,y,z+dz)
        mesh.setMatrixAt(mesh.count,m)
        mesh.setColorAt(mesh.count++,color.setHex(tint).multiplyScalar(gain))
      }
      bay(0,height/2-.17,-.55,5.1,height+.34,1.1,a>.5 ? 0xb59978 : 0x918a7f)
      bay(0,.27,.04,5.1,.56,.14,0x574e44)
      if(surface!=='fan' && surface!=='segment'){
        // A raised opposite pavement runs across the head of the T.
        for(let l=-2;l<=2;l++){
          const depth=1.98+.42*b
          bay(l*1.02,.051,depth/2,1.016,.226,depth,0x958b7e,.77+.28*c)
          bay(l*1.02,.063,depth+.106,1.015,.239,.21,0xb7af9f)
        }
      }
      bay(0,2.52,.055,5.1,.119,.23,0xbaaa92)
      for(const side of [-1,1]) {
        bay(side*2.39,1.19,.068,.212,2.38,.21,0x837b70)
        bay(side*2.39,.18,.097,.325,.42,.26,0x605850)
      }
      for(let j=-1;j<2;j++) for(let k=0;k<2;k++){
        const door=j===0 && k===0
        const u=j*1.52,v=2.67*k+(door ? 1.14 : 1.54)
        const bright=hash4(i,j+3*k,953)[0]
        bay(u,v,.047,.89,door ? 2.3 : 1.39,.12,0x272d32,.52+bright)
        bay(u,v+.04,.121,.043,1.36,.046,0x776b59)
        bay(u,v+.38,.121,.87,.054,.042,0x776b59)
        if(!door) bay(u,v-.711,.08,1.08,.089,.29,0xc3b9a2)
      }
    }
    if(surface==='fan'||surface==='segment'){
      mesh.layers.enable(1)
      posts.layers.enable(1)
    }
  }
  if(surface==='tramJunction'){
    // Keep through routes clear below the bridge, including the tram rails.
    function span(x,y,dz,w,h,d,tint,gain=1) {
      m.makeScale(w,h,d).setPosition(x,y,-15.3+dz)
      mesh.setMatrixAt(mesh.count,m)
      mesh.setColorAt(mesh.count++,color.setHex(tint).multiplyScalar(gain))
    }
    // Continue the route past the study boundary into the haze.
    span(0,-.116,-14,13,.22,19,0x535251)
    for(const side of [-1,1]){
      for(const rail of [.8735,2.3665]) span(side*rail,.001,-14,.068,.015,19,0x989893)
      span(side*1.62,4.07,-14,.021,.022,19,0x342e26)
      span(side*5.82,.017,-14,1.8,.22,19,0x958c7a)
      for(let j=0;j<5;j++){
        const d=-6-3.8*j
        span(side*6.99,3.8,d,.94,7.77,3.8,j%2 ? 0x987964 : 0xb9ad94)
        for(let l=0;l<2;l++) for(let k=0;k<2;k++)
          span(side*6.46,1.53+2.86*l,d+1.81*k-.91,.13,1.71,1.06,0x323234)
      }
    }
    for(const d of [-8,-16]){
      span(0,4.32,d,13.2,.032,.042,0x35312b)
      for(const sign of [-1,1]) span(sign*1.62,4.19,d,.041,.27,.041,0x292520)
    }
    for(const x of [-limits[0]+.62,limits[1]-.62]){
      span(x,1.98,0,1.08,4.23,6.8,0x625e54)
      for(let j=0;j<14;j++)
        span(x,.145+.288*j,3.407,1.14,.28,.137,0x867b69,.73+.36*hash4(j,3,378)[0])
      span(x,.21,0,1.39,.52,7.23,0x484139)
      span(x,4.03,0,1.45,.31,7.31,0xb4a38c)
    }
    for(const side of [-1,1]){
      span(side*1.62,4.07,8.5,.019,.018,26,0x44332a)
      span(side*1.62,4.13,3.35,.034,.127,.039,0x282320)
    }
    span(0,4.97,0,21,.29,6.93,0x333333)
    for(let i=0;i<5;i++){
      const v=3.35-1.67*i
      span(0,4.53,v,21,.68,.094,0x414c48)
      for(const y of [4.21,4.85]) span(0,y,v,21,.077,.32,0x22292c)
    }
    for(let i=-11;i<=11;i++){
      span(i*.87,4.51,3.4,.046,.64,.19,0x33403e)
      span(i*.87,5.49,3.4,.039,.94,.045,0x242723)
    }
    for(const y of [5.45,5.96]) span(0,y,3.4,21,.044,.053,0x343632)
  }
  mesh.castShadow=mesh.receiveShadow=true
  ground.group.add(mesh)

}
