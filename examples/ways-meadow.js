// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Sweep tapered bent stems over the sampled ground in one static mesh.
export function windrows(T,scene,height,ways,random,low,centre,stamp){
  const vertices=[], colours=[], indices=[]
  let state=891
  const draw=()=> (state=state*16807%2147483647)/2147483647
  for(let i=0;i<(low?3500:8200);i++){
    const z=draw()*40-20, side=draw()<.5?-1:1
    const x=centre(z)+side*(.21+.42*draw())
    const lay=.66*Math.sin(z*4)+.48*(draw()-.5)
    const length=.13+.29*draw(), start=vertices.length/3
    for(let k=0;k<=4;k++){
      const t=k*.25, u=x-side*length*t*Math.cos(lay), v=z+length*t*Math.sin(lay)
      const arch=4*t*(1-t), width=.004*(1-.79*t)
      const y=height(u,v)+.004+arch*(.012+.019*draw())
      const light=.43+.42*arch+.18*draw()
      for(const s of [-1,1]){
        vertices.push(u,y,v+s*width)
        colours.push(light*.52,light*.29,light*.09)
      }
      const n=start+2*k
      if(k) indices.push(n-2,n,n-1,n-1,n,n+1)
      if(k===2) stamp(u,v,length*.41,.023,.24)
    }
  }
  for(let i=0;i<(low?8000:24000);i++){
    const z=random()*40-20, row=1+Math.floor(random()*3)
    const x=-1.85*row+.32*Math.sin(.53*z)+.46*(random()+random()-1)
    if(ways.mask(x,z)>.25) continue
    const a=.43*Math.sin(z*.7)+1.55*(random()-.5)
    const len=.09+.32*random(), bend=.096*(random()-.5)
    const u=Math.sin(a),v=Math.cos(a), width=.002+.003*random()
    const stack=.027+.04*Math.sin(z*1.7+x)**2
    const rise=stack*random(), tone=.45+.52*random()
    for(let k=0;k<=4;k++){
      const t=k*.25, arc=4*t*(1-t), w=width*(1-.86*t)
      const X=x+u*len*t+v*arc*bend, Z=z+v*len*t-u*arc*bend
      const y=height(X,Z)+.002+rise*arc
      const n=vertices.length/3, light=tone*(.52+.48*arc)
      for(const side of [-1,1]){
        vertices.push(X+v*w*side,y,Z-u*w*side)
        colours.push(light*.56,light*.34,light*.118)
      }
      if(k) indices.push(n-2,n,n-1,n-1,n,n+1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  mesh.receiveShadow=true
  scene.add(mesh)
}

// Bake the two wooded banks into strip profiles. Reflect the sight line
// into the profiles instead of drawing a second scene each camera step.
export function bankProfile(T,crowns){
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white'
  for(const [matrix] of crowns){
    const e=matrix.elements, x=e[12], y=e[13], z=e[14]
    const end=z<-26 && x>0
    if(!end && x<16)continue
    const radius=.49*Math.hypot(e[0],e[1],e[2])
    const u=end?512+x*512/30:(z+30)*512/60
    ctx.beginPath()
    ctx.ellipse(u,256-(y+.61)*16,radius*(end?17:8.5),radius*16,0,0,Math.PI*2)
    ctx.fill()
    ctx.fillRect(u-1,256-y*16,2,Math.max(0,y*16))
  }
  ctx.fillRect(0,231,1024,25)
  const softened=canvas.cloneNode()
  const blur=softened.getContext('2d')
  blur.filter='blur(2px)'
  blur.drawImage(canvas,0,0)
  return new T.CanvasTexture(softened)
}
