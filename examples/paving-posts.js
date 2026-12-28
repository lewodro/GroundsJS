// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { LatheGeometry, MeshStandardMaterial, InstancedMesh, Vector2, Matrix4, Color } from 'three'
import { hash4 } from '../src/hash.js'

// Low cast guards on the footway. Leave the lowered crossing open.
export function footwayPosts(ground, surface) {
  const yellow=surface==='yellow'
  const crossing=surface==='zebraCrossing'
  const profile=[[.101,-.025],[.101,.021],[.085,.027],[.084,.069],
    [.075,.079],[.063,.118],[.05,.636],[.062,.653],[.062,.676],
    [.052,.682],[.052,.725],[.075,.733],[.075,.749],[.057,.756],
    [.049,.786],[.035,.801],[0,.81]]
  const iron=new LatheGeometry(profile.map(([r,y])=>new Vector2(r,y)),24)
  const posts=new InstancedMesh(iron,new MeshStandardMaterial({roughness:.52,metalness:.46}),32)
  const matrix=new Matrix4(), color=new Color()
  let count=0
  for(const sign of yellow ? [1] : [-1,1]) {
    for(let i=-6;i<=6;i++) {
      const [a,b,c]=hash4(i,sign,983)
      const z=2.65*i+.088*(a-.5)
      if(crossing ? Math.abs(z)<3 : !yellow && Math.abs(z+7.13)<1.9) continue
      const x=sign*(yellow ? .854 : crossing ? 4.65 : 5.03+.036*sign*Math.sin(z*.49))
      const y=ground.at(x,z)
      if(y==null) continue
      matrix.makeRotationZ(.038*(c-.5)).setPosition(x,y,z)
      posts.setMatrixAt(count,matrix)
      posts.setColorAt(count,color.setHex(0x413e39).multiplyScalar(.69+.72*b))
      count++
    }
  }
  posts.count=count
  posts.castShadow=posts.receiveShadow=true
  ground.group.add(posts)
  return posts
}
