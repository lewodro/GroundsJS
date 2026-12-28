// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {hash4} from '../../src/hash.js'
import {swellNoise} from '../../src/surfaces/base.js'
import {instances,relief} from './relief.js'
import {sedge} from './thaw.js'

// Ellipsoids tumbled to different degrees, with a flatter underside.
export function pebble(j) {
  const shape=new T.IcosahedronGeometry(1,1)
  const p=shape.attributes.position,n=shape.attributes.normal
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const s=.928+.136*swellNoise(1.41*x+z,1.3*y+z,619+j)
    p.setXYZ(i,s*x,Math.max(-.55,y)*s,s*z)
    n.setXYZ(i,x,y,z)
  }
  return shape
}
export function cartTrack(land,uniforms){
  const group=new T.Group(),stones=[[],[],[]],grass=[],sample={}
  const rock=relief(uniforms,0xffffff,{
    attributes:'uniform float wet,wear;',
    vertex:`
      vec2 uv=(p.xz-vec2(mid,0.))/vec2(4.8,3.2)+.5;
      float rut=texture2D(hills,uv).g;
      vec3 load=pressureAt(p.xz);
      p.y+=depth*(.33*load.g-load.r)-.035*wear*rut;
      tint*=1.-.42*wet;
    `,
    fragment:`
      col*=.83+.24*fleck+.16*dapple;
      col+=wet*vec3(.28,.331,.363)*pow(max(0.,dot(reflect(-v,n),sun)),47.);
    `
  })
  for(let i=0;i<12243;i++){
    const [u,v,w,r]=hash4(i,812,640)
    const x=3.62*(u-.5),z=v*2.18-1.534
    const {y,rut,shoulder}=land.sample(x,z,sample)
    const patch=swellNoise(3.71*x,7.1*z,947)
    if(z< -1.11&&patch>r*.79){
      const size=.017+.224*w**3
      grass.push([x,y-.012,z,size,size*(.71+.28*v),size,.35*u,11*r,.28*v,i%2?0xa38d4b:0x757532])
    } else if((Math.abs(x)>.626||Math.abs(z+.464)>.267)&&r<.057+.47*patch+.61*shoulder-.19*rut){
      const size=(.0019+.012*w**5)*(.71+.35*patch+.822*shoulder)
      stones[i%3].push([x,y+.091*size,z,size*1.38,size*.77,size,.55*u,9*v,.42*w,
        [0x77604e,0x514035,0x998468,0x615856,0x9b7856][i%5]])
    }
  }
  for(const [j,list] of stones.entries())instances(group,pebble(j),rock,list)
  instances(group,sedge(),relief(uniforms,0xffffff),grass)
  return group
}
