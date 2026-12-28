// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { BufferGeometry, Float32BufferAttribute } from 'three'
import { hash4 } from '../hash.js'

// Build a closed aggregate around the original turned slice. Each ring
// shares its outline with the next face. The overhanging shoulder narrows
// below the soil and a sheared top falls away at the broken end.
export function fracture(source) {
  const pos=source.attributes.position
  const seed=Math.floor(pos.getY(0)*65536)
  const xyz=[], indices=[]
  const sides=pos.count>25 ? 11 : 6
  // A broken cap has a short bevel between the steep side and the
  // exposed upper face. Keep adjacent rings in the same angular order.
  const bottom=[.71,1,.94,.76,.41]
  const rings=bottom.length
  for(let i=0;i<sides;i++){
    const [a,b,c,d]=hash4(i,seed,802)
    const theta=(i+.41*a)*Math.PI*2/sides
    const x=Math.cos(theta),z=Math.sin(theta)
    const radius=.71+.44*b
    for(let j=0;j<rings;j++){
      const [u,v,w]=hash4(i,j,seed)
      const reach=Math.min(radius*bottom[j]*(.94+.12*u),(.39+.17*c)/Math.max(.01,x))
      const px=x*reach
      const pz=z*reach*(.84+.16*d)
      const top=.53+.21*px-.12*pz+.12*(w-.5)
      const y=j===0 ? -.66 : j===1 ? -.09+.2*(v-.5) : j===2 ? .41*top : j===3 ? .8*top : top
      xyz.push(px+.17*y,y,pz)
      const k=i*rings+j,n=((i+1)%sides)*rings+j
      if(j) indices.push(k-1,k,n,k-1,n,n-1)
    }
  }
  const foot=xyz.length/3, peak=foot+1
  xyz.push(-.15,-.78,0, .04,.57,0)
  for(let i=0;i<sides;i++){
    const k=rings*i,n=rings*((i+1)%sides)
    indices.push(k,n,foot,k+rings-1,peak,n+rings-1)
  }
  const shape=new BufferGeometry()
  shape.setAttribute('position',new Float32BufferAttribute(xyz,3))
  shape.setAttribute('fragmentKind',new Float32BufferAttribute(new Float32Array(xyz.length/3).fill(2),1))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  return shape
}
