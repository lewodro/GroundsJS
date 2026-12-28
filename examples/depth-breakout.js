// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Skip secondary fragments on quality tiers without source stones.
import { Group, Matrix4, Color, Float32BufferAttribute, IcosahedronGeometry, DodecahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import { hash4 } from '../src/hash.js'
import { swellNoise } from '../src/surfaces/base.js'
import { bankDistance, alluvium, wear, furrow, trackOffset, spill } from './depth-landscape.js'

// A single long batch defeats both camera and shadow frustum culling.
// Partition once. Preserve all instances and their stable world anchors.
export function tilePieces(source) {
  const tiles=new Map(), group=new Group()
  const a=source.instanceMatrix.array
  for(let i=0;i<source.count;i++){
    const key=Math.floor(a[16*i+12]/5)+65536*Math.floor(a[16*i+14]/5)
    let list=tiles.get(key)
    if(!list) tiles.set(key,list=[])
    list.push(i)
  }
  const matrix=new Matrix4(), color=new Color()
  for(const list of tiles.values()){
    const batch=new InstancedMesh(source.geometry,source.material,list.length)
    batch.name=source.name
    batch.userData.staticBed=source.userData.staticBed
    batch.castShadow=source.castShadow
    batch.receiveShadow=source.receiveShadow
    for(let i=0;i<list.length;i++){
      source.getMatrixAt(list[i],matrix)
      source.getColorAt(list[i],color)
      batch.setMatrixAt(i,matrix)
      batch.setColorAt(i,color)
    }
    batch.computeBoundingSphere()
    batch.boundingSphere.radius+=.18
    group.add(batch)
  }
  source.dispose()
  return group
}

function attach(ground,source) {
  const group=tilePieces(source)
  ground.group.add(group)
  return group
}

export function bedFragments(ground,north) {
  // The low tier deliberately leaves out the clod batches whose shapes,
  // colours and positions these three passes share.
  if(!ground.group.getObjectByName('grounds-clods')?.children.length) return []
  return [north ? scree(ground) : overturned(ground),breakout(ground,north ? 1 : -1),satellites(ground,north)]
}

// Resist the plough in patches. Sections of the compact layer turn
// together and expose a fracture face on the downhill side.
export function overturned(ground){
  const source=ground.group.getObjectByName('grounds-clods').children
    .reduce((a,b)=>a.geometry.attributes.position.count>b.geometry.attributes.position.count ? a : b)
  const blocks=new InstancedMesh(source.geometry,source.material,5400*4)
  const pose=new Object3D(),tint=new Color()
  let count=0
  for(let i=0;i<5400;i++){
    const [u,v,w,q]=hash4(i,621,781)
    const x=39.6*u-19.8,z=-19.75+8*v
    const row=furrow(x,z),phase=row-Math.floor(row)
    if(phase<.26 || bankDistance(x,z,-12)<.27) continue
    const mass=swellNoise(x*1.72,row*.97,912)
    if(mass+.59*q<.69) continue
    const [lean,spin,stretch,burial]=hash4(i,699,782)
    const r=.024+.102*w*w
    pose.position.set(x,ground.at(x,z)+(.06+.16*burial)*r,z)
    pose.rotation.set(1.1*(lean-.5),6.28*spin,.9*(stretch-.5))
    pose.scale.set(r*(.85+.52*stretch),r*(.59+.42*mass),r*(.54+.53*lean))
    pose.updateMatrix()
    blocks.setMatrixAt(count,pose.matrix)
    blocks.setColorAt(count++,tint.setHex(0x88715e).multiplyScalar(.69+.56*q))
    // Loose material breaks off the downhill face, filling the gap
    // between the main slice and the finer bed aggregate.
    if(r<.062) continue
    for(let j=0;j<3;j++){
      const [a,b,c,d]=hash4(i,j,791)
      const px=x+r*(a-.5)*1.74,pz=z+r*(.46+.76*b)
      const size=r*(.16+.31*c)
      pose.position.set(px,ground.at(px,pz)+.26*size,pz)
      pose.rotation.set(b-.5,d*6.28,1.56*(a-.5))
      pose.scale.set(size,.88*size,size*(.58+.57*d))
      pose.updateMatrix()
      blocks.setMatrixAt(count,pose.matrix)
      blocks.setColorAt(count++,tint.setHex(0x78604c).multiplyScalar(.61+.72*b))
    }
  }
  blocks.count=count
  blocks.name='grounds-stones'
  blocks.userData.staticBed=true
  blocks.castShadow=blocks.receiveShadow=true
  return attach(ground,blocks)
}

export function satellites(ground,gravel=false) {
  const parent=ground.group.getObjectByName('grounds-clods')
  const shape=new IcosahedronGeometry(1,0)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    p.setXYZ(i,x+.16*y,Math.min(y,.55+.23*x-.26*z)+.12*Math.sin(13*x+7*z),z*(1+.21*x))
  }
  shape.computeVertexNormals()
  if(!gravel) shape.setAttribute('fragmentKind',new Float32BufferAttribute(new Float32Array(p.count).fill(2),1))
  const chips=new InstancedMesh(shape,parent.children[0].material,gravel ? 4800 : 26000)
  const pose=new Object3D(), tint=new Color()
  let count=0
  for(const batch of parent.children){
    const matrices=batch.instanceMatrix.array
    for(let i=0;i<batch.count;i++){
      const k=i*16, x=matrices[k+12], z=matrices[k+14]
      const radius=Math.hypot(matrices[k],matrices[k+1],matrices[k+2])
      if(gravel ? radius<.023 || alluvium(x,z)<.28 : radius<.047) continue
      const seed=Math.floor(x*8192)+Math.floor(z*1024)
      // Let the same sheared clod shed a short fan of crumbs downhill.
      const downhill=Math.atan2(ground.at(x,z-.04)-ground.at(x,z+.04),
        ground.at(x-.04,z)-ground.at(x+.04,z))
      for(let j=0;j<(gravel ? 4 : 9) && count<chips.instanceMatrix.count;j++){
        const [u,v,w,q]=hash4(seed,j,905)
        const a=downhill+2.7*(u-.5), distance=radius*(gravel ? .75+1.26*v : .37+1.16*v)
        const px=x+Math.cos(a)*distance,pz=z+Math.sin(a)*distance
        const base=ground.at(px,pz)
        if(base===null) continue
        const size=gravel ? .004+.014*w*w : .005+.021*w*w
        pose.position.set(px,base+(gravel ? .06 : .42)*size,pz)
        pose.rotation.set(q-.5,a,v-.5)
        pose.scale.set(size,(gravel ? .55 : .86)*size,(.62+.49*u)*size)
        pose.updateMatrix()
        chips.setMatrixAt(count,pose.matrix)
        chips.setColorAt(count++,tint.setHex(gravel ? (v>.55 ? 0xb6ab94 : 0x897869) : 0x78604c).multiplyScalar(.56+.62*q))
      }
    }
  }
  chips.count=count
  chips.userData.staticBed=true
  chips.name='grounds-stones'
  chips.castShadow=chips.receiveShadow=true
  return attach(ground,chips)
}

// Water sorts the raised median into pockets of coarse angular material.
// Deposit several chips around a centre, with the largest upstream.
export function scree(ground) {
  const parent=ground.group.getObjectByName('grounds-clods')
  const broken=parent.children.find(batch=>batch.geometry.attributes.position.count>60)
  const pieces=new InstancedMesh(broken.geometry,parent.children[0].material,24000)
  const pose=new Object3D(), tint=new Color()
  let count=0
  for(let i=0;i<2000;i++){
    const [u,v,w,q]=hash4(i,141,981)
    const x=39.6*u-19.8
    const centre=8-trackOffset(x,8)
    // Rain washes some of the broken median across the outer rut lips.
    const outer=i%3===0
    const bank=(v>.5 ? 1 : -1)*(.93+.69*q)
    const z=centre+(outer ? bank : 1.16*(v-.5))+.1*Math.sin(x*2.1)
    const drift=swellNoise(x*1.16,z*1.94,787)
    if((outer ? drift*.87 : alluvium(x,z))+.51*w<.54 || wear(x,z)>.49) continue
    for(let j=0;j<6;j++){
      const [a,b,c,d]=hash4(i,j,983)
      const px=x+.14*a,pz=z+(.09+.2*a)*(b-.5)
      const radius=.006+(.018+.066*q*q)*c*(1-.67*a)
      pose.position.set(px,ground.at(px,pz)+radius*(.29-.32*w),pz)
      pose.rotation.set(b-.5,6.28*d,c-.5)
      pose.scale.set(radius,radius*(.58+.35*b),radius*(.61+.56*d))
      pose.updateMatrix()
      pieces.setMatrixAt(count,pose.matrix)
      pieces.setColorAt(count++,tint.setHex(b>.49 ? 0x988b78 : 0x76604d).multiplyScalar(.52+.77*d))
    }
  }
  // Angular wash left behind where the shoulder drains. Anchor fans
  // on both sides of the rut and let the fines travel farther.
  for(let i=0;i<2400;i++){
    const [u,v,w,q]=hash4(i,94,971)
    const x=39*u-19.5,z=8-trackOffset(x,8)+(q>.5 ? 1 : -1)*(1.12+2.35*v)
    if(ground.layers[1].mask(x,z)<.69 || ground.layers[2].mask(x,z)>.28) continue
    const fan=swellNoise(x*1.04,z*.88,949)
    const cut=Math.abs(swellNoise(x*2.7+fan,z*.94,951)-.49)
    if(cut>.065+.16*w || fan>.79) continue
    for(let j=0;j<5;j++){
      const [a,b,c,d]=hash4(i,j,973)
      const px=x+.17*(a-.5),pz=z+Math.sign(8-z)*.34*b
      const r=.009+(.036+.051*w)*c*c*(1-.82*b)
      pose.position.set(px,ground.at(px,pz)+r*(.09+.15*d),pz)
      pose.scale.set(r,r*(.57+.39*a),r*(.63+.42*c))
      pose.rotation.set(c-.5,6.28*d,b-.5)
      pose.updateMatrix()
      pieces.setMatrixAt(count,pose.matrix)
      pieces.setColorAt(count++,tint.setHex(a>.73 ? 0x988369 : 0x786550).multiplyScalar(.64+.55*d))
    }
  }
  pieces.count=count
  pieces.userData.staticBed=true
  pieces.name='grounds-stones'
  pieces.castShadow=pieces.receiveShadow=true
  return attach(ground,pieces)
}

// Collect fragments on the outside of each failed paving shoulder.
export function breakout(ground,sign) {
  const shape=new DodecahedronGeometry(1)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    p.setXYZ(i,x+.21*y,Math.min(y,.54-.24*x),z*(1+.24*x))
  }
  shape.computeVertexNormals()
  const pieces=new InstancedMesh(shape,new MeshStandardMaterial({roughness:.92}),3500)
  pieces.userData.staticBed=true
  pieces.name='grounds-stones'
  pieces.castShadow=pieces.receiveShadow=true
  const pose=new Object3D(), pigment=new Color()
  let count=0
  for(let i=0;i<3500;i++){
    const [u,v,w,q]=hash4(i,sign,921)
    const x=u*39.8-19.9
    // Follow the moving shoulder even at the outside of a wide bend.
    // Failure advances in lobes along the shoulder. Concentrate chips
    // around breaches rather than tracing the full course boundary.
    const breach=swellNoise(x*.84,sign*1.72,682)
    const reach=1.51*v-.29+.76*(breach-.5)
    let z=sign*(3+reach)
    for(let j=0;j<3;j++) z+=bankDistance(x,z,sign*4)+sign*reach
    const offset=-sign*bankDistance(x,z,sign*4)
    if(offset<-.17 || offset>1.45) continue
    const failure=swellNoise(x*1.13,z*1.31,491)
    if(.63*failure+.58*breach+.31*w<.69+.22*offset || spill(x,z)>.38) continue
    const r=(.009+.092*q*q)*(.64+.51*breach)*(1-.39*offset)
    pose.position.set(x,ground.at(x,z)+(.12-.23*v)*r,z)
    pose.rotation.set(.64*(v-.5),w*6.28,.81*(failure-.5))
    pose.scale.set(r*1.17,r*.74,r*(.59+.47*u))
    pose.updateMatrix()
    pieces.setMatrixAt(count,pose.matrix)
    pigment.setHex(w>.7?0x998770:0x878382).multiplyScalar(.59+.65*v)
    pieces.setColorAt(count++,pigment)
  }
  pieces.count=count
  return attach(ground,pieces)
}
