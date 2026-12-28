// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { hash4 } from '../src/hash.js'
import * as T from 'three'
import { smooth, swellNoise } from '../src/surfaces/base.js'

// Only the central plot is walkable. A skirt follows its square boundary,
// then fades into low banks under the same sun as the near mesh.
export function horizon(scene, ground, size, sun, woods, curb, site, relief) {
  const forest=woods||site==='path'||['film','river','joints'].includes(site)
  const boundary=size>3&&forest&&!woods&&site!=='path'
  const legacy=site==='steps'
  const seed=Array.from(site).reduce((s,c)=>s*3+c.charCodeAt(0),0)
  const open=!legacy&&!forest
  const atmosphere=site==='rock' ? 0xb9cbd9 : site==='lava' ? 0xbfcbd0 : 0xd5d2c8
  if(open) scene.fog=new T.FogExp2(atmosphere,size>20 ? .039 : site==='rock' ? .046 : .062)
  if(site==='rock'||site==='lava'){
    // A continuous sky across the grazing angle. Render before the
    // terrain so subpixel triangles cannot leave uncovered dark samples.
    const sky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      depthTest:false,depthWrite:false,
      uniforms:{haze:{value:new T.Color(atmosphere)},blue:{value:new T.Color(0x739bbd)}},
      vertexShader:`
        varying vec3 ray;
        void main(){
          gl_Position=vec4(position.xy,1.,1.);
          ray=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
        }`,
      fragmentShader:`
        varying vec3 ray;
        uniform vec3 haze,blue;
        void main(){
          gl_FragColor=vec4(mix(haze,blue,1.-exp(-5.*max(0.,normalize(ray).y))),1.);
          #include <colorspace_fragment>
        }`
    }))
    sky.frustumCulled=false
    sky.renderOrder=-1
    scene.add(sky)
  }else{
    const light=sun.position.clone().normalize()
    const sky=new T.SphereGeometry(75,96,64)
    const point=new T.Vector3(), color=new T.Color(), colors=[]
    const blue=new T.Color(0x789fbe), haze=new T.Color(forest ? 0x9ca99e : open ? atmosphere : 0xfde5c6)
    const vertices=sky.attributes.position
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).normalize()
      color.copy(haze).lerp(blue,1-Math.exp(-5*Math.max(0,point.y)))
      const glow=forest ? 0 : (open ? .17 : 1)*Math.pow(Math.max(0,light.dot(point)),12)
      colors.push(color.r+glow,color.g+.65*glow,color.b+.23*glow)
    }
    sky.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    scene.add(new T.Mesh(sky,new T.MeshBasicMaterial({side:T.BackSide,vertexColors:true,fog:false})))

  }
  const color=new T.Color()
  const pos=[], uv=[], rgb=[], faces=[], segments=640
  const mossTint=new T.Color(.039,.071,.016)
  const road=new T.Color(.24,.229,.204)
  const distant=new T.Color(0x415363)
  const extension=site==='rock'||site==='lava'
  const radii=[0,.09,.23,.41,.69,.88,1.1,1.4,1.8,2.3,3,4,5,6,8,11,14,18,23,28,34,41]
  if(extension){
    // Sample the same exposed beds outside the walkable plot, then
    // progressively coarsen them as the low banks disappear in haze.
    radii.splice(1,16,...Array.from({length:50},(_,i)=>.072*(i+1)+.0027*i*i))
  }
  if(site==='rock') radii.splice(51,3,...Array.from({length:42},(_,i)=>10.3+i*.29))
  for(let i=0;i<segments;i++){
    const angle=i*2*Math.PI/segments
    const u=Math.cos(angle), v=Math.sin(angle)
    const edge=(size*.5-.013)/Math.max(Math.abs(u),Math.abs(v))
    const y=ground.at(edge*u,edge*v)
    for(let j=0;j<radii.length;j++){
      const radius=radii[j]
      // Stagger the outer rings within their neighbours. A single
      // radial strip otherwise samples the same flank on every row.
      const jitter=extension&&j>0&&j<(site==='rock'?92:50) ? (radii[j+1]-radius)*.57*(hash4(i,j,721)[0]-.5) : 0
      const d=radius+jitter, x=u*(edge+d), z=v*(edge+d)
      const ridge=swellNoise(x*.21,z*.21,871)
      const grain=swellNoise(x*1.1,z*1.1,872)
      const shoulder=Math.min(1,d/1.6)
      const near=(woods?.84:.43)*ridge+.21*grain+.09*swellNoise(5*x,5*z,874)
      const hill=.48*swellNoise(.073*x,.073*z,873)+.32*ridge+.2*grain
      // Continue the road into a bend behind an eroding bank.
      const axis=curb ? curb(x,z)+.088*d*d : 0
      const pavement=curb ? smooth(.03,.25,axis)*(1-smooth(.2,5,d+3*grain)) : 0
      const berm=curb ? smooth(.1,2.4,d)*smooth(.14,.84,grain)*(1-smooth(4,8,d)) : 0
      let height=.19*berm*(1-pavement)+y*Math.exp(-d*.15)+shoulder*(near-.38)
        +d*(.17*hill-.092)+Math.exp(-((d-13)**2)/14)*(1.26*hill)
        -(j===0?.077:0)
      if(!legacy){
        // Sink the apron behind the first ridge. Separate ranges overlap
        // in projection instead of extruding the square boundary to infinity.
        height=height*(1-smooth(1,6,d))-.084*d
      }
      if(open){
        // Roll the terrain into low, overlapping banks. Sample horizontal
        // world space across the square join so no radial streaks remain.
        const undulation=swellNoise(.076*x,.081*z,seed)
        const drift=swellNoise(.21*x+.07*z,.26*z,seed+7)
        const back=smooth(.3,8,d)
        height+=back*(.084*d-.28+.67*undulation+.35*drift+.21*grain)
      }
      if(extension && d<11){
        const blend=smooth(3,10.5,d)
        const reliefY=relief(x,z)
        const bed=site==='lava' ? .74*reliefY+.11*grain+.036 : .11*Math.tanh(5*reliefY)+.22*grain-.16
        const follow=y+(bed-y)*smooth(0,.27,d)
        height=follow+(height-follow)*blend-(j===0?.077:0)
      }
      if(site==='rock'){
        // Broken cuestas cross the view behind the near shelves.
        const strike=.78*z+.46*x+.94*ridge
        const rise=.5+.5*Math.tanh(4*Math.sin(strike*1.23))
        const scarp=.32*grain+.65*rise+1.57*swellNoise(.15*x,.14*z,873)
        height+=.73*smooth(5,12,d)*(scarp-.31)*(1-smooth(15,26,d))
      }
      if(boundary){
        // Spill an irregular bank over the edge rather than ending
        // the paving at the first row of the surrounding mesh.
        const reach=1.2+1.68*ridge+.49*grain
        const rise=smooth(.07,2.4,d)*(1-smooth(2.5,6,d))
        const inward=Math.min(.38*size,reach)*(1-smooth(0,2.3,d))
        height+=rise*(.17+.48*ridge+.42*grain)
        // Bury the toe on the uphill side as well as downhill.
        height-=.22*(1-smooth(0,.68,d))
        pos.push(x-u*inward,height+.19*(grain-.5),z-v*inward)
      }else pos.push(x,height,z)
      if(extension) uv.push(.39*x+.21*height,.43*z+.43*height)
      else if(boundary) uv.push(pos[pos.length-3]*.71,pos[pos.length-1]*.71+height*.31)
      else uv.push(x*.19,z*.19+height*.09)
      color.setHex(site==='rock'?0x756f61:woods?0x47452b:open&&site==='lava'?0x999250:0x70664d).lerp(distant,Math.min(1,d/(open?32:12)))
      color.multiplyScalar(.27+1.12*grain+.36*ridge)
      if(boundary) color.lerp(mossTint,.48+.38*ridge)
      if(extension){
        const cleft=1-smooth(-.04,.17,height+.1*(grain-.5))
        color.multiplyScalar((1-.38*cleft)*(.57+.44*ridge))
      }
      if(curb) color.lerp(road,pavement)
      rgb.push(color.r,color.g,color.b)
      if(j){
        const a=i*radii.length+j, b=((i+1)%segments)*radii.length+j
        faces.push(a-1,b-1,a,a,b-1,b)
      }
    }
  }
  // Tie the wet toe to the stone and grow bent rushes on the bank.
  // Reuse the displaced vertex coordinates so no stalk floats above it.
  if(boundary){
    for(let i=0;i<segments;i++){
      // Rear rushes cannot enter the fixed view or shadow its paving.
      if(pos[i*radii.length*3+2]>0 && size<20) continue
      const clump=swellNoise(i*.041,1,seed)
      for(let j=5;j<=11;j++){
        const a=(i*radii.length+j)*3
        const [u,v,w,t]=hash4(i,j,seed)
        const b=(((i+1)%segments)*radii.length+j)*3
        const sample=k=>pos[a+k]*(1-u)*(1-v)+u*pos[b+k]+(1-u)*v*pos[a+k-3]
        const x=sample(0), y=sample(1), z=sample(2)
        const wet=swellNoise(x*3,z*3,84)
        if(clump+.46*wet+.51*w<.83) continue
        for(let n=0;n<9;n++){
          const k=2.4*n+17*w
          const h=(.05+.49*clump*t)*(.72+.34*Math.sin(13*k+j))
          const dx=Math.cos(k),dz=Math.sin(k)
          const b=pos.length/3
          pos.push(x,y-.04,z, x+.16*h*dx-.017*dz,y+.53*h,z+.16*h*dz+.017*dx,
            x+.16*h*dx+.017*dz,y+.53*h,z+.16*h*dz-.017*dx,x+.74*h*dx,y+h*(.68+.26*dx),z+.74*h*dz)
          faces.push(b,b+1,b+2,b+1,b+3,b+2)
          for(const g of [.18,.62,.94,1.43]){
            rgb.push(g*(.055+.13*wet),g*.162,g*.037)
            uv.push(x+g,z)
          }
        }
      }
    }
  }
  const bank=new T.BufferGeometry()
  bank.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  bank.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  bank.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  bank.setIndex(faces)
  bank.computeVertexNormals()
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:ground.uniforms.gNoise.value})
  material.onBeforeCompile=shader=>{
    if(site==='rock'){
      shader.vertexShader='varying vec3 bedPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bedPoint=position;')
      shader.fragmentShader='varying vec3 bedPoint;\n'+shader.fragmentShader
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 soil=texture2D(map,vMapUv).rgb;
      #if defined(MOSS_OUTER_BEDS) && !defined(MOSS_SCARP)
      vec3 apronGrit=texture2D(map,13.7*vMapUv+soil.gb*.4).rgb;
      float fissure=smoothstep(.57,.74,.62*soil.r+.29*apronGrit.b+.21*soil.g);
      float stain=texture2D(map,vMapUv*2.7+.23*soil.gb).r;
      diffuseColor.rgb*=max(.15,.43+1.61*apronGrit.r-.72*fissure+.71*(stain-.5));
      #endif
      #ifdef MOSS_SCARP
      float level=bedPoint.y+.14*bedPoint.x-.11*bedPoint.z;
      vec3 bedGrain=texture2D(map,bedPoint.xz*1.35).rgb;
      float beds=texture2D(map,vec2(bedPoint.x*.19,level*.84)+.11*bedGrain.rg).r;
      // Lambert applies vertex tint after map_fragment. Keep only the
      // variation here so the foreground apron is not multiplied twice.
      diffuseColor.rgb*=max(.25,.06+1.36*beds+.91*bedGrain.b);
      float ledge=abs(fract(level*2.7+.31*bedGrain.r+.53*beds)-.5);
      diffuseColor.rgb*=1.-.47*smoothstep(.35,.68,bedGrain.g)*(1.-smoothstep(.017,.12,ledge))
        *(1.-smoothstep(.17,.5,fwidth(level)*2.7));
      soil=bedGrain;
      #endif
      float fleck=texture2D(map,vMapUv*5.7).g;
      diffuseColor.rgb*=.31+.8*soil.r+.62*fleck;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.18,.16),
        .39*smoothstep(.57,.84,soil.g+.24*(fleck-.5)));
    `)
  }
  const apron=new T.Mesh(bank,material)
  if(extension){
    material.defines={MOSS_OUTER_BEDS:1}
    if(site==='rock') material.defines.MOSS_SCARP=1
    apron.receiveShadow=true
  }
  if(boundary) apron.receiveShadow=apron.castShadow=true
  scene.add(apron)
}
