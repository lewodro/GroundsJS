// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import { hash4 } from '../src/hash.js'

// Generate a sprig once. A woody rachis carries lateral shoots and
// individual needles. Mip coverage keeps the open silhouette at distance.
function sprig(){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=256
  const ctx=canvas.getContext('2d')
  function line(x,y,u,v,width,color){
    ctx.lineWidth=width
    ctx.strokeStyle=color
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.stroke()
  }
  line(0,128,499,128,6,'#735541')
  for(let i=0;i<32;i++){
    const [a,b,c]=hash4(i,0,131)
    const x=12+i*14, side=i%2?1:-1
    const length=(.18+.82*b)*Math.min(1,(491-x)/145)
    const u=(56+64*a)*length,v=side*(62+46*c)*length
    line(x,128,x+u,128+v,3,'#373523')
    for(let n=0;n<53;n++){
      const [r,t,w]=hash4(i,n,342)
      const px=x+r*u,py=128+r*v
      const angle=Math.atan2(v,u)+(n%2?1:-1)*(.48+.92*t)
      const span=8+19*w
      line(px,py,px+span*Math.cos(angle),py+span*Math.sin(angle),1.9,
        w>.71?'#9aaa69':r>.52?'#617847':'#34482d')
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

export function boughs(){
  const pos=[],uv=[],rgb=[],faces=[]
  function branch(tip,length,yaw,roll,gain,depth=true){
    // Lateral leaders hang below the main spray, with an independent
    // tilt and a curved tip. Keep the centreline attached at each fork.
    if(depth && length>.49){
      for(let i=1;i<=4;i++){
        const side=i%2?1:-1
        const r=(i+.43*roll)/6
        const az=yaw+side*(.56+.83*Math.abs(Math.sin(i+roll*13)))
        const span=length*(.55-.31*r)
        const [x,y,z]=tip(r,0,r*(.39*r-.41-.15*roll))
        const leader=(t,k,h)=>[x+span*t*Math.cos(az+k),
          y+span*(h-.55*t+.32*t*t),z+span*t*Math.sin(az+k)]
        branch(leader,span,az,(roll+i*.38)%1,gain*(.71+.38*r),false)
      }
    }
    const base=pos.length/3
    const segments=depth?6:3
    for(let i=0;i<=segments;i++){
      const r=i/segments
      const [x,y,z]=tip(r,0,r*(.39*r-.41-.15*roll))
      for(const sign of [-1,0,1]){
        const lateral=Math.sin(1.41*i+sign*roll*17)
        const spread=length*sign*((depth?.15:.31)+.063*lateral)
        const sag=Math.abs(spread)*((.23+.35*roll+.11*Math.cos(i*1.1+sign*yaw))*Math.sin(r*2.7))
        pos.push(x-spread*Math.sin(yaw),y+spread*(roll-.5)*1.32-sag,z+spread*Math.cos(yaw))
        uv.push(r,(sign+1)/2)
        const light=gain*(.65+.74*r)
        rgb.push(light,light,light)
      }
      const k=base+3*i
      if(i) for(const j of [k,k+1]) faces.push(j-3,j-2,j,j,j-2,j+1)
    }
  }
  function plant(scene){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(faces)
    g.computeVertexNormals()
    const canopy=new T.Mesh(g,new T.MeshLambertMaterial({
      map:sprig(),alphaTest:.33,vertexColors:true,side:T.DoubleSide
    }))
    canopy.receiveShadow=true
    scene.add(canopy)
  }
  return {branch,plant}
}
