// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { BoxGeometry } from 'three'
import { buildPath } from '../src/paths/index.js'

// Read the rendered triangles directly so scattered fragments and walking
// share the mesh even where the continuous profile dips between vertices.
export function meshHeight(mesh, cell) {
  const count = Math.ceil(60 / cell)
  const { attributes, index } = mesh.geometry
  const y = k => attributes.position.getY(index.getX(k))
  return (x,z) => {
    const u = Math.min(count, Math.max(0,(x+30)*count/60))
    const v = Math.min(count, Math.max(0,(z+30)*count/60))
    const i = Math.min(count-1, Math.floor(u)), j = Math.min(count-1, Math.floor(v))
    const k = (j*count+i)*6, a = u-i, b = v-j
    return y(k)*(1-Math.max(a,b))+y(k+2)*Math.min(a,b)+y(k+(a>b?5:1))*Math.abs(a-b)
  }
}

export function crossing(scene,id,at,put,random) {
  if (id===4) {
    const path = buildPath('stepping',[[0,6],[0,3]],{width:.81,spacing:.56},at)
    scene.add(path.group)
    const faces = path.plan.surfaces
    return (x,z)=>{
      const y = at(x,z)
      if(Math.abs(x)>1 || z<2 || z>7) return y
      for(let i=0;i<faces.length;i++){
        const p=faces[i].points, a=p[0], b=p[1], c=p[2]
        const bx=b.x-a.x, bz=b.z-a.z, cx=c.x-a.x, cz=c.z-a.z
        const det=bx*cz-bz*cx
        const u=((x-a.x)*cz-(z-a.z)*cx)/det, v=((z-a.z)*bx-(x-a.x)*bz)/det
        if(u>=0 && v>=0 && u+v<=1) return Math.max(y,a.y+u*(b.y-a.y)+v*(c.y-a.y))
      }
      return y
    }
  }
  if(id!==3) return at
  const steps=[]
  for(let i=0;i<8;i++){
    const z=8.5-i*.52, y=at(0,z)+.1, w=1.22+random()*.18
    const timber=i<4
    if(timber) {
      put(0,0,y-.12,z-.04,w,.24,.44,0x806c54)
      put(7+i,0,y-.094,z+.21,w+.24,.21,.098,0x88705a,.024*Math.sin(i*7+1),.012*Math.sin(2*i))
      // Short splinters collect against the back of the tread.
      for(let j=0;j<52;j++){
        const u=(random()-.5)*w
        put(1,u,y-.019*Math.exp(-18*(u/w)**2),z-.19+random()*.09,
          .002,.04+random()*.13,.002,0xb29972,random()*.67,1.56)
      }
      for(const side of [-1,1]){
        put(1,side*(w*.42+random()*.065),y-.09,z+.28,.035,.29,.034,0x493729,0,random()*.14)
      }
    } else {
      const split=(random()-.5)*.52
      for(const side of [-1,1]){
        const edge=side*(w*.5+.09*random())
        put(0,(split+edge)/2,y-.14,z,Math.abs(edge-split)-.012,.28,.51,0x887d68,random()*.054-.027)
      }
    }
    // Debris gathers behind each riser and in the two quieter corners.
    for(let k=0;k<200;k++){
      const side=random()<.5?-1:1
      const x=side*w*.5*(1-random()**3)
      const r=.004+.035*random()**3
      put(2,x,y-.02*Math.exp(-18*(x/w)**2),z-.21+random()**2*.32,r,r*.44,r*.78,
        random()<.47?0x483524:0x938265,random()*6)
    }
    steps.push({z,y,w})
  }
  for(const {z,y,w} of steps){
    const windward=Math.sin(z*3)>0?1:-1
    for(let i=0;i<60;i++){
      const side=i%2?1:-1
      const x=side*w*(.48-.18*random()**3), r=.012+.036*random()
      const v=z-.195+random()**2*.28
      put(2,x,y-.009,v,r,r*.49,r*.81,random()<.47?0x52572a:0x646035,random()*6)
    }
    for(let i=0;i<38;i++){
      const side=random()<.78?windward:-windward
      const x=side*w*(.46-.31*random()**2)
      const back=random()**2
      const size=.029+.036*random()
      const rest=y-.02*Math.exp(-18*(x/w)**2)
      put(5,x,rest+.012*(1-back),z-.202+back*.34,size*.48,size*.47,size,
        random()<.45?0x71381d:0xab692f,random()*6.28,(random()-.5)*.51)
    }
  }
  return (x,z)=>{
    const y=at(x,z)
    for(let i=0;i<steps.length;i++){
      const s=steps[i]
      if(Math.abs(x)<s.w*.5 && Math.abs(z-s.z)<.26) return Math.max(y,s.y-.02*Math.exp(-18*(x/s.w)**2))
    }
    return y
  }
}

// Keep shared corner samples coincident across the independent box faces.
export function wornTread(seed=0) {
  const shape=new BoxGeometry(1,1,1,64,16,8)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const edge=Math.max(0,(Math.abs(z)-.31)/.19)
    const end=Math.max(0,(Math.abs(x)-.41)/.09)
    const top=Math.max(0,y*2)
    const centre=x+.086*Math.sin(seed*5)
    const wear=Math.exp(-18*centre*centre)*(.094+.053*Math.sin(seed*4))
    const split=seed ? Math.exp(-((y*16+1+seed*.57+.45*Math.sin(x*6+seed))**2)*1.6)
      *Math.max(0,Math.sin(seed+4*x)) : 0
    const chip=.065+.05*Math.sin(53*x+14*z+seed*3)+.032*Math.sin(83*x+seed)
    // Timber splits down from a knot, stone spalls in angular flakes.
    const fault=seed?.28*Math.sin(seed*5):-.21
    const nick=Math.max(0,1-Math.abs(x-fault+.043*y)/(seed?.045:.107))
    const bite=nick*top*edge
    const shoulder=end*top*(.091+.078*Math.sin(41*z+seed))
    const check=seed?Math.max(0,1-Math.abs(y+.17-.038*Math.sin(10*x+seed))*26):0
    const track=seed?check*Math.max(0,1-Math.abs(x+.21*seed-.55)*2):0
    p.setXYZ(i,x*(1-.056*end*top-.092*shoulder),
      y-top*(wear+edge*chip+shoulder)-.146*bite,
      z*(1-.37*split-.13*end-.82*edge*top*chip-.31*bite-.23*track)+.024*Math.sin(8*x+seed))

  }
  shape.computeVertexNormals()
  return shape
}

// Unit board scaled at placement to 1540 × 80 × 145 mm. Pull the
// upper corners back 4 mm and wear two shallow walking channels.
export function deckBoard(split=.19,severity=1){
  const geo=new BoxGeometry(1,1,1,16,2,4)
  const p=geo.attributes.position, uv=geo.attributes.uv
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const edge=Math.abs(z)>.49
    const top=y>.49
    const along=Math.abs(z)===.25?Math.sign(z)*.451:z
    const check=severity*Math.max(0,1-15*Math.abs(x+.31*z-split))
    const roll=top && edge?.049+.092*check:0
    const tread=Math.exp(-((Math.abs(x)-.129)**2)*180)
    const rise=top?y-roll-.031*tread:y===0?.37:y
    p.setXYZ(i,x,rise,along*(top && edge?1-.067*check:1))
    if(geo.attributes.normal.getY(i)>.9) uv.setY(i,.5-along)
  }
  geo.computeVertexNormals()
  return geo
}

// Unit kerb with a chipped arris and a recessed mortar bed at each end.
export function kerb(){
  const geo=new BoxGeometry(1,1,1,4,3,16)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const uv=geo.attributes.uv, normal=geo.attributes.normal
    if(Math.abs(normal.getY(i))>.9) uv.setY(i,uv.getY(i)*5)
    if(Math.abs(normal.getX(i))>.9) uv.setX(i,uv.getX(i)*3)
    const edge=Math.abs(x)>.49, end=Math.abs(z)>.49
    const chip=Math.exp(-((z+.19*x-.14)**2)*315)
    const bevel=(edge?.052+.095*chip:0)+(end?.064:0)
    const rise=y>.49?y-bevel:y>0?.36:y
    p.setXYZ(i,x*(y>.49?.93-.07*chip:1),rise,z*(y>.49?.98:1))
  }
  geo.computeVertexNormals()
  return geo
}
