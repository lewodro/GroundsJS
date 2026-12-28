// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {hash4} from '../../src/hash.js'
import {swellNoise} from '../../src/surfaces/base.js'

// Close dressing for the forest floor. All roots and fallen pieces are
// planted on the triangulated bed. Pressing uses the same load as the bed.
function batch(leaves=false) {
  const pos=[],colour=[],index=[],uv=[],tint=new T.Color()
  function point(x,y,z,hex,gain=1,across=2,along=0){
    const i=pos.length/3
    pos.push(x,y,z)
    tint.setHex(hex).multiplyScalar(gain)
    colour.push(tint.r,tint.g,tint.b)
    if(leaves)uv.push(across,along)
    return i
  }
  function quad(a,b,c,d){index.push(a,b,c,b,d,c)}
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colour,3))
    if(leaves)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(index)
    geo.computeVertexNormals()
    return geo
  }
  return {point,quad,finish,index}
}
const matte=()=>new T.MeshStandardMaterial({roughness:.93,vertexColors:true,side:T.DoubleSide})

// Veins follow the fold in each blade. Filter them out as their projected
// width falls below a pixel. Stalks and needles have an unused UV of (2,0).
function leafMaterial(){
  const mat=matte()
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 blade;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nblade=uv;')
    shader.fragmentShader='varying vec2 blade;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float side=abs(blade.x),w=max(.008,fwidth(blade.x));
      float rib=abs(fract(blade.y*6.2-side*.7-.29*side*side)-.5);
      float stem=(1.-smoothstep(.0,.04+w,side))*.036/(.018+w);
      float veins=(1.-smoothstep(.0,.094+.37*w,rib))*.16/(.16+w);
      float edge=smoothstep(.72,1.,side);
      if(side<1.5) diffuseColor.rgb*=.74+.67*stem+.33*veins+.29*blade.y-.28*edge;
    `)
  }
  return mat
}

// Paired, cupped blades, with a much darker foot. A tuft has a radius of
// about five millimetres. Random yaw and lean break up the silhouette.
function tuft(height) {
  const {point,index,quad,finish}=batch()
  for(let i=0;i<6;i++){
    const [u,v,w]=hash4(i,0,391)
    const a=2.4*i+u,dx=Math.cos(a),dz=Math.sin(a)
    const r=.0026*Math.sqrt(i/6),h=height*(.73+.43*w)
    const width=.00092+.00053*v
    const blade=(t,b,light)=>{
      const reach=r+(.0027+.0029*u)*t*t
      return point(dx*reach-b*dz*width,t*h-.00075,dz*reach+b*dx*width,0xffffff,light)
    }
    const p=blade(0,-.52,.17),q=blade(0,.52,.21),l=blade(.59,-1,.76),k=blade(.61,1,.87)
    quad(p,q,l,k)
    index.push(l,k,blade(1,.23,1.52))
    if(i%2===0)index.push(p,blade(.62,2.1,1.19),k)
  }
  return finish()
}
function carpet(group,at,cover,height) {
  const sites=[]
  for(let i=0;i<148000;i++){
    const [u,v,c,r]=hash4(i,12,712)
    const x=15.71+3.84*(u-.5),z=.53-2.03*v
    const mat=cover(x,z)
    if(mat<=c)continue
    const [a,b,d,f]=hash4(i,18,441)
    const clump=swellNoise(37*x-15*z,37*z+15*x,52)
    if(d>.4+.82*clump)continue
    const y=at(x,z),scale=.69+.81*b
    const tint=swellNoise(x*7,z*9,99)+.33*(f-.5)
    sites.push([x,y,z,scale,.65+.43*mat+.41*r,scale,
      tint<.34?0x324924:tint<.61?0x50622c:tint<.83?0x656e35:0x41593a,a])
  }
  const mesh=new T.InstancedMesh(tuft(height),matte(),sites.length)
  const pose=new T.Object3D(),colour=new T.Color()
  sites.forEach(([x,y,z,w,h,d,c,a],i)=>{
    pose.position.set(x,y,z)
    pose.rotation.set(.78*(w-1),a*6.283,.71*(h-1.11))
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    mesh.setMatrixAt(i,pose.matrix)
    mesh.setColorAt(i,colour.setHex(c))
  })
  mesh.name='Forest fronds'
  group.add(mesh)
}

function duff(geo,at,cover,boot) {
  const {point,quad}=geo
  for(let i=0;i<10900;i++){
    const [u,v,w,h]=hash4(i,6,467)
    const x=15.62+(u-.5)*4.91,z=.61-2.63*v
    const clump=swellNoise(x*8.6,z*6.3,136)
    if(boot(x,z)>.06||h>(.27+.96*clump)*(1.-.86*cover(x,z)))continue
    const [a,b,c,d]=hash4(i,2,663)
    const yaw=4.3*swellNoise(3*x,4*z,219)+6.28*a,dx=Math.cos(yaw),dz=Math.sin(yaw)
    const leaf=d<.069
    const length=leaf?.029+.051*w:.017+.057*w
    const width=leaf?length*(.167+.094*b):.00075+.00081*b
    const tint=leaf?[0x764421,0x56372a,0x8e6439,0x664627][i%4]:
      [0x815130,0x61442d,0x987345,0x664128,0x4f3726][i%5]
    const rows=leaf?8:3
    for(let j=0;j<=rows;j++){
      const t=j/rows,arch=Math.sin(Math.PI*t)
      const reach=(t-.5)*length
      for(let k=0;k<=(leaf?2:1);k++){
        const side=leaf?k-1:2*k-1
        const lobe=1.+.16*Math.cos(6.6*j+k*3.1+c*7.7)+.09*Math.sin(j*3.3+4*b)
        const offset=side*width*(leaf?.046+.96*arch*lobe:1.-.68*t*t)+arch*length*.067*(c-.5)
        const px=x+reach*dx-dz*offset,pz=z+reach*dz+dx*offset
        const lift=.00091+.00123*b+arch*(leaf?.0019:.00118)
          +(leaf?.0025*side*side+.003*(w-.54)*t+side*.0019*Math.sin(6*t+5*u):.00015)
        const tone=(.64+.72*c)*(leaf&&k===1?1.53:.63+.42*arch)
        const n=point(px,at(px,pz)+lift,pz,tint,tone,leaf?side:2,t)
        const stride=leaf?3:2
        if(k&&j)quad(n-stride-1,n-stride,n-1,n)
      }
    }
  }
}

// A root rises through the litter, then dives back into it. Fine flutes
// retain their angle along the branch, even where it crosses a bank.
function wood(geo,at,points,radius,seed){
  const {point,quad}=geo
  const path=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)))
  const root=radius>.014,sides=root?24:7,steps=Math.ceil(path.getLength()/(root?.011:.017))
  for(let j=0;j<=steps;j++){
    const t=j/steps,p=path.getPoint(t),d=path.getTangent(t)
    const r=radius*(1.-.77*t)*(.93+.147*Math.sin(16*t+seed)+.057*Math.cos(23*t))
    const bury=root?Math.max(0,1.-t*8.)**2:0
    const y=at(p.x,p.z)+r*(root?-.49+.81*Math.sin(t*5.2+.67)-1.12*bury:.63)
    for(let k=0;k<sides;k++){
      const theta=k*6.2831853/sides
      const groove=Math.sin(9*theta+1.6*t+.46*Math.sin(18*t+2*theta))
      const [a,b]=hash4(k,seed,223)
      const scale=r*(1.+.076*groove+.13*(a-.5)+.058*Math.cos(j*.8+k))
      const w=scale*Math.cos(theta)
      const tint=b>.74?0x806248:0x6b4732
      const gain=(.48+.85*a+.28*groove)*(.76+.31*Math.cos(.32*j+5*b))
      const n=point(p.x-d.z*w,y+scale*Math.sin(theta)*.84,p.z+d.x*w,tint,gain)
      if(j){
        const prev=k?n-1:n+sides-1
        quad(prev-sides,n-sides,prev,n)
      }
    }
  }
}

function sorrel(geo,at,x,z,seed){
  const {point,quad}=geo
  for(let i=0;i<4;i++){
    const [a,b,c,d]=hash4(i,seed,780)
    const yaw=a*6.283,dx=Math.cos(yaw),dz=Math.sin(yaw)
    const scale=.62+.52*c,length=.018+.043*d
    const start=at(x,z)-.003
    const height=scale*(.038+.026*b)
    for(let k=0;k<=5;k++){
      const t=k*.2
      const n=point(x+dx*length*t*t-dz*.00072,start+t*height,z+dz*length*t*t+dx*.00072,0x526330)
      point(x+dx*length*t*t+dz*.00072,start+t*height,z+dz*length*t*t-dx*.00072,0x526330)
      if(k)quad(n-2,n-1,n,n+1)
    }
    for(let l=0;l<3;l++){
      const angle=yaw+l*2.0944,u=Math.cos(angle),v=Math.sin(angle)
      const leaf=.021*scale
      for(let j=0;j<=5;j++)for(let k=-2;k<=2;k++){
        const t=j/5,across=k*.5
        const reach=t*leaf*(1.-.136*Math.cos(across*6.28))
        const side=across*leaf*.486*Math.sin(t*2.55)
        const y=start+height+leaf*(.23*t-.32*t*t+.132*Math.abs(across)+.33*(b-.5)*t)
        const n=point(x+dx*length+u*reach-v*side,y,z+dz*length+v*reach+u*side,
          i%2?0x406538:0x536e37,k===0?1.45:.97+.12*across,across,t)
        if(k>-2&&j)quad(n-6,n-5,n-1,n)
      }
    }
  }
}

export function undergrowth(at,cover,boot,height){
  const group=new T.Group(),bark=batch(),geo=batch(true)
  carpet(group,at,cover,height)
  duff(geo,at,cover,boot)
  wood(bark,at,[[14.28,-.85],[14.67,-.51],[14.96,-.41],[15.28,-.255],[15.61,-.32]],.054,12)
  wood(bark,at,[[14.77,-.47],[14.85,-.28],[14.99,-.21],[15.15,-.17]],.028,79)
  wood(bark,at,[[16.83,.64],[16.47,.43],[16.32,.27],[15.97,.236],[15.88,.18]],.044,90)
  for(let i=0;i<70;i++){
    const [a,b,c,d]=hash4(i,0,558)
    const x=15.64+(a-.5)*3.95,z=.41-1.82*b
    const dx=.28*Math.cos(6.28*d),dz=.28*Math.sin(6.28*d)
    if(Math.abs(z+.025)<.19||boot(x,z)>.03||boot(x+dx*.6,z+dz*.6)>.03)continue
    wood(bark,at,[[x,z],[x+.33*dx,z+.33*dz],[x+.68*dx+.023,z+.69*dz],[x+dx,z+dz]],.0022+.0042*c,i+112)
  }
  for(const [i,[x,z]] of [[14.83,-.2],[15.48,-.41],[15.95,-.276],[16.37,.19],[14.91,.355],[16.74,-.59]].entries())
    sorrel(geo,at,x,z,i+271)
  const roots=new T.Mesh(bark.finish(),matte())
  roots.name='Exposed bark'
  group.add(roots)
  const mesh=new T.Mesh(geo.finish(),leafMaterial())
  mesh.name='Woodland litter and sorrel'
  group.add(mesh)
  return group
}
