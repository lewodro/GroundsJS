// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Rings twist about a displaced spine, returning to the training wire.
export function stock(T, forked=false){
  const geo=new T.CylinderGeometry(.63,1,1,13,16)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5, x=p.getX(i), z=p.getZ(i)
    const a=Math.atan2(z,x)+t*3
    const node=forked?.43:.72
    const knot=Math.exp(-((t-node)**2)*96)
    const scar=Math.max(0,Math.cos(a*3+1.6))**6*Math.exp(-((t-.58)**2)*85)
    const r=1+.47*scar+.14*Math.sin(a*5)+.086*Math.cos(a*8)+.57*knot+.46*t**8
    p.setXYZ(i,r*x+Math.sin(t*Math.PI)*(forked?1.32:1.75*Math.cos(t*Math.PI)),p.getY(i),r*z+.74*Math.sin(t*Math.PI*(forked?2:3)))
  }
  geo.computeVertexNormals()
  return geo
}

export function blade(T,young=false){
  // The petiole supports a cupped inner blade. Lobes roll down past
  // the outer branching veins, especially on older leaves.
  const geo=new T.BufferGeometry(), points=[0,0,0], uv=[.5,.5], faces=[]
  const n=40
  for(let ring=0;ring<2;ring++){
    const t=ring?1:.56
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n, u=Math.cos(a), v=Math.sin(a)
      const lobe=young?-Math.sin(3*a):Math.sin(5*a)
      const rim=.71+.19*lobe+(ring?.052*Math.cos(17*a):0)
      const x=u*rim*(young?.81:1), y=v*rim
      const tip=y+.34+(y<0?.12*Math.exp(-32*x*x):0)
      const fold=(young?.48:.23)*Math.abs(x)+.058*lobe
      const z=fold*t+(ring?-.15*tip*tip+.045*Math.sin(a*7):.066)
      points.push(t*x,t*tip,z)
      uv.push(.5+.5*t*x,.5+.5*t*tip)
      const j=i+1,k=(i+1)%n+1
      if(!ring) faces.push(0,j,k)
      else faces.push(j,j+n,k+n,j,k+n,k)
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

// Shoots grow off the two arms. The tendril curls back toward the wire.
export function shoots(put,cane,rand,x,y,z,bend,vigour,link=cane){
  for(const side of [-1,1]){
    let u=bend,v=.72,w=side*.44
    for(let i=0;i<6;i++){
      const X=u-Math.sign(x)*(.035+.05*rand()), Y=v+.04+.111*vigour, Z=w+.09*(rand()-.5)
      cane(u,v,w,X,Y,Z,.006)
      u=X; v=Y; w=Z
      const size=.054+.075*rand()
      const dx=.058*Math.cos(i*2.4), dz=.058*Math.sin(i*2.4)
      link(u,v,w,u+dx,v+.032,w+dz,.0037)
      put(i>=4?11:8,x+u+dx,y+v+.032,z+w+dz,size,size,size,rand()<.4?0x99a638:0x68852c,side*1.12+rand()*.83,i*2.4,.5-rand())
    }
    const phase=3*w+u*7, turns=8+4*vigour
    for(let i=1;i<=12;i++){
      const t=i/12, a=phase+turns*t, curl=.024*(1-.64*t)
      const X=u-(.017-.011*t)*Math.sign(x)
      const Y=v+curl*Math.sin(a)-.009*t*t
      const Z=w+curl*Math.cos(a)-side*.004*t
      cane(u,v,w,X,Y,Z,.0026-.0015*t)
      u=X; v=Y; w=Z
    }
    if(rand()<.25-.17*vigour) continue
    const count=24+Math.floor(rand()*18), lean=(rand()-.5)*.069
    cane(bend,.72,side*.44,bend+lean,.68-.005*count,side*.44,.004)
    for(let j=0;j<count;j++){
      const t=j/count,a=j*2.4,r=(.029+.014*rand())*(1-.82*t)
      const berry=(.009+.011*rand())*(1-.18*t)
      const bloom=rand()+.32*(vigour-.5)-.14*t
      const u=bend+lean*t+r*Math.cos(a), h=.676-.005*j, w=side*.44+r*Math.sin(a)
      const attach=(.72-h-.018)/(.04+.005*count)
      const stem=j<6?cane:link
      stem(bend+lean*attach,h+.018,side*.44,u,h,w,.0014)
      put(9,x+u,y+h,z+w,
        berry,berry*1.14,berry,bloom<.14?0x422335:bloom<.45?0x35263f:bloom<.72?0x574664:0x796681)
    }
  }
}

// Secondary shoots alternate along the trained arm. Each leaf has a
// petiole, with younger, smaller blades towards the growing point.
export function canopy(put,cane,rand,x,y,z,bend,vigour,link=cane){
  for(let n=-3;n<=3;n++){
    if(rand()>.56+vigour*.56)continue
    let w=n*.137,u=bend*Math.abs(w)/.44,v=armHeight(Math.abs(w)/.44,bend,Math.sign(w))
    const tilt=(rand()-.5)*.11, drift=(rand()-.5)*.058
    const count=Math.floor(5+vigour*4+rand()*3)
    for(let i=0;i<count;i++){
      const X=u+tilt+.026*Math.sin(i),Y=v+.068+.048*rand(),Z=w+drift
      cane(u,v,w,X,Y,Z,.006-.003*i/count)
      u=X; v=Y; w=Z
      const angle=n*2.4+i*2.93+rand()*.45
      const a=.104*Math.cos(angle), b=.104*Math.sin(angle)
      // Two tapered chords share a node and terminate on blade vertex zero.
      const mid=v+.036+.009*Math.sin(angle)
      cane(u,v,w,u+a*.46,mid,w+b*.46,.0041)
      link(u+a*.46,mid,w+b*.46,u+a,v+.026,w+b,.0032)
      const size=(.083+.072*rand())*(1-.45*(i/count)**3)
      put(i>count-3?11:8,x+u+a,y+v+.026,z+w+b,size,size,size,
        i>count-3?0xa9b54b:rand()<.52?0x546d2e:0x788d30,angle,rand()*3,.48+rand())
    }
  }
}

// Both new shoots and old wood follow the same bent arm.
export function armHeight(t,bend,side){
  return .68+.04*t+Math.sin(Math.PI*t)*(.041+.42*bend*side)
}

// A whole secondary shoot is one instance in the outer rows. The folded
// blades shade each other without alpha-tested planes or a texture lookup.
export function rowShoot(T){
  const pos=[], colours=[], indices=[]
  function vertex(x,y,z,tone){
    pos.push(x,y,z)
    colours.push(tone,tone,tone*.85)
  }
  for(let i=0;i<13;i++){
    const t=i/13, a=i*2.4, u=Math.cos(a), v=Math.sin(a)
    const w=.155*(1-.38*t), h=t*.91
    const n=pos.length/3, light=.47+.74*t
    vertex(0,h,0,.39)
    vertex(u*w,h+.045,v*w,light)
    vertex((u-v)*w,h+.09,(v+u)*w,light*.87)
    vertex((u+v)*w,h-.018,(v-u)*w,light*.74)
    vertex(2.1*u*w,h-.055,v*w*2.1,light*1.14)
    indices.push(n,n+1,n+2,n,n+3,n+1,n+1,n+4,n+2,n+1,n+3,n+4)
    vertex(-.012,h,0,.34)
    vertex(.012,h,0,.34)
    vertex(0,h+.14,0,.5)
    indices.push(n+5,n+6,n+7)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// A split corner runs down from the sawn head. Keep the centreline
// fixed at both wire ties, including on leaning posts.
export function stake(T){
  const geo=new T.BoxGeometry(1,1,1,4,10,4)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    const split=Math.max(0,x+z-.58)*Math.max(0,5*y-1.5)
    const taper=1-.09*y+.034*Math.sin(24*y+z)
    p.setXYZ(i,x*taper-split*.43,y-.054*split+.012*x,z*taper-split*.36)
  }
  geo.computeVertexNormals()
  return geo
}
