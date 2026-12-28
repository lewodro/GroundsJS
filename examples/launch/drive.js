// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import {Quaternion, Vector3} from 'three'
import {profile} from './field.js'
import {radius, fps,roadZ,wrap,groundAt,collect} from '../../tools/story.mjs'

export function drive(field) {
  const ball={x:0,z:roadZ(0)+.216,lift:0,r:radius}, marks=[], spin=new Quaternion()
  const shot={name:'play',surface:'forestFloor',id:13,depth:.023,from:0,frames:360}
  const terrain=field??profile(shot), rolling=[], coating=[.18,.119,.09,.147]
  const keys=new Set(), path=[], pointer={x:0,z:0}
  let clock=0, distance=0, shoe=0, paw=0, groove=0, vx=0,vz=0
  function update(dt) {
    const x=pointer.x+Number(keys.has('d'))-Number(keys.has('a'))
    const z=pointer.z+Number(keys.has('s'))-Number(keys.has('w'))
    const gain=1.96/Math.max(1,Math.hypot(x,z))
    const damp=1-Math.exp(-dt*7)
    vx+=(gain*x-vx)*damp
    vz+=(gain*z-vz)*damp
    // Left and right follow the road. Up and down cross between beds.
    const dx=vx*dt,centre=roadZ(ball.x+dx)
    const lane=Math.max(-.53,Math.min(.53,ball.z-roadZ(ball.x)+vz*dt))
    const dz=lane+centre-ball.z
    const blocked=lane*Math.sign(z)>=.53
    if(blocked) vz=0
    const length=Math.hypot(dx,dz)
    clock+=dt
    if(length>.00001) {
      const y=terrain.at(ball.x,ball.z)
      const normal=new Vector3().fromArray(terrain.normal(ball.x+dx*.5,ball.z+dz*.5))
      ball.x+=dx
      ball.z+=dz
      collect(coating,groundAt(ball.x,ball.z),length)
      const delta=new Vector3(dx,terrain.at(ball.x,ball.z)-y,dz)
      spin.premultiply(new Quaternion().setFromAxisAngle(normal.cross(delta).normalize(),delta.length()/radius)).normalize()
      distance+=length
      while(groove<distance) {
        const u=(distance-groove)/length
        rolling.push({x:ball.x-u*dx,z:ball.z-u*dz,frame:clock*fps,side:1,yaw:0,kind:'roll',size:.42,force:.24})
        if(rolling.length>240) rolling.shift()
        groove+=.024
      }
      path.push({x:ball.x,z:ball.z,distance,yaw:Math.atan2(dz,dx)})
      while(path.length>1&&distance-path[0].distance>1.79) path.shift()
      const follow=(kind,lag,side,offset)=>{
        const at=distance-lag, j=path.findIndex(a=>a.distance>=at)
        const p=path[j], a=path[Math.max(0,j-1)]
        const t=j?(at-a.distance)/(p.distance-a.distance):1
        const x=a.x+(p.x-a.x)*t-offset*Math.sin(p.yaw)
        const step=a.z+(p.z-a.z)*t+offset*Math.cos(p.yaw)
        const centre=roadZ(x),edge=kind==='shoe'?.44:.551
        const z=centre+Math.max(-edge,Math.min(edge,step-centre))
        marks.push({kind,ground:groundAt(x,z),x,z,yaw:p.yaw,frame:clock*fps,side,force:1,size:1})
        if(marks.length>110) marks.shift()
      }
      if(distance>.55+shoe*.626) {
        const side=shoe++%2?-1:1
        follow('shoe',.55,side,.109*side)
      }
      if(distance>.32+paw*.206) {
        const side=paw++%2?1:-1
        follow('paw',.32,side,.215+.051*side)
      }
    }
    const lap=ball.x-wrap(ball.x)
    if(lap) {
      ball.x-=lap
      for(const trail of [marks,path,rolling]) for(const m of trail) m.x-=lap
    }
    const last=marks.at(-1)
    return {shot,marks,rolling,ball,spin,coating,t:clock,s:clock,frame:clock*fps,
      active:!!(x||z&&!blocked||Math.hypot(vx,vz)>.002||last&&clock*fps-last.frame<50)}
  }
  return {keys,pointer,update}
}
