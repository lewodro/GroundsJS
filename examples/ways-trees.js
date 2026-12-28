// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Polar branches start on the bent centreline of their parent.
export function tree(put, random, x, y, z, radius, height, season) {
  const autumn=season===2 && random()<.44
  function limb(x,y,z,angle,tilt,length,r,depth) {
    const run = Math.sin(tilt)*length
    const dx = Math.cos(angle)*run, dz = -Math.sin(angle)*run, dy = Math.cos(tilt)*length
    // Heavy limbs change direction at their fork. Both child sockets
    // use the actual joint, so thinning never detaches a lateral.
    const bent=season===5 && depth>=2 && r>.024
    if(!bent) put(1,x+dx/2,y+dy/2,z+dz/2,r,length+r*.44,r,0x443831,angle,-tilt)
    const fork=depth ? .55+random()*.38 : 1
    let hx=dx*fork, hy=dy*fork, hz=dz*fork
    if(bent){
      const offset=length*.092*Math.sin(angle*7+z)
      hx+=offset*Math.sin(angle)
      hz+=offset*Math.cos(angle)
      hy-=length*.085
      function chord(u,v,w,A,B,C,width){
        put(u===0 && depth===3?9:1,x+(u+A)*.5,y+(v+B)*.5,z+(w+C)*.5,width,
          Math.hypot(A-u,B-v,C-w)+width*.66,width,0x443831,
          Math.atan2(w-C,A-u),-Math.atan2(Math.hypot(A-u,C-w),B-v))
      }
      chord(0,0,0,hx,hy,hz,r)
      chord(hx,hy,hz,dx,dy,dz,r*.79)
    }
    if (!depth) {
      if(season===5){
        if(Math.sin(angle*74+length*19)>-.72){
          const span=.29+.58*length+.12*Math.sin(angle*7)
          put(7,x+dx,y+dy,z+dz,span,span,span,0x42352f,angle+.33*Math.sin(angle*9),-tilt*.83,.32*Math.cos(angle*13))
        }
        return
      }
      const span=(season===2?3.12:.85)+length*1.28
      const colour=autumn?(random()<.63?0xa35b24:0xd19c39):season===3?0x967944:random()<.37?0x92a644:0x586f32
      for(let i=0;i<2;i++) put(4,x+dx,y+dy,z+dz,span,span,1,colour,angle+i*1.57,random()*2)
      return
    }
    limb(x+dx,y+dy,z+dz,angle+random()-.5,tilt*.8+random()*.36,length*.78,r*.67,depth-1)
    limb(x+hx,y+hy,z+hz,angle+1.1+random()*4,tilt+(season===5?.27+.29*Math.sin(3*angle):.45),length*.61,r*.42,depth-1)
  }
  const turn=random()*6
  const sink=season===3?radius*.86:season===2?radius*.39:0
  const lean=(season===2?.049:.117)*Math.sin(1.7*x+z*.65+turn)
  const c=Math.cos(lean), s=Math.sin(lean)
  put(6,x,y-sink,z,radius,height+sink,radius,0x514539,turn,lean)
  const baseY=y-sink
  const baseX=x, baseZ=z
  let angle = turn
  const n = 6, rise = height/n
  for(let k=0;k<n;k++){
    const r=radius*(1.12-.16*k)
    angle+=2.4+random()
    // Rotate branch sockets with the trunk in local space before yaw.
    const t=(k+1)/n, axial=stemHeight(t)*(height+sink)
    const bend=stemOffset(t)*radius
    const offset=bend*c-axial*s
    x=baseX+Math.cos(turn)*offset
    z=baseZ-Math.sin(turn)*offset
    y=baseY+axial*c+bend*s
    if(k>0 && (season!==2 || k>1)) limb(x,y,z,angle,.45+random()*.86,rise*(season===2?1.38+random():.7+random()),r*.49,season===5?3:2)
  }
}

// A spray of twigs and individual leaves. Alpha testing also cuts the shadow.
export function spray(random) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  for(let i=0;i<36;i++){
    const a=random()*Math.PI*2, length=60+random()*163
    const u=Math.cos(a), v=Math.sin(a)
    ctx.strokeStyle='#49372a'
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.moveTo(256,256)
    ctx.lineTo(256+u*length,256+v*length)
    ctx.stroke()
    for(let j=0;j<42;j++){
      const d=length*(.32+.68*random()), spread=(random()-.5)*68
      const x=256+u*d-v*spread, y=256+v*d+u*spread
      const light=Math.floor(85+random()*157)
      ctx.fillStyle='rgb('+light+','+light+','+light+')'
      ctx.beginPath()
      ctx.ellipse(x,y,11,5,a+spread*.035,0,Math.PI*2)
      ctx.fill()
    }
  }
  return canvas
}

// A folded lamina. The central vein sits above the curled margins.
export function leafGeometry(T) {
  const shape=new T.BufferGeometry(), points=[], colours=[], indices=[]
  for(let i=0;i<=8;i++){
    const t=i/8, width=Math.sin(Math.PI*t)**.73*(i%2?.84:1)
    for(let j=-1;j<=1;j++){
      const bend=(t-.47)**2*1.35
      points.push(j*width+.16*t,bend+(j===0?.12:.03)+j*.12*t,2*t-1)
      const tone=(j===0?1.32:.67)+.18*Math.sin(t*21+j)
      colours.push(tone,tone*.96,tone*.89)
      const k=i*3+j+1
      if(i && j<1) indices.push(k-3,k,k+1,k-3,k+1,k-2)
    }
  }
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  return shape
}


function stemOffset(t) {
  return Math.sin(t*7)*.4+t*.81
}

function stemHeight(t){
  return t===0?-.14:t-.018-.045*Math.exp(-t*16)
}

export function trunk(T, rooted=false) {
  const geo=new T.CylinderGeometry(.13,1,1,rooted?112:24,rooted?48:32,true)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5
    const a=Math.atan2(p.getZ(i),p.getX(i))
    // Fold the collar into the stem so its ribs taper without a joint.
    const rib=Math.max(0,Math.sin(6*a+.8*Math.sin(3*a)+t*8))**3
    const foot=Math.exp(-t*15)*(rooted?.15+.29*rib:.14+.39*rib)
    const buried=rooted?Math.max(0,1-t*11):0
    const flare=1+foot+Math.exp(-t*18)*(.23+.15*Math.sin(a*5))-.47*buried*buried
    const knot=Math.exp(-((t-.29)**2)*460)*Math.max(0,Math.cos(a*3+2))**4
    const flute=.048*Math.sin(13*a+Math.sin(17*t))+.031*Math.sin(25*a+6*t)
    // Torn longitudinal seams deepen near the collar and fork with height.
    const phase=21*a+1.6*Math.sin(a*5+7*t)+.64*Math.sin(32*t+3*a)
    const split=rooted?.068*Math.max(0,Math.cos(phase))**4*Math.exp(-t*3):0
    const radius=(1+flute-split)*flare*(1+.079*Math.cos(a*7+t*4)+.065*Math.sin(19*a+t*31)+.23*knot+.14*Math.sin(Math.PI*t))
    p.setXYZ(i,p.getX(i)*radius+stemOffset(t),stemHeight(t),p.getZ(i)*radius)
  }
  geo.computeVertexNormals()
  return geo
}

// Tapered ribbons share a shaded base and bend away from the tuft.
export function tuft(T, laid=false) {
  const geo=new T.BufferGeometry(), vertices=[], tones=[], indices=[]
  for(let i=0;i<9;i++){
    const a=i*2.4, u=Math.cos(a), v=Math.sin(a)
    const length=.55+.45*Math.sin(i*37)**2
    for(let k=0;k<3;k++){
      const t=k*.5, bend=.12+t*t*(1.4-length), width=.063*(1-t)
      for(const side of [-1,1]){
        if(laid){
          const sweep=t*(.42+.58*length)
          const across=u*(.15+.57*sweep)+.21*Math.sin(i*17+t*3)
          vertices.push(across+side*width,Math.sin(t*2.65)*length-.08,v*.34+sweep)
        }
        else vertices.push(u*bend+side*v*width,t*length-.06,v*bend-side*u*width)
        const light=.19+t*.98
        tones.push(light,light,light*.87)
      }
      const n=i*6+k*2
      if(k<2) indices.push(n,n+1,n+2)
      if(!k) indices.push(n+1,n+3,n+2)
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// A small forked spray in the local frame of a terminal winter limb.
export function twigFan(T){
  const vertices=[]
  function stem(x,y,z,X,Y,Z,r,end=0){
    if(end){
      vertices.push(x-r,y,z,x+r,y,z,X-end,Y,Z, X-end,Y,Z,x+r,y,z,X+end,Y,Z,
        x,y,z-r,x,y,z+r,X,Y,Z-end, X,Y,Z-end,x,y,z+r,X,Y,Z+end)
      return
    }
    vertices.push(x-r,y,z,x+r,y,z,X,Y,Z,x,y,z-r,x,y,z+r,X,Y,Z)
  }
  for(let i=-1;i<=1;i++){
    const x=i*.41, y=1-.23*Math.abs(i), z=i*i*.23
    const bend=.087*Math.sin(i*8+1.6)
    stem(0,0,0,x*.47,y*.47,z*.47,.029,.021)
    stem(x*.47,y*.47,z*.47,x*.68+bend,y*.68,z*.68,.021,.014)
    stem(x*.68+bend,y*.68,z*.68,x,y,z,.014)
    stem(x*.47,y*.47,z*.47,x*.48+.21,y*.9,z-.17,.013)
    stem(x*.68+bend,y*.68,z*.68,x-.16,y+.07,z+.13,.012)
    const tip=x*.48+.21
    stem(tip,y*.9,z-.17,tip+.11,y*1.14,z-.23,.009)
    stem(tip,y*.9,z-.17,tip-.03,y*1.08,z-.34,.007)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.computeVertexNormals()
  return geo
}

// Arching fronds with paired pinnae. All fronds share a buried crown.
export function fern(T){
  const vertices=[], tones=[]
  function tip(a,b,c,light){
    vertices.push(...a,...b,...c)
    tones.push(.33,.32,.26,light*.74,light*.74,light*.53,light,light,.87*light)
  }
  for(let f=0;f<7;f++){
    const angle=f*2.4, u=Math.cos(angle), v=Math.sin(angle)
    const reach=.45+.075*f
    function point(t,w){
      const run=reach*t
      return [u*run-v*w,(1.27-reach*.54)*Math.sin(t*2.3)-.067+Math.abs(w)*.36,v*run+u*w]
    }
    for(let i=0;i<10;i++){
      const t=i*.1
      tip(point(t,-.017),point(t,.017),point(t+.15,0),.81)
      if(i<2)continue
      const span=.138*Math.sin(t*3.1)
      for(const side of [-1,1]){
        tip(point(t,0),point(t+.091,0),point(t+.11,side*span),.64+t*.55)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  geo.computeVertexNormals()
  return geo
}

// A lobed ivy blade folded around a raised midrib.
export function ivy(T){
  const outline=[[0,-.52],[-.61,-.77],[-.52,-.32],[-1,-.05],[-.45,.14],
    [0,1.08],[.45,.14],[1,-.05],[.52,-.32],[.61,-.77]]
  const points=[0,.18,0], colour=[1.32,1.26,.98], indices=[]
  outline.forEach(([x,z],i)=>{
    points.push(x,.12*z-.17*Math.abs(x),z)
    colour.push(.69,.78,.62)
    indices.push(0,i+1,1+(i+1)%outline.length)
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// A terminal spray in three dimensions. Every blade begins on a twig.
export function crownSpray(T,scale=1){
  const pos=[], colours=[], indices=[]
  function point(x,y,z,c){
    pos.push(x,y,z)
    colours.push(c,c*.96,c*.82)
  }
  for(let i=0;i<15;i++){
    const a=2.4*i, u=Math.cos(a), v=Math.sin(a)
    const reach=.26+.19*Math.sin(13*i)**2, rise=.31*Math.sin(i*17)
    const n=pos.length/3
    point(-.006*v,0,.006*u,.21)
    point(.006*v,0,-.006*u,.21)
    point(reach*u,rise,reach*v,.47)
    indices.push(n,n+1,n+2)
    for(let j=0;j<13;j++){
      const t=.28+.06*j, side=j%2?1:-1
      const x=u*reach*t,y=rise*t,z=v*reach*t
      const w=scale*(.047+.033*Math.sin(j*13+i)**2)
      const dx=w*(u-v*side),dz=w*(v+u*side),h=w*Math.sin(7*j+i)
      const k=pos.length/3, c=.54+.62*t
      point(x,y,z,.51)
      point(x+.52*dx,y+h*.5+.013,z+.52*dz,c)
      point(x+.41*dx-.28*dz,y+h*.5,z+.41*dz+.28*dx,c*.79)
      point(x+.41*dx+.28*dz,y+h*.5,z+.41*dz-.28*dx,c*.87)
      point(x+dx,y+h-.014,z+dz,c*1.14)
      indices.push(k,k+1,k+2,k,k+3,k+1,k+1,k+4,k+2,k+1,k+3,k+4)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
