// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { BufferGeometry, DoubleSide, BufferAttribute, Group, Mesh, MeshStandardMaterial } from 'three'
import { hash4 } from '../src/hash.js'
import { swellNoise } from '../src/surfaces/base.js'
import { furrow, wear, moisturePocket } from './depth-landscape.js'

// Build short bent ribbons into static tiles. Both ends of buried straw
// dip into the bed. The bend remains above it and throws a narrow shadow.
export function stems(ground,grass=false) {
  const group=new Group()
  const material=new MeshStandardMaterial({side:DoubleSide,vertexColors:true,roughness:.91})
  // Reuse scratch space across tiles. A grass site emits up to twenty blades, a culm and five spikelets.
  // A stubble site emits at most five ribbons and four split culms.
  const sites=grass ? 3900 : 1500
  const xyz=new Float32Array(sites*(grass ? 209 : 76)*3)
  const rgb=new Float32Array(xyz.length)
  const indices=new Uint32Array(sites*(grass ? 486 : 234))
  for(let tile=-20;tile<20;tile+=4){
    let pos=0,colour=0,index=0
    function quad(a,b,c,d){
      indices[index++]=a
      indices[index++]=b
      indices[index++]=c
      indices[index++]=c
      indices[index++]=b
      indices[index++]=d
    }
    function ribbon(x,y,z,a,length,rise,width,tone,leaf=false,dry=false){
      const dx=Math.cos(a), dz=Math.sin(a)
      let k=pos/3
      for(let i=0;i<4;i++){
        const t=i/3
        const reach=length*(grass ? t*t : t)
        const h=y+rise*t+(dry && leaf ? .003 : grass ? .039 : .028)*Math.sin(Math.PI*t)
        const r=leaf ? width*(.065+.94*Math.sin(Math.PI*t)) : width*(grass ? 1-.97*t*t : 1-.64*t)
        xyz[pos++]=x+dx*reach-dz*r
        xyz[pos++]=h
        xyz[pos++]=z+dz*reach+dx*r
        xyz[pos++]=x+dx*reach+dz*r
        xyz[pos++]=h+r*.71
        xyz[pos++]=z+dz*reach-dx*r
        const green=!dry && (grass || leaf)
        const c=tone*(.42+.63*t)
        rgb[colour++]=green ? c*(.52+.25*t) : c
        rgb[colour++]=c*(green ? .92 : .67)
        rgb[colour++]=c*(green ? .19 : .29)
        rgb[colour++]=green ? c*.79 : c
        rgb[colour++]=green ? c : c*.72
        rgb[colour++]=c*(green ? .27 : .31)
        if(i) quad(k-2,k-1,k,k+1)
        k+=2
      }
    }
    // Fold a split culm around a hollow centre. A triangular section
    // catches light even when the broken end points towards the viewer.
    function culm(x,y,z,angle,length,lean,radius){
      const base=pos/3, dx=Math.cos(angle), dz=Math.sin(angle)
      for(let j=0;j<3;j++){
        const t=j*.5
        for(let side=0;side<3;side++){
          const a=angle+side*2*Math.PI/3
          const tip=j===2 && side===1 ? .94 : 1
          // Shorten along the stem tangent, including the lateral bend.
          const reach=length*lean*t*t*(2*tip-1)
          const r=radius*(1-.38*t)
          xyz[pos++]=x+dx*reach+r*Math.cos(a)
          xyz[pos++]=y+length*t*tip
          xyz[pos++]=z+dz*reach+r*Math.sin(a)
          const light=.32+.67*t
          rgb[colour++]=.57*light
          rgb[colour++]=.36*light
          rgb[colour++]=.116*light
          if(j){
            const k=base+j*3+side, next=base+j*3+(side+1)%3
            quad(k,next,k-3,next-3)
          }
        }
      }
    }
    if(grass){
      // Shelter in the lee of broken paving and on the track shoulders.
      for(let i=0;i<sites;i++){
        const [u,v,w,q]=hash4(tile,i,214)
        const x=tile+4*u,z=1.6+13*v
        const load=wear(x,z)
        if(load>.58) continue
        const damp=moisturePocket(x,z)
        // Low rosettes colonise the gaps just outside established grass.
        // Leave the hardest tyre bed bare and shorten the trampled side.
        if(damp<.48-.37*q){
          // Dry runners survive beyond the green margin but stay short
          // on disturbed soil. Leave the wheel path and paving clear.
          if(damp<.075 && load<.53 && z>5 && z<11){
            const mat=swellNoise(x*1.04,z*.88,949)
            if(mat+.48*q<.68) continue
            const base=ground.at(x,z)-.014
            for(let j=0;j<8;j++){
              const [a,b,c]=hash4(i,j,851+tile)
              const angle=6.28*a+.84*mat
              ribbon(x+.104*(b-.5),base,z+.087*(c-.5),angle,
                .048+.128*c,.011+.096*w*b,.003+.005*b,.16+.18*c,false,b>mat*.8)
            }
            continue
          }
          if(damp<.016 || load>.36 || swellNoise(x*2.7,z*2.1,278)+.36*w<.57) continue
          const y=ground.at(x,z)-.014
          for(let j=0;j<7;j++){
            const [a,b,c]=hash4(i,j,162+tile)
            const angle=6.28*u+2.4*j
            const size=(.6+.7*v)*(1-.32*load)
            ribbon(x,y,z,angle,size*(.047+.119*a),.008+.06*b,size*(.009+.021*c),.084+.142*q,true)
          }
          continue
        }
        const stand=swellNoise(x*.88,z*1.35,912)
        const vigour=Math.min(1,(.22+swellNoise(x*3.2,z*2.7,118))*Math.sqrt(damp))
        const canopy=.66+.84*stand+.74*w*w
        const blades=4+Math.min(12,Math.floor(13*vigour))
        const wind=2.1*swellNoise(x*.63,z*.58,363)
        const y=ground.at(x,z)-.023
        // Last year's straw stands above new growth. Branch the seed
        // head from the end of the bent stem, alternating sides.
        if(w+.36*stand>.91 && load<.28){
          const height=.19+.26*q+.13*stand
          const lean=.08+.27*u
          culm(x,y,z,wind,height,lean,.0024)
          // Branch progressively up the bent axis. Some heads have
          // shed the outer spikelets, others bow under the remaining seed.
          const count=3+Math.floor(2.99*stand)
          const spread=.022+.036*(1-q)
          for(let k=0;k<count;k++){
            const t=k/(count-1)
            const h=height-.008-(1-t)*.058
            const reach=lean*(1.5*h-.5*height)
            const a=wind+(k%2 ? 1 : -1)*(.46+1.14*v)*(1-.67*t)
            ribbon(x+Math.cos(wind)*reach,y+h,z+Math.sin(wind)*reach,
              a,spread*(1.2-.84*t),.021+.042*t+.021*w,.003+.002*u,.41+.22*t,true,true)
          }
        }
        for(let j=0;j<blades;j++){
          const [a,b,c,d]=hash4(i,j,571+tile)
          const lean=6.28*a+wind+.51*Math.sin(6.28*a)
          const reach=.034+.135*b*b+.11*load
          const root=(.047+.082*vigour)*d
          // Older outer blades turn down towards the soil. Vary their
          // reach independently of the upright centre of the tussock.
          if(j<4){
            const outward=lean+1.23
            // Spent outer leaves collapse away from the crown and bridge
            // the exposed soil between green clumps.
            const spent=damp+.48*a<.92 && j!==1
            ribbon(x+.036*Math.cos(outward),y,z+.036*Math.sin(outward),
              outward,(spent ? .126 : .046)+.087*d,spent ? .034+.019*b : .009+.037*b,
              .004+.004*c,(spent ? .28 : .13)+.14*a,j===1 && q>.59,spent)
          }
          ribbon(x+root*Math.cos(lean),y,z+root*Math.sin(lean),
            lean,reach,(.064+(.064+.119*w)*c*canopy+.09*vigour)*(1-.88*load),.0025+.0037*d,.15+.17*q+.077*b)
        }
      }
    } else for(let i=0;i<sites;i++){
      const [u,v,w,q]=hash4(tile,i,112)
      const x=tile+4*u,z=-19.8+9*v
      const row=furrow(x,z)
      if(row-Math.floor(row)>.57 || ground.layers[2].mask(x,z)<.7) continue
      if(swellNoise(x*1.6,z*1.2,732)+.55*q<.69) continue
      const y=ground.at(x,z)-.019
      ribbon(x,y,z,w*4-2,.064+.162*q,.038*w,.0028,.31+.24*u)
      // Fresh leaves spread out from sheltered pockets between slices.
      if(w<.31 && swellNoise(x*1.43,z*1.23,218)>.58){
        for(let j=0;j<5;j++){
          const [a,b,c,d]=hash4(i,j,236+tile)
          ribbon(x,y,z,2.4*j+u*6,.045+.094*a,.03+.09*b,.009+.019*c,.14+.23*d,true)
        }
        continue
      }
      // Stems flattened in the same pass lie across the furrow. Anchor
      // both ends to the bed so the middle bridges small depressions.
      const crushed=swellNoise(x*1.35,z*2.7,366)
      if(crushed+.31*w>.59){
        for(let j=0;j<3;j++){
          const [a,b,c]=hash4(i,j,475+tile)
          const angle=-.23+1.53*(a-.5)+1.4*crushed
          const length=.074+.183*b
          const px=x+.118*(c-.5),pz=z+.11*(a-.5)
          const base=ground.at(px,pz),tip=ground.at(px+length*Math.cos(angle),pz+length*Math.sin(angle))
          if(base==null || tip==null) continue
          ribbon(px,base-.004,pz,angle,length,tip-base,.002+.003*c,.36+.27*b)
        }
      }
      if(w>.43 && q>.32){
        const standing=1+Math.floor(3.99*(1-crushed))
        for(let j=0;j<standing;j++){
          const [a,b,c,d]=hash4(i,j,139+tile)
          culm(x+.033*(a-.5),y,z+.037*(b-.5),6.28*u+2.6*(a-.5),
            .057+.163*c,.08+.56*d+.58*crushed,.0026+.0022*b)
        }
      }
      if(w>.43) ribbon(x,y,z,w*4-2.6,.073+.082*u,.057*q,.0021,.29+.2*v)
    }
    if(!index) continue
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new BufferAttribute(xyz.slice(0,pos),3))
    geometry.setAttribute('color',new BufferAttribute(rgb.slice(0,colour),3))
    geometry.setIndex(new BufferAttribute(indices.slice(0,index),1))
    geometry.computeVertexNormals()
    const mesh=new Mesh(geometry,material)
    mesh.receiveShadow=mesh.castShadow=true
    group.add(mesh)
  }
  return group
}
