// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {hash4} from '../../src/hash.js'
import {fps,pitch,laneWidth} from '../../tools/story.mjs'
import {tileScale} from './road-height.js'

// Cut individual solids to the bed boundary. The library's inlay material
// spans the tops continuously, with recessed mortar in the short joints.
export function layCourse(bed,x,z,landing,uniforms){
  const tile=.2*tileScale('encaustic')
  const left=x-pitch*.5,right=x+pitch*.5,back=z-laneWidth*.5,front=z+laneWidth*.5
  const positions=[],normals=[],times=[],indices=[],state=[]
  const box=new T.BoxGeometry(1,1,1,4,1,4)
  const p=box.attributes.position,n=box.attributes.normal
  for(let i=Math.floor(left/tile);i<right/tile;i++){
    for(let j=Math.floor(back/tile);j<front/tile;j++){
      const lo=Math.max(left,i*tile)+.001,hi=Math.min(right,(i+1)*tile)-.001
      const near=Math.max(back,j*tile)+.001,far=Math.min(front,(j+1)*tile)-.001
      if(hi<=lo||far<=near)continue
      const [u,v]=hash4(i,j,622)
      const time=landing/fps-.336+.214*(lo-left)/pitch+.061*v
      const start=positions.length/3
      for(let k=0;k<p.count;k++){
        const a=lo+(hi-lo)*(p.getX(k)+.5),b=near+(far-near)*(p.getZ(k)+.5)
        const y=bed.at(a,b)+.0009*u+.018*(p.getY(k)-.5)
        positions.push(a,y,b)
        normals.push(n.getX(k),n.getY(k),n.getZ(k))
        times.push(time)
        state.push(0,.1,0,.4)
      }
      for(const index of box.index.array)indices.push(start+index)
    }
  }
  box.dispose()
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setAttribute('groundState',new T.Float32BufferAttribute(state,4))
  geo.setAttribute('landing',new T.Float32BufferAttribute(times,1))
  geo.setIndex(indices)
  const original=bed.mesh.material, mat=original.clone()
  const compile=original.onBeforeCompile.bind(original),key=original.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'-laid'
  mat.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer)
    shader.uniforms.layTime=uniforms.time
    shader.uniforms.layScene=uniforms.sceneID
    shader.vertexShader='attribute float landing; uniform float layTime; uniform int layScene;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float age=layTime-landing;
        if(layScene==14){
          float drop=clamp(1.+age/.138,0.,1.);
          float bounce=clamp(age/.092,0.,1.);
          transformed.y+=.036*(1.-drop*drop)+.021*bounce*(1.-bounce);
        }
      `)
  }
  bed.mesh.position.y=-.008
  bed.group.add(new T.Mesh(geo,mat))
}
