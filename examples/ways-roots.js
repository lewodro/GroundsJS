// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { BufferGeometry, Float32BufferAttribute } from 'three'

// Sweep a continuous exposed crown, burying both edges in the local bank.
export function rootBed(){
  const positions=[], uv=[], indices=[]
  function trace(x,z,r,side,height,stamp,random,fork=0){
    const dx=-side*(fork?.38+.26*random():.84+random()*.97)
    const dz=fork?fork*(.32+.4*random()):(random()-.5)*3.2
    const length=Math.hypot(dx,dz), phase=random()*6
    const nx=-dz/length, nz=dx/length
    let prev=-1
    for(let i=0;i<=24;i++){
      const t=i/24, turn=(fork?.066:.161)*Math.sin(phase+t*10)*Math.sin(t*Math.PI)
      const width=r*(.38+.13*Math.cos(phase+t*6))*(1-t)**1.4+.006
      const u=x+dx*t+nx*turn, v=z+dz*t+nz*turn
      const swelling=width*(.32+.61*Math.sin(phase+t*15))
      const rise=fork?swelling-.034*t-.055*Math.exp(-t*16):r*.93*Math.exp(-t*6)+swelling-.052*t
      // A load-bearing rib descends from the stem and fans into the
      // exposed root. Measure it from the trunk, even on a steep bank.
      const distance=length*t
      const buttress=fork?0:Math.max(0,1-distance/(r*2.7))**2
      const crown=buttress*(r*(2.45+.56*Math.sin(phase))+height(x,z)-height(u,v))
      if(!fork && i===8 && rise>.014){
        trace(u,v,r*.48,side,height,stamp,random,phase>3?1:-1)
      }
      if(rise>0) stamp(u,v,width*1.55,width*1.55,.47)
      const start=positions.length/3
      for(let j=0;j<=8;j++){
        const a=j/4-1, X=u+nx*width*a, Z=v+nz*width*a
        const burial=Math.max(0,t-.42)*(.21+.08*Math.sin(phase))
        const h=crown*(1-a*a)**2+(rise-burial)*(1-a*a)-.051*a*a+.13*width*(1-a*a)*Math.sin(10*a+phase+t*13)
        const k=positions.length/3
        positions.push(X,height(X,Z)+h,Z)
        uv.push(j/24,t*length*1.9)
        if(i && j) indices.push(prev+j-1,prev+j,k,prev+j-1,k,k-1)
      }
      prev=start
    }
  }
  // A soil-bound collar joins the roots across the downhill side.
  function collar(x,z,r,height){
    const base=positions.length/3, stem=height(x,z)
    for(let i=0;i<=10;i++){
      const t=i/10
      for(let j=0;j<=48;j++){
        const a=j*Math.PI/24, rib=.5+.5*Math.sin(5*a+2*Math.cos(a*3)+x)
        const radius=r*(.36+t*(1.16+.48*rib))
        const X=x+radius*Math.cos(a), Z=z+radius*Math.sin(a)
        // Start well inside the trunk. Upslope soil can cover the
        // collar instead of pushing its inner ring above the bark.
        const ground=height(X,Z)
        const top=stem+r*(1.28+.32*rib)
        const apron=Math.max(0,t-.46)
        const y=ground+(top-ground)*(1-t)**2-.055-r*apron*(.45+.53*(1-rib))
        positions.push(X,y,Z)
        uv.push(j*r*.21,t*r*3.1)
        const k=base+i*49+j
        if(i && j) indices.push(k-50,k-49,k,k-50,k,k-1)
      }
    }
  }
  function geometry(){
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(positions,3))
    geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }
  return {trace,collar,geometry}
}
