// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three'
import { hash4 } from '../src/hash.js'
import { swellNoise } from '../src/surfaces/base.js'

// Use the same gaps for long-term shelter and the present low sun.
// Scatter leaf sprays above the bed along the light vector. They only
// contribute to the shadow pass, so a far camera can look through them.
export function canopy(scene, sun, seed, dense=false) {
  const shade=(x,z)=>swellNoise(.84*x+.39*z,.77*z,seed+65)
  const pos=[]
  for(let i=-16;i<16;i++) for(let j=-16;j<16;j++){
    const [a,b,c,d]=hash4(i,j,seed)
    const x=(i+a)*.42, z=(j+b)*.42
    if(shade(x,z)<(dense ? .23+.36*c:.31+.39*c)) continue
    for(let k=0;k<32;k++){
      const [u,v,w,t]=hash4(i,j,seed+81+k)
      const reach=.45*Math.sqrt(u)
      const angle=v*Math.PI*2
      const X=x+reach*Math.cos(angle), Z=z+reach*Math.sin(angle)
      const length=(.055+.093*w)*(dense ? 1.43:1)
      const dx=length*Math.cos(angle+t), dz=length*Math.sin(angle+t)
      const y=.18*d
      pos.push(X-dx,y,Z-dz, X+.48*dz,y+.035,Z-.48*dx, X+dx,y,Z+dz,
        X-dx,y,Z-dz, X+dx,y,Z+dz, X-.48*dz,y+.016,Z+.48*dx)
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(pos,3))
  const mesh=new Mesh(geo,new MeshBasicMaterial({side:DoubleSide,colorWrite:false,depthWrite:false}))
  mesh.position.copy(sun.position).setLength(Math.min(7,sun.position.length()*.7))
  mesh.castShadow=true
  scene.add(mesh)
  return (x,z)=>.26+.73*shade(x,z)
}
