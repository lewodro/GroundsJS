// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { InstancedMesh } from 'three'

// Partition once, keeping the instance transforms in world space. Three
// tests each cell against both the view and the shadow camera.
export function addCells(scene,geometry,material,batch,detail=false) {
  const cellSize=detail?4:10
  const cells=new Map()
  for(let i=0;i<batch.length;i++){
    const m=batch[i][0].elements
    const key=Math.floor(m[12]/cellSize)+128*Math.floor(m[14]/cellSize)
    if(!cells.has(key)) cells.set(key,[])
    cells.get(key).push(batch[i])
  }
  for(const rows of cells.values()){
    const mesh=new InstancedMesh(geometry,material,rows.length)
    rows.forEach(([matrix,colour],i)=>{
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,colour)
    })
    mesh.computeBoundingSphere()
    mesh.receiveShadow=true
    // Fine fragments already stamp the terrain contact texture. Do not
    // bake them into a static shadow when the camera can change their count.
    mesh.castShadow=!detail
    if(detail){
      const sphere=mesh.boundingSphere, capacity=rows.length
      mesh.onBeforeRender=(_renderer,_scene,camera)=>{
        const distance=Math.max(0,camera.position.distanceTo(sphere.center)-sphere.radius)
        const t=Math.min(1,Math.max(0,(distance-7)/15))
        // Insertion order is the original seeded scatter order.
        mesh.count=Math.ceil(capacity*(1-.95*t*t*(3-2*t)))
      }
    }
    scene.add(mesh)
  }
}
