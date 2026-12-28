// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {hash4} from '../../src/hash.js'
import {swellNoise} from '../../src/surfaces/base.js'

// A single, non-tiling patch of sorted sediment for each close view.
// Red is the cap height, green the stone fraction, blue mineral tone and
// alpha contact occlusion. The same caps displace the bed and catch light.
export const sedimentSize=[3.2,2.4]
export const capHeight=.024
export function sediment(seed,width=1536,contacts=[]) {
  const height=width*3/4,scale=width/sedimentSize[0]
  const data=new Uint8Array(width*height*4)
  function deposit(x,z,r,stone,shape,tone,turn) {
    const ca=Math.cos(turn),sa=Math.sin(turn)
    const minor=.52+.43*shape,rough=stone?.095:.186
    const h=(stone?.67:.51)*r*(.73+.54*shape)/capHeight
    x*=scale; z*=scale; r*=scale
    const bound=1.69*r+1
    const x0=Math.max(0,Math.floor(x-bound)),x1=Math.min(width-1,Math.ceil(x+bound))
    const z0=Math.max(0,Math.floor(z-bound)),z1=Math.min(height-1,Math.ceil(z+bound))
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const dx=(i+.5-x)/r,dz=(j+.5-z)/r
      const u=dx*ca+dz*sa,v=(dz*ca-dx*sa)/minor
      const d=u*u+v*v
      if(d>3.1)continue
      const k=(j*width+i)*4
      const ambient=Math.max(0,1.13-.44*d)
      data[k+3]=Math.max(data[k+3],Math.min(255,255*ambient))
      const q=1-d+rough*(Math.sin(4*u-2*v+turn)+.7*Math.sin(6*v+2*u))
      if(q<=0)continue
      const y=Math.min(1,h*(stone?Math.sqrt(q):Math.min(1,q)*(.94+.16*u-.14*v)))
      if(y*255<=data[k])continue
      data[k]=Math.round(255*y)
      data[k+1]=stone?255:0
      data[k+2]=Math.round(255*tone)
    }
  }
  // Friable lumps shed satellites. Small grains gather between the larger
  // exposed faces. No cell centres or repeated borders survive in the field.
  for(let i=0;i<26700;i++){
    const [a,b,c,d]=hash4(i,0,seed),[e,f,g,h]=hash4(i,1,seed)
    const x=a*3.2,z=b*2.4
    const patch=swellNoise(3.7*x-2.1*z,3.8*z+x,seed+7)
    if(d>.14+.95*patch)continue
    // Large pebbles collect outside the walked line. Keep the smaller
    // crumbs in it so they can be pressed into the sole and pad marks.
    const path=contacts.some(({u,v,sx,sz})=>((x-u)/sx)**2+((z-v)/sz)**2<1)
    const stone=e<.155&&!path
    const r=(.0023+.019*c**5)*(.53+.82*patch)*(path?.57:stone?1.014:1)
    deposit(x,z,r,stone,f,g,6.283*h)
    if(stone||r<.0055)continue
    for(let j=0;j<7;j++){
      const [u,v,w,t]=hash4(i,j+2,seed)
      const reach=r*(.53+1.97*v*v),angle=u*6.283
      deposit(x+Math.cos(angle)*reach,z+Math.sin(angle)*reach,
        r*(.19+.44*w),false,t,g*.6+.4*v,angle)
    }
  }
  const map=new T.DataTexture(data,width,height)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
