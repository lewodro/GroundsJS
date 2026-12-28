// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { keyOffset } from '../src/surfaces/masonry.js'
import { seamGrowth } from '../src/stone-seams.js'
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, DoubleSide } from 'three'
import { groundPresets } from '../src/presets.js'
import { transition } from '../src/transition.js'
import { hash4 } from '../src/hash.js'
import { smooth, swellNoise } from '../src/surfaces/base.js'

// A narrow maintenance path. Dirt spills over the cut ends on the
// downhill side. Keep the centre clear where the path is walked.
export function keyedPath(surface) {
  const edge=(x,z)=>1.54-Math.abs(x)+.046*Math.sin(z*1.1)
  const mask=transition(edge,{width:.22,ragged:.31,spill:.14})
  const cut=mask.cut
  mask.cut=(x,z)=>cut(x,z)+smooth(.09,1.34,-edge(x,z))*(.12+.32*swellNoise(x,z*.87,387))
  return {layers:[{surface},{surface:groundPresets.gardenPath.layers[1].surface,mask}]}
}

export function slabRoad() {
  const edge = (x,z) => 1.94 - Math.abs(x) + 0.29 * (swellNoise(x,z*.7,39)-.5)
  const mask = transition(edge, {width:.31, ragged:.35, spill:.19})
  const cut = mask.cut
  mask.cut = (x,z) => cut(x,z) + smooth(.02,1.8,-edge(x,z))*(.21+.53*swellNoise(x*.76,z*.62,10))
  const road = groundPresets.abandonedSlabRoad
  return {
    layers:[...road.layers, { surface:groundPresets.gardenPath.layers[1].surface, mask }],
    weather:{...road.weather, moss:.43, weeds:.56, litter:.32}
  }
}

// Each rosette shares one root and bends down under the weight of the leaf.
export function bankPlants(ground, size, quality, path=false, eyeZ=Infinity) {
  const pos=[], colours=[], indices=[]
  const density=path ? .48 : 1
  const count=Math.ceil(density*(quality==='high'?3400:1050)*size[1]/24)
  // A root in a long panel joint seeds several neighbours. Each
  // daughter stays in the same slit, with smaller leaves at the ends.
  const spread=path ? 0 : Math.ceil(size[1]*3.6)
  for(let i=0;i<count+spread*9;i++){
    const [u,v,w,t]=hash4(i,0,45)
    // Long joints collect washed soil. Let small colonies spread
    // sideways at the corners, keeping wheel-polished faces clear.
    const colony=i>=count, cluster=Math.floor((i-count)/9)
    const joint=colony || (!path && i%5===0), across=joint && !colony && i%3===0
    const sign=i%2 ? 1 : -1
    let x=sign*((path ? 1.41 : 1.56)+u*2.9), z=(v-.5)*size[1]
    if (joint) {
      x=sign*(0.62+0.026*(u-0.5))
      if(colony){
        const [side,where,width]=hash4(cluster,0,492)
        x=(side<.5 ? -1 : 1)*(.62+.019*(u-.5))
        z=(where-.5)*size[1]+((i-count)%9-4+v)*(.017+.044*width)
      }
      if (across) {
        z=Math.round(z/1.65)*1.65+0.022*(w-0.5)
        x+=0.58*(u-0.5)
      }
      if (Math.abs(z)>=size[1]*.5) continue
    }
    // The fixed study faces -Z with the light in front of the camera.
    // Roots behind it cannot cast into view. Retain the full leaf reach.
    if(z>eyeZ+.66 || Math.abs(x)>size[0]*.5) continue
    const cover=swellNoise(x*1.1,z*1.4,737)
    if (joint) {
      if (cover+0.29*w<(colony ? .49 : .58)) continue
    } else if(cover+w*.5<.59+1.6*Math.max(0,(path ? 1.71 : 2.01)-Math.abs(x))) continue
    const y=ground.at(x,z)-(joint ? .002 : .014)
    const span=colony ? (.074+.14*t)*(.95-.14*Math.abs((i-count)%9-4)) : joint ? .043+.132*t*t : (path ? .05+.21*t*t : .068+.35*t*t)*smooth(path ? 1.26 : 1.48,2.62,Math.abs(x))
    // Young leaves grow upright at the centre. Outer leaves flatten,
    // curl along the midrib and turn straw-coloured in exposed patches.
    const [age,habit,wind]=hash4(i,0,792)
    const leaves=3+Math.floor(7*age)
    const narrow=colony ? habit<.32 : habit<.63 || joint
    for(let j=0;j<leaves;j++){
      const [a,b,c,d]=hash4(i,j,722), angle=a*6.283
      const dx=Math.cos(angle),dz=Math.sin(angle)
      const outer=(j+b)/leaves
      const length=span*(.51+.47*b+.29*outer)
      const width=length*(narrow ? .012+.046*d : .052+.097*d)
      const droop=.14+.74*outer+.11*c
      const dry=Math.max(0,outer+.47*wind-.46*cover-.55)
      const start=pos.length/3
      for(let k=0;k<=4;k++){
        const f=k/4,r=f*length*(.2+.67*droop+.21*f)
        const height=y+length*f*(1.19-.24*droop-(.29+.68*droop)*f)
        const bow=length*f*f*(wind-.5)*.51
        for(let side=-1;side<=1;side++){
          const offset=side*width*Math.sin(f*Math.PI)*(narrow ? 1.22-f : .48+.88*f)
          const fold=Math.abs(offset)*.34+offset*(f-.5)*1.6*(a-.5)
          pos.push(x+dx*r+dz*offset+bow,height-fold,z+dz*r-dx*offset)
          const light=(.21+f*.86)*(.45+.72*cover)*(side ? .92 : 1.12)
          colours.push((.034+.087*d+.34*dry)*light,(.075+.16*d+.14*dry)*light,(.016+.034*c+.052*dry)*light)
          if(k && side<1){
            const m=start+k*3+side+1
            indices.push(m-3,m,m+1,m-3,m+1,m-2)
          }
        }
      }
    }
  }
  // Bramble canes arc out of the bank. Opposite pairs of folded
  // leaflets narrow towards the growing tip, with gaps between clumps.
  const leaflet=[[0,0,0],[.5,-.32,.08],[.56,0,.24],[.54,.32,.11],[1,0,-.17]]
  if(size[1]>8) for(let i=0;i<380;i++){
    const [u,v,a,b]=hash4(i,0,490)
    const side=i%2 ? 1 : -1
    const x=side*((path ? 2 : 2.4)+u*1.38)
    const z=(v-.5)*size[1]
    const patch=swellNoise(x*.56,z*.81,433)
    if(z>eyeZ+1.5 || patch<.38 || Math.abs(x)>=size[0]/2) continue
    const bed=ground.at(x,z)-.06
    for(let j=0;j<(quality==='high'?8:4);j++){
      const [m,n,r]=hash4(i,j,491)
      const reach=(.46+.76*a)*(.51+.57*n)
      const dx=Math.cos(m*6.28),dz=Math.sin(m*6.28)
      let prev=pos.length/3
      for(let k=0;k<=9;k++){
        const f=k/9, run=reach*f*f
        const px=x+dx*run, pz=z+dz*run
        const y=bed+reach*f*(1.71-(.45+.73*r)*f)
        for(const sign of [-1,1]){
          pos.push(px+sign*dz*.005,y,pz-sign*dx*.005)
          colours.push(.057,.041,.018)
        }
        if(!k) continue
        const h=pos.length/3-2
        indices.push(prev,prev+1,h,h,h+1,prev+1)
        prev=h
        for(const sign of [-1,1]){
          const len=(.063+.097*b)*(1.35-.64*f)
          const light=(.22+f*.79)*(.45+.64*patch)
          const base=pos.length/3
          for(const [along,across,lift] of leaflet){
            const out=sign*along*len, ahead=(across+.32*along)*len
            pos.push(px+dz*out+dx*ahead,y+len*lift,pz-dx*out+dz*ahead)
            colours.push((.025+.063*n)*light,(.075+.107*r)*light,.019*light)
          }
          indices.push(base,base+1,base+2,base,base+2,base+3,base+1,base+4,base+2,base+2,base+4,base+3)
        }
      }
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new Float32BufferAttribute(colours,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const leaves=new Mesh(geo,new MeshStandardMaterial({vertexColors:true,side:DoubleSide}))
  leaves.castShadow=leaves.receiveShadow=true
  ground.group.add(leaves)
}

// Invert the small displacement in the course frame. Follow just the
// horizontal keys, favouring colonised pockets beside the walking line.
export function keyGrowth(ground,[width,height]){
  const seams=[]
  const reach=Math.min(1.48,width*.5-.05), rows=Math.floor(Math.min(4,height*.5-.05)/.105)
  for(let j=-rows;j<=rows;j++) for(let i=-54;i<=54;i++){
    const [u,v]=hash4(i,j,600)
    const a=(i+u)*.027
    if(Math.abs(a)>reach || v>.25+.43*Math.abs(a)) continue
    const wave=x=>.012*Math.tanh(3*Math.sin(x*10*Math.PI))
    const b=j*.105-wave(a)
    let x=a,z=b
    for(let n=0;n<3;n++){
      const [dx,dz]=keyOffset(x,z)
      x=a-dx
      z=b-dz
    }
    seams.push(x,z,.054,wave(a-.027)-wave(a+.027))
  }
  seamGrowth(ground,ground.at,seams,.58)
}

// Sample the open half-metre expansion joints inside the court. Damp
// corners accumulate larger overlapping cushions on both axes.
export function aggregateGrowth(ground,[width,height]) {
  const seams=[]
  const limitX=Math.min(3.2,width/2-.04),limitZ=Math.min(4.6,height/2-.04)
  for(let i=-6;i<=6;i++) for(let j=-9;j<=9;j++) {
    for(let n=0;n<36;n++) {
      const [a,b,c]=hash4(i*36+n,j,617)
      const cross=n%2===0
      const t=(n+a)/72
      const x=i*.5+(cross ? t : .009*(b-.5))
      const z=j*.5+(cross ? .009*(b-.5) : t)
      if(Math.abs(x)>limitX || Math.abs(z)>limitZ) continue
      const wet=swellNoise(1.41*x,.83*z,513)
      if(c>.13+.73*wet && t>.07 && t<.44) continue
      seams.push(x,z,cross ? .057 : 0,cross ? 0 : .057)
      // Colonies fan into the low paste hollows beyond the expansion
      // slit. Scatter smaller satellites around the advancing tongue.
      if(wet<.48 || c>.35) continue
      const side=b<.5 ? -1 : 1
      for(let k=1;k<=8;k++){
        const [u,v]=hash4(36*i+n,j,730+k)
        const reach=k*.006*(wet+.23)*side
        const spread=(v-.5)*(.014+k*.005)
        const px=x+(cross ? spread : reach), pz=z+(cross ? reach : spread)
        if(u>wet || Math.abs(px)>limitX || Math.abs(pz)>limitZ) continue
        seams.push(px,pz,.024*Math.cos(6*u),.024*Math.sin(6*u))
      }
    }
  }
  seamGrowth(ground,ground.at,seams,.52)
}
