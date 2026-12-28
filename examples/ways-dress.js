// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { windrows, bankProfile } from "./ways-meadow.js"
import { rootBed } from './ways-roots.js'
import { basalt, heather, screeBed } from "./ways-heath.js"
import { stake, stock, blade, shoots, canopy, armHeight, rowShoot } from "./ways-vines.js"
import { addCells } from './ways-batches.js'
import { cultivated, rowOffset } from './ways-rows.js'
import { contactAtlas } from './ways-contact.js'
import { crownSpray, tree, spray, leafGeometry, trunk, tuft, fern, ivy, twigFan } from './ways-trees.js'
import { crossing, wornTread, deckBoard, kerb } from './ways-footing.js'
import { noiseTexture } from '../src/textures.js'
import * as T from 'three'
import { swellNoise as noise } from '../src/surfaces/base.js'

export function dress(scene,id,ways,low,height,material,centre,iceMask,stand,wind) {
  const stamp=contactAtlas(material,low,height)
  const noiseMap=noiseTexture()
  let boardMap
  let rootMaterial
  let seed = 155
  const rand = ()=> (seed = seed*16807%2147483647)/2147483647
  const dummy = new T.Object3D(), colour = new T.Color()
  const batches = Array.from({length:15},()=>[])
  function put(type,x,y,z,w,h,d,c,turn=0,lean=0,pitch=0) {
    if(type===2 || (!id && type>=9 && type<=10)) stamp(x,z,w*1.95,d*1.95,.84)
    if(type===5) stamp(x,z,d*1.32,d*1.32,.42)
    if(type===0 || type>=7 && type<=10 && id===3) stamp(x,z,w*.94,d*1.48,.5)
    dummy.position.set(x,y,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(pitch,turn,lean,'YXZ')
    dummy.updateMatrix()
    batches[type].push([dummy.matrix.clone(),colour.set(c).multiplyScalar(.78+rand()*.34).clone()])
  }

  const deck = z => .49-.009*z
  if (!id) {
    // Connect offsets on each bend with sleepers and low kick rails.
    for(let i=-206;i<207;i+=2){
      const start=i*.145, end=Math.min(i+2,207)*.145
      const x0=centre(start), x1=centre(end), z=(start+end)*.5
      const length=Math.hypot(end-start,x1-x0), yaw=Math.atan2(x1-x0,end-start)
      for(const side of [-1,1]){
        put(0,(x0+x1)/2+side*.597,deck(z)-.145,z,.107,.145,length+.018,0x594637,yaw)
        put(0,(x0+x1)/2+side*.725,deck(z)+.028,z,.072,.062,length+.008,0xa59a84,yaw)
      }
    }
    for(let i=-206;i<207;i++){
      const z=(i+.5)*.145, x=centre(z)
      const weather=noise(i*1.7,0,350)
      const age=noise(i*.81,18,202)
      const tone=age<.24?0x998473:age<.46?0xbba68c:age<.69?0xbab5a8:0x918f87
      put(weather<.32?11:weather<.61?12:weather<.78?13:14,x,deck(z)-.04,z,1.54,.08,(.136+.004*noise(i,0,391))*Math.hypot(1,.009),tone,0,0,Math.atan(.009))
      for(const side of [-1,1]){
        put(1,x+side*.64,deck(z),z,.012,.008,.012,0x514b44)
        if(i%12===0) put(0,x+side*.6,deck(z)-.8,z,.12,1.5,.12,0x544336)
      }
    }
  }
  if(id===1) {
    for(let row=-9;row<=9;row++) {
      if(!row) continue
      const axis=z=>row*2.7+rowOffset(z)
      let previous
      for(let z=-29;z<30;z+=1.05+rand()*.41) {
        const x=axis(z), y=height(x,z)
        const prior=previous
        if(previous){
          const dx=x-previous.x, dz=z-previous.z, dy=y-previous.y
          for(const level of [.65,1.25]){
            const spans=Math.abs(row)===1?4:1
            const sag=.018+.024*noise(x,z,173)
            const saved=seed
            for(let j=0;j<spans;j++){
              const a=j/spans,b=(j+1)/spans,t=(a+b)*.5
              const start=previous.y+dy*a-4*sag*a*(1-a)
              const end=previous.y+dy*b-4*sag*b*(1-b)
              const run=Math.hypot(dx,dz)/spans
              put(1,previous.x+dx*t,level+(start+end)*.5,previous.z+dz*t,
                .004,Math.hypot(run,end-start)+.002,.004,0x77766b,
                Math.atan2(-dz,dx),-Math.atan2(run,end-start))
            }
            seed=saved
            rand()
          }
        }
        if(!previous || previous.post===false){
          // Pass through the upper wire, then find the actual soil under
          // the inclined foot. Sink the end below even a slumped furrow.
          const lean=Math.sign(row)*(.046+.092*rand())
          const top=y+1.41+.34*noise(x,z,24)
          const axisAt=h=>x+(y+1.25-h)*Math.tan(lean)
          const baseX=axisAt(height(axisAt(y),z))
          const bottom=height(baseX,z)-.19, mid=(top+bottom)/2
          const width=.056+.042*noise(x,z*3,78)
          put(0,axisAt(mid),mid,z,width,(top-bottom)/Math.cos(lean),.074,
            noise(x*4,z,87)>.56?0x897358:0x675a4b,Math.sin(z*12)*.15,lean)
          stamp(baseX,z,.173,.161,.84)
          for(const h of [.65,1.25]){
            const tie=axisAt(y+h)
            put(1,tie,y+h,z,.053,.019,.053,0x514433,0,lean)
            put(1,(x+tie)/2,y+h,z,.006,Math.abs(x-tie)+.055,.006,0x53463c,0,1.57)
          }
        }
        previous={x,y,z,post:!previous?.post}
        stamp(x,z,.27,.25,.78)
        // Train a crooked leader onto the lower wire, then fork along it.
        const bend=.09*Math.sin(z*12+row)
        const cane=(u,v,w,X,Y,Z,r)=>put(1,x+(u+X)/2,y+(v+Y)/2,z+(w+Z)/2,
          r,Math.hypot(X-u,Y-v,Z-w)+r,r,0x563925,Math.atan2(w-Z,X-u),
          -Math.atan2(Math.hypot(X-u,Z-w),Y-v))
        const girth=.033+.029*noise(x*2,z*4,51)
        put(girth>.048?10:7,x,y+.298,z,girth,.83,girth*(.62+.49*rand()),0x563925,z*17)
        for(const side of [-1,1]){
          const spans=Math.abs(row)===1?6:1
          for(let k=0;k<spans;k++){
            const a=k/spans,b=(k+1)/spans
            cane(bend*a,armHeight(a,bend,side),side*.44*a,
              bend*b,armHeight(b,bend,side),side*.44*b,.036-.019*a)
          }
          cane(bend,.72,side*.44,-bend,1.29,side*.34,.011)
        }
        const vigour=noise(x*.65,z*.57,77)
        if(Math.abs(row)===1){
          // Extra petiole geometry must not move subsequent planting sites.
          const link=(...args)=>{
            const saved=seed
            cane(...args)
            seed=saved
          }
          if(prior && vigour>.37){
            // The final quarter of the wire is a straight chord of the sag.
            const sag=.018+.024*noise(x,z,173)
            let u=-bend,v=1.29,w=-.34
            for(let k=0;k<=19;k++){
              const t=.153-.083*k/19, a=k*.71
              const U=(prior.x-x)*t+.012*Math.cos(a)
              const V=1.25+(prior.y-y-3*sag)*t+.012*Math.sin(a)
              const W=(prior.z-z)*t
              link(u,v,w,U,V,W,.0031-.0014*k/19)
              u=U; v=V; w=W
            }
          }
          shoots(put,cane,rand,x,y,z,bend,vigour,link)
          canopy(put,cane,rand,x,y,z,bend,vigour,link)
          continue
        }
        const count=4+Math.floor(6*vigour)
        for(let j=0;j<count;j++){
          const w=.88*((j+rand())/count-.5), t=Math.abs(w)/.44
          const span=.38+vigour*.59+rand()*.31
          put(4,x+bend*t,y+armHeight(t,bend,Math.sign(w)),z+w,
            .86,span,.86,rand()<.4?0x9dae49:0x647d36,rand()*6.28,rand()*.95-.475)
        }
      }
    }
  }
  if(id===2) {
    // Low rail beside the flagstone edge. Leave the corner shortcuts open.
    for(const side of [1]){
      const x=side*1.98
      for(const [from,to] of [[-28,.25],[5.3,28]]){
        let last
        const n=Math.ceil((to-from)/1.9)
        for(let i=0;i<=n;i++){
          const z=from+(to-from)*i/n, y=height(x,z)
          put(1,x,y+.31,z,.028,.72,.028,0x35473d)
          stamp(x,z,.15,.15,.74)
          if(last){
            const dz=z-last.z, dy=y-last.y, mid=z-dz/2
            for(const h of [.19,.61]) put(1,x,y+h-dy/2,mid,
              h>.5?.024:.008,Math.hypot(dz,dy),h>.5?.024:.008,
              0x30433a,-Math.PI/2,-Math.atan2(dz,dy))
            for(let k=0;k<3;k++){
              const v=z-dz*(k+.5)/3
              const pitch=-Math.atan2(height(x,v+.28)-height(x,v-.28),.56)
              put(0,x,height(x,v)-.022,v,.145,.128,dz/3-.012,0x867969,0,0,pitch)
            }
          }
          last={y,z}
        }
      }
    }
  }
  if(id===3) {
    const roots=rootBed()
    for(const side of [-1,1]) for(let z=11+side*1.35;z>-21;z-=3+rand()*5) {
      const x=centre(z)+side*(1.74+rand()*.65)
      const r=.23+rand()*.24
      tree(put,rand,x,height(x,z),z,r,6+rand()*3,id)
      stamp(x,z,r*3.3,r*3.3,.96)
      roots.collar(x,z,r,height)
      // Fallen blades lodge in the sheltered pockets between buttresses.
      const saved=seed
      for(let j=0;j<68;j++){
        const a=rand()*6.28, reach=r*(1.07+.55*rand())
        const u=x+reach*Math.cos(a), v=z+reach*Math.sin(a)
        if(noise(u*4,v*4,752)<.41) continue
        const yaw=a+rand()-.5, du=.05*Math.sin(yaw), dv=.05*Math.cos(yaw)
        const rise=height(u+du,v+dv)-height(u-du,v-dv)
        put(5,u,height(u,v)+.008,v,.028,.032,.053,rand()<.4?0x98652d:0x613219,yaw,.13,-Math.atan2(rise,.1))
      }
      seed=saved
      for(let j=0;j<7;j++) roots.trace(x,z,r,side,height,stamp,rand)
    }
    const bark=new T.MeshStandardMaterial({color:0x514539,bumpMap:noiseMap.clone(),bumpScale:.023})
    rootMaterial=bark
    bark.defines={MOSS_FOOT:1}
    bark.bumpMap.repeat.set(1.7,2.4)
    const mesh=new T.Mesh(roots.geometry(),bark)
    const crown=mesh.geometry.attributes.position
    const normal=mesh.geometry.attributes.normal
    const nap=new Float32Array(crown.count)
    for(let i=0;i<crown.count;i++){
      const x=crown.getX(i), y=crown.getY(i), z=crown.getZ(i)
      const damp=noise(x*4+y,z*4,796)+.21*normal.getY(i)
      const amount=Math.max(0,Math.min(1,(damp-.51)*3.6))
      const lift=amount*(.007+.019*noise(x*28,z*28,803))
      nap[i]=amount
      crown.setXYZ(i,x+lift*normal.getX(i),y+lift*normal.getY(i),z+lift*normal.getZ(i))
    }
    mesh.geometry.setAttribute('nap',new T.BufferAttribute(nap,1))
    mesh.geometry.computeVertexNormals()
    mesh.castShadow=mesh.receiveShadow=true
    scene.add(mesh)
  }
  if(id===2) {
    // Older secondary rows run past the crossing with irregular gaps.
    for(const side of [-1,1]) for(let row=0;row<3;row++){
      for(let z=-29;z<30;z+=4.7+rand()*3.8) {
        const x=side*(9.6+row*6+rand()*2.2)
        if(ways.mask(x,z)>.02 || rand()<.13) continue
        const radius=.23+rand()*.36
        stamp(x,z,radius*4,radius*4,.94)
        tree(put,rand,x,height(x,z),z,radius,6.8+rand()*5.4,2)
      }
    }
  }
  const outerTree=id===3?(kind,...args)=>put(kind===6?12:kind,...args):put
  if(id>=2) for(let i=0;i<(stand?stand.trees.length:320);i++) {
    const park=id===2
    const z=stand?stand.trees[i].z:park?Math.floor(i/2)*5-29:rand()*60-30
    if(z>30) break
    const x=stand?stand.trees[i].x:park?(i%2?4:-4)+rand()*.54:rand()*60-30
    if(Math.abs(x-centre(z))<1.6 || (id===4 && x>-7 && x<20) || ways.mask(x,z)>.1) continue
    const y=height(x,z), r=stand?stand.trees[i].r:.065+.31*rand()**1.5, h=(park?6:4)+rand()*5
    stamp(x,z,r*4,r*4,.97)
    tree(outerTree,rand,x,y,z,park?r+.11:r,h,id)
    if(park){
      // A mower misses short crescents around each flared base.
      const saved=seed
      for(let j=0;j<124;j++){
        const a=j*2.4, miss=noise(x+Math.cos(a),z+Math.sin(a),584)
        const reach=(r+.11)*1.24+rand()*.41*miss
        const u=x+reach*Math.cos(a),v=z+reach*Math.sin(a)
        if(ways.mask(u,v)>.18) continue
        put(3,u,height(u,v)-.009,v,.089,.056+.22*miss*rand(),.115,miss>.54?0x708735:0x536325,a)
        stamp(u,v,.12,.13,.23)
      }
      seed=saved
    }
    if(park) for(let runner=0;runner<21;runner++){
      const phase=rand()*6.28, length=.31+.76*rand()
      const climb=.18+.49*rand()
      let lastX=x,lastY=y+climb,lastZ=z
      for(let k=0;k<17;k++){
        const t=k/16, a=phase+.21*Math.sin(t*7+runner)
        const radius=r+.14+t*length
        const u=x+Math.sin(a)*radius,v=z+Math.cos(a)*radius
        const lift=.021+climb*Math.exp(-t*9)
        const size=.034+.052*(1-t)+.014*rand()
        const base=height(u,v)+lift
        const dx=u-lastX, dy=base-lastY, dz=v-lastZ
        put(1,u-dx*.5,base-dy*.5,v-dz*.5,.0035,Math.hypot(dx,dy,dz)+.003,.0035,
          0x4c5122,Math.atan2(-dz,dx),-Math.atan2(Math.hypot(dx,dz),dy))
        lastX=u
        lastY=base
        lastZ=v
        put(7,u,height(u,v)+lift,v,size,size,size,
          t>.68?0x7d913a:rand()<.37?0x50672b:0x365225,a+(k%2?1:-1)*.84,rand()*.58-.29,lift*1.8)
        stamp(u,v,size*1.55,size*1.55,.47)
      }
    }
    for(let j=0;j<9;j++){
      const a=rand()*6.28, u=Math.cos(a), v=-Math.sin(a)
      if(!park) {
        const length=.42+rand()*.97
        const cover=id===5?.09+.05*noise(x,z,88):id===3?.052:0
        let last=y+.055-cover
        for(let k=1;k<=5;k++){
          const t=length*k/5, X=x+u*t, Z=z+v*t
          const next=height(X,Z)+.04-.024*k-cover*(1+.46*Math.sin(k+a))
          const radius=r*(.34-.063*k)
          if(next+radius<height(X,Z) && last+radius<height(X-u*length*.2,Z-v*length*.2)){
            last=next
            continue
          }
          put(1,X-u*length*.1,(last+next)/2,Z-v*length*.1,radius,
            Math.hypot(length*.2,next-last)+.045,radius,0x53412d,a,-Math.atan2(length*.2,next-last))
          last=next
        }
      }
    }
  }
  if(id>=2 && id!==5) for(let j=0;j<320;j++){
    const a=rand()*6.28, x=Math.cos(a)*31, z=Math.sin(a)*31
    if(id===4 && x>4) continue
    const s=2+rand()*6
    put(4,x,s*.28,z,s,s,1,0x435534,rand()*6,rand()*3)
  }
  if(id===4) {
    for(let k=0;k<470;k++){
      const z=rand()*60-30, x=18+rand()*5
      const w=.76+rand()*2.2
      put(4,x,height(x,z)+w*.23,z,w,w,1,0x69743f,rand()*6,rand()*2)
    }
    // Wooded spit screens the far edge of the navigable patch.
    for(let i=0;i<190;i++){
      const x=rand()*29, z=-29+1.6*Math.sin(x*.45)+rand()
      const h=1.6+noise(x*.18,z*.32,7)*4.5
      put(4,x,h*.26-.3,z,h,h,1,0x596943,rand()*3,rand()*3)
    }
    // Reed colonies stop at deep water. Gravel accumulates in exposed gaps.
    for(let i=0;i<(low?11500:26500);i++){
      const x=1.6+rand()*5.6,z=rand()*57-29
      const y=height(x,z)
      if(y<-.82 || y>-.37) continue
      const stand=noise(x*1.26,z*.65,311)
      if(stand>.45){
        const h=.29+stand*.81*rand(), lean=rand()*.21
        put(3,x,y,z,.18,h,.19,rand()<.37?0xa38a45:0x68723b,rand()*6,lean)
        if(h>.71 && stand>.58){
          const length=h*1.1, head=.11+.032*stand
          const dx=-Math.sin(lean), dy=Math.cos(lean)
          put(1,x+dx*length*.5,y+dy*length*.5,z,.005,length,.005,0x897741,0,lean)
          const seat=length+head*.39
          put(8,x+dx*seat,y+dy*seat,z,.014,head,.014,0x643e21,0,lean)
        }
      } else if(y>-.62){
        const r=.009+.098*rand()**3
        put(2,x,y-.22*r,z,r,.61*r,.8*r,0x665848,rand()*6)
      }
    }
    // Rushes clump along damp shelves on the opposite bank.
    const saved=seed
    for(let i=0;i<6300;i++){
      const x=14+rand()*6,z=rand()*58-29,y=height(x,z)
      if(y<-.78 || y>.25) continue
      const colony=noise(x*.62,z*.37,516)
      if(colony<.36) continue
      put(3,x,y-.03,z,.51,.28+.89*colony,.48,colony>.61?0x536329:0x918046,rand()*6)
    }
    seed=saved
    const ripple = noiseMap.clone()
    ripple.repeat.set(6,23)
    const river = new T.Mesh(new T.PlaneGeometry(30,60,90,200),
      new T.MeshStandardMaterial({color:0x71899a,roughness:.29,bumpMap:ripple,bumpScale:.036}))
    const positions=river.geometry.attributes.position
    for(let k=0;k<positions.count;k++){
      const x=positions.getX(k), z=positions.getY(k)
      positions.setZ(k,.034*noise(x*.9,z*2.7,62)+.016*Math.sin(z*7+x*.7))
    }
    river.geometry.computeVertexNormals()
    const profile=bankProfile(T,batches[4])
    river.material.onBeforeCompile=shader=>{
      shader.uniforms.bankProfile={value:profile}
      shader.fragmentShader="uniform sampler2D bankProfile;\n"+shader.fragmentShader
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 flow=vBumpMapUv;
        float wave=texture2D(bumpMap,flow).g;
        float ripple=texture2D(bumpMap,flow*vec2(4.,9.)+wave*.38).r;
        float sparkle=smoothstep(.71,.91,ripple+.25*(wave-.5));
        float shoal=1.-smoothstep(.11,.18,vBumpMapUv.x/6.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.078,.103,.071),shoal);
        diffuseColor.rgb*=.47+.47*wave+.58*ripple;
        float grazing=pow(1.-abs(inverseTransformDirection(normalize(vViewPosition),viewMatrix).y),3.);
        vec3 reflection=mix(vec3(.26,.39,.48),vec3(.76,.81,.82),grazing);
        vec3 sight=inverseTransformDirection(normalize(vViewPosition),viewMatrix);

        vec2 water=vec2(5.*flow.x,30.-60.*flow.y/23.);
        // Intersect the two bank profiles with a locally reflected ray.
        // Crests refract around the shallower inside bank.
        float a=water.y*22.+water.x*5.2+wave*4.;
        float b=water.y*9.7-water.x*11.+ripple*1.6;
        float fade=1.-smoothstep(.7,3.8,max(fwidth(a),fwidth(b)));
        vec2 tilt=vec2(.024,-.062)*cos(a)*fade+vec2(.038,.031)*cos(b)*fade;
        tilt+=(vec2(wave,ripple)-.5)*.084;
        vec3 ray=reflect(-sight,normalize(vec3(tilt.x,1.,tilt.y)));
        ray.y=max(.001,ray.y);
        vec2 dist=vec2(19.-water.x,water.y+28.)/max(vec2(.001),vec2(ray.x,-ray.z));
        float jitter=.003*(wave-.5);
        vec2 along=vec2((water.y+ray.z*dist.x+30.)/120.,.5+(water.x+ray.x*dist.y)/60.);
        vec2 altitude=dist*ray.y/16.+.19*(ripple-.5)+.047*(wave-.5);
        float sideTree=texture2D(bankProfile,vec2(max(.01,along.x+jitter),altitude.x)).a;
        float endTree=texture2D(bankProfile,vec2(along.y+jitter,altitude.y)).a;
        float trees=mix(sideTree,endTree,smoothstep(-5.,5.,dist.x-dist.y));
        trees*=.69*(1.-smoothstep(.52,.98,min(altitude.x,altitude.y)));
        trees*=smoothstep(0.,2.,water.x+ray.x*min(dist.x,dist.y));
        trees*=(1.-smoothstep(27.,30.,water.y+ray.z*min(dist.x,dist.y)))*(1.-smoothstep(18.,19.,water.x));
        diffuseColor.rgb*=1.-.78*trees;
        reflection=mix(reflection,vec3(.055,.078,.039),trees);
        totalEmissiveRadiance+=reflection*(.13+.14*ripple)*grazing;
        diffuseColor.rgb+=sparkle*.45;
      `)
    }
    river.rotation.x=-Math.PI/2
    river.position.set(15,-.61,0)
    river.receiveShadow=true
    scene.add(river)
  }
  if(id===4) windrows(T,scene,height,ways,rand,low,centre,stamp)
  if(id===4) for(let j=0;j<(low?1500:4500);j++) {
    const z=rand()*40-20, row=1+Math.floor(rand()*3)
    const x=-1.85*row+.32*Math.sin(.53*z)+.46*(rand()+rand()-1)
    if(ways.mask(x,z)>.25) continue
    if(rand()<.94) {
      const u=x+.65
      for(let k=0;k<3;k++){
        const a=k*2.094
        put(2,u+Math.cos(a)*.016,height(u,z)+.036,z+Math.sin(a)*.016,.016,.005,.014,0x658337,-a,.35)
      }
    }
  }
  // Wind traps leaves against the lip of the larger thaw basin.
  if(iceMask) for(let i=0;i<18;i++){
    const a=i*2.4, r=.14+.26*noise(i,2,71)
    const x=.67+Math.sin(a)*r, z=11.82+Math.cos(a)*r*1.35
    if(iceMask(x,z)<.38) continue
    put(5,x,height(x,z)-.001,z,.025,.02,.048,i%3?0x935028:0x583123,a,.15)
  }
  const sample = {}
  const settle=id?null:screeBed()
  for(let i=0;i<(low?24000:76000);i++){
    const x=(rand()-.5)*17, z=rand()*42-22
    ways.sample(x,z,sample)
    const y=height(x,z), patch=noise(x*1.2,z*1.2,12)
    if(id===1 && rand()<cultivated(x,z)){
      const r=.009+.062*rand()**3
      put(2,x,y-.22*r,z,r,r*.75,r*.87,patch>.5?0x76513c:0x9b8168,rand()*6)
      continue
    }
    if(id===4 && y<-.63) continue
    // Stagger short regrowth along the worn shoulder below standing grass.
    if((id===2 || id===4) && sample.wear>.025 && sample.wear<.56 && patch>.34){
      const recovery=(.56-sample.wear)*patch
      const rake=Math.atan2(centre(z+.2)-centre(z-.2),.4)
      for(let j=0;j<3;j++){
        const angle=i*2.4+j*2.1, reach=.035*j
        const u=x+reach*Math.cos(angle),v=z+reach*Math.sin(angle)
        put(3,u,height(u,v)-.003,v,.047,.015+recovery*(id===2?.11:.26),.086,
          recovery>.15?0x788235:0xa08c51,rake+.42*Math.cos(angle),.32*sample.wear)
      }
      stamp(x,z,.09,.13,.32)
    }
    if(id===4){
      const offset=x-centre(z)
      const dry=Math.abs(offset)+.28*(patch-.5)
      if(dry<.99 && sample.wear<.68){
        const scale=.035+.13*patch
        const hue=rand()<.44?0xa58055:0x906337
        const lay=Math.atan2(centre(z+.3)-centre(z-.3),.6)
        put(7,x,y+.002,z,scale*1.55,.026+rand()*.082,scale*1.82,hue,lay+rand()*1.14-.57+2*(patch-.5))
        if(dry<.74 || rand()<.58) continue
      }
    }
    // Submerge the midrib in the same melt pools used by the ice layer.
    if(iceMask && patch>.54 && sample.wear>.08){
      const wet=iceMask(x,z)
      if(wet>.08 && wet<.77){
        const dx=iceMask(x+.05,z)-wet, dz=iceMask(x,z+.05)-wet
        const turn=Math.atan2(-dz,dx)
        const saved=seed
        for(let j=-1;j<=1;j++){
          const u=x-j*.047*Math.sin(turn), v=z+j*.047*Math.cos(turn)
          put(5,u,height(u,v)+.004,v,.018,.02,.043,j?0x69391e:0xa7632c,turn+.45*Math.sin(i+j),.24)
        }
        seed=saved
      }
    }
    if(iceMask && iceMask(x,z)>.42 && noise(x*9,z*6,315)>.69){
      const angle=patch*12, dx=.045*Math.sin(angle), dz=.045*Math.cos(angle)
      const slope=height(x+dx,z+dz)-height(x-dx,z-dz)
      put(5,x,y-.002,z,.022,.016,.047,patch>.5?0x864b22:0x493327,angle,.13,-Math.atan2(slope,.09))
    }
    if(id===5 && patch>.78 && sample.wear<.15 && rand()<.09) {
      const r=.016+rand()**3*.045
      put(2,x,y,z,r,.78*r,r*.83,0x645344)
      put(2,x-.003,y+.43*r,z,r*.89,.45*r,r*.76,0xe3e6de)
    }
    if(id===2 && x>2.42 && x<2.96 && z>4 && patch>.42) {
      for(let k=0;k<8;k++) put(2,x+rand()*.16,y+.016+rand()*.046,z+rand()*.17,.043,.012,.051,0x59712c,rand()*6,rand()-.5)
    }
    if(id===2 && x<0 && sample.wear>.04 && sample.wear<.43 && patch>.35){
      put(3,x,y,z,.082,.054*patch,.086,0x77873d,patch*6)
      stamp(x,z,.075,.08,.28)
    }
    if(id===2 && sample.wear>.02 && sample.wear<.68) {
      for(let j=0;j<9;j++) {
        const u=x+rand()*.32-.16,v=z+rand()*.32-.16
        put(5,u,height(u,v)+.002,v,.017,.024,.039,rand()<.5?0x86412a:0xaa763e,rand()*6,rand()*.32-.16)
      }
    }
    if(rand()<sample.litter*(id===5?.15:1)) put(5,x,y+.003,z,.024,.036,.054,rand()<.5?0x975320:0x67452a,rand()*6,rand()-.5)
    if(rand()<sample.wear*.29) {
      const r=.004+.045*rand()**4
      put(2,x,y,z,r,.57*r,r*.81,id===5?0xb7b4ab:0x857663,rand()*6)
    }
    if((id===3 || id===4) && sample.growth>.25 && patch>.44) {
      const h=patch*sample.growth
      const colony=id===3?noise(x*.92,z*.92,301):0
      if(colony>.38 && patch>.47 && rand()<(low?.15:.055)){
        const radius=.145+.31*rand()
        put(11,x,y,z,radius,radius*.87,radius,patch>.67?0xa4a248:0x708735,rand()*6)
        stamp(x,z,radius*.82,radius*.82,.64)
        continue
      }
      if(colony>.58){
        const spread=.08+.21*h
        put(3,x,y,z,spread,.09+.29*h,spread,patch>.65?0x99a34d:0x5e7336,rand()*6)
        stamp(x,z,spread*.62,spread*.62,.44)
        continue
      }
      const broad=colony>.37
      for(let k=0;k<8;k++){
        const a=k*2.4+rand(), age=k/7, scatter=rand()
        const length=(id===3?.73:1)*(broad?.048:.071)*(.49+.63*age+.23*scatter)
        const reach=id===3?length:scatter*h*.32
        const u=x+Math.cos(a)*reach,v=z-Math.sin(a)*reach
        const yaw=a+Math.PI/2, du=length*Math.cos(a), dv=-length*Math.sin(a)
        const start=height(u-du,v-dv), end=height(u+du,v+dv)
        const lift=.006+.026*reach+(id===3?.036*(1-age)**2:0)
        put(5,u,(start+end)*.5+lift,v,(id===3?.69:1)*(broad?.044:.029)*(.63+.44*age),.031,length,
          id===3 && k<2?(rand()<.5?0x667835:0x526321):broad?(rand()<.4?0x667339:0x344c24):patch>.74?0xa38a42:rand()<.4?id===3?0x51672d:0x799142:0x4c6629,yaw,rand()*.46-.23,-Math.atan2(end-start+lift*2,2*length))
      }
    }
    if(rand()>sample.growth*patch*1.42 || id===5 || id===3) continue
    if(!id) {
      const rock=noise(x*.45,z*.45,39)
      if(rock>.68 || (rock>.51 && patch>.72)){
        const r=settle(x,z,.011+rand()**3*.25)
        const shape=rand()<.33?9:rock>.76?10:2
        put(shape,x,y-(shape===9?.14:.31)*r,z,r,r*(.66+.48*patch),r*(.52+patch),patch>.62?0x51483c:0x393435,rand()*6,rand())
        if(r>.09){
          const slope=Math.atan2(height(x,z-.15)-height(x,z+.15),height(x-.15,z)-height(x+.15,z))
          for(let k=0;k<14;k++){
            const angle=slope+(rand()-.5)*3.9, reach=r*(.72+2.8*rand()**2)
            const u=x+reach*Math.cos(angle),v=z+reach*Math.sin(angle)
            if(Math.abs(u-centre(v))<.82) continue
            const size=.004+r*.32*rand()**3
            put(8,u,height(u,v)-size*.18,v,size,size*.59,size*(.47+rand()),
              rand()<.4?0x635749:0x413b36,rand()*6,rand()*.83)
            stamp(u,v,size*1.76,size*1.64,.72)
          }
        }
      }
    }
    else {
      const growth=sample.growth*(1-.74*sample.wear)
      const h=(id===1?.036+rand()*.082:id===4?.18+rand()*.45:.09+rand()*.16)*growth*(id===2?.37:1)
      const span=.047+.12*growth
      const colour=id===1?0xb5a468:sample.wear>.08?0x967446:patch>.55?0x90923a:0x637528
      put(3,x,y,z,span,h,span,colour,rand()*6,(rand()-.5)*.24)
      stamp(x,z,span*.67,span*.67,.48)
    }
  }
  // Low regrowth alternates with freshly turned clods along the first rows.
  if(id===1){
    const saved=seed
    for(let i=0;i<(low?2400:5700);i++){
      const z=rand()*35-17,x=rowOffset(z)+(rand()<.5?-1:1)*(1.36+rand()*1.23)
      const patch=noise(2*x,z*1.35,517)
      if(patch<.38) continue
      for(let j=0;j<4;j++){
        const u=x+.19*(rand()-.5),v=z+.33*(rand()-.5),r=.018+.046*rand()**2
        if(patch>.61) put(3,u,height(u,v)-.005,v,.092,.055+rand()*.104,.074,j%2?0x888039:0x697232,rand()*6)
        else put(2,u,height(u,v)-.27*r,v,r,.72*r,.9*r,j%2?0x775035:0x957457,rand()*6)
        stamp(u,v,r*1.65,r*1.54,.57)
      }
    }
    seed=saved
  }
  // Exposed peat crests carry wind-combed tussocks beyond the near scatter.
  if(!id) for(let j=0;j<(low?4200:9400);j++){
    const z=rand()*54-28, x=centre(z)+(rand()<.5?-1:1)*(3.1+rand()*12)
    const y=height(x,z), colony=noise(x*.73,z*.63,453)
    if(y<1.46 || colony<.42 || noise(x*.45,z*.45,39)>.62) continue
    const span=.16+.28*rand(), h=.18+.35*colony
    put(3,x,y-.032,z,span,h,span,0x928442,.41,.32)
    if(colony>.59) put(7,x,y-.04,z,span,h*.93,span,0x887555,rand()*6,.23)
    stamp(x,z,span,span,.53)
  }
  // Small scree catches at the ragged margin where peat covers basalt.
  if(!id) for(let j=0;j<(low?12500:26000);j++){
    const z=rand()*39-21, x=centre(z)+(rand()<.5?-1:1)*(.86+rand()*5.6)
    const ridge=noise(x*.45,z*.45,39)
    const torn=noise(x*3,z*3,45)-.5
    const exposure=ridge+.26*torn
    if(exposure<.5 || exposure>.83) continue
    const slope=height(x+.09,z)-height(x-.09,z)
    if(exposure<.62 && torn<.08){
      const h=.029+.086*rand()
      put(3,x,height(x,z)-.009,z,.091,h,.081,0x928040,rand()*6)
      stamp(x,z,.083,.073,.28+h*2)
    } else {
      const r=.006+.066*rand()**3
      put(8,x,height(x,z)-r*.28,z,r,r*.65,r*1.25,
        torn>.1?0x594a40:0x393631,rand()*6,Math.atan2(slope,.18))
      stamp(x,z,r*1.83,r*1.56,.74)
    }
  }
  if(id===3){
    const saved=seed
    for(let i=0;i<1300;i++){
      const z=rand()*32-19,x=centre(z)+(rand()<.5?-1:1)*(1.35+rand()*5)
      const group=noise(x*.81,z*.77,131)
      if(group<.61) continue
      const r=.23+.38*rand()
      put(11,x,height(x,z)-.024,z,r,r*1.25,r,0x566527,rand()*6)
      stamp(x,z,r*.79,r*.78,.63)
    }
    seed=saved
  }
  // Accumulation on benches above the cut. Pitch every blade along its
  // long axis and roll it to meet the cross slope.
  if(id===3) for(let j=0;j<(low?2100:4200);j++){
    const z=rand()*35-20,x=centre(z)+(rand()<.5?-1:1)*(.99+rand()*3.5)
    const trap=noise(x*1.41,z*1.12,154)
    if(trap<.46)continue
    for(let k=0;k<11;k++){
      const u=x+.46*(rand()-.5),v=z+.35*(rand()-.5)
      if(Math.abs(u-centre(v))<.91)continue
      const a=rand()*6.28, dx=.045*Math.sin(a),dz=.045*Math.cos(a)
      const pitch=Math.atan2(height(u-dx,v-dz)-height(u+dx,v+dz),.09)
      const roll=Math.atan2(height(u+dz,v-dx)-height(u-dz,v+dx),.09)
      const len=.015+.051*rand()**1.5
      put(5,u,height(u,v)+.004,v,len*(.32+.38*rand()),.023,len,
        rand()<.35?0xae6933:trap>.66?0x754321:0x58412b,a,roll,pitch)
    }
  }
  // Low clover mats spill into the open verge where mowing leaves gaps.
  if(id===2){
    const saved=seed
    // Short, trampled fans fill the gaps between established clover colonies.
    for(let i=0;i<(low?3400:8200);i++){
      const x=-1.24-rand()*1.74,z=rand()*28-12
      const wear=ways.mask(x,z), mat=noise(4*x,3*z,861)
      if(wear>.21+.33*mat || mat<.32) continue
      const reach=.043+.092*mat
      for(let j=0;j<5;j++){
        const a=j*2.4+z,u=x+reach*Math.cos(a),v=z+reach*Math.sin(a)
        put(3,u,height(u,v)-.003,v,.053,(.029+.052*mat)*(1-wear),.078,
          j<2?0x677633:0x899343,a,.14+wear)
      }
    }
    seed=saved
    for(let i=0;i<(low?5400:14500);i++){
      const x=2.74+rand()*2.9,z=rand()*35-17
      if(ways.mask(x,z)>.1) continue
      const patch=noise(x*1.1,z*1.3,667)
      put(3,x,height(x,z)-.005,z,.077,.021+.068*patch,.082,patch>.55?0x758731:0x485b22,rand()*6)
    }
    seed=saved
  }
  if(id===2) for(let j=0;j<(low?3500:8800);j++){
    const x=-1.52-rand()*3.4, z=rand()*28-12
    const cover=noise(x*2.7,z*2.7,606)
    if(cover<.48 || ways.mask(x,z)>.48)continue
    const span=.024+.046*cover
    for(let i=0;i<6;i++){
      const a=i*2.4, u=x+.13*Math.cos(a)*rand(),v=z+.13*Math.sin(a)*rand()
      put(3,u,height(u,v),v,span,.032+.048*rand(),span,0x829742,a)
    }
    if(cover<.6)continue
    for(let i=0;i<3;i++){
      const a=i*2.094+z,u=x+.018*Math.cos(a),v=z+.018*Math.sin(a)
      put(5,u,height(u,v)+.022,v,.016,.009,.019,0x779642,1.57-a,.32)
    }
  }
  // Angular chips survive in the shoulders, fine grit in the tyre beds.
  if(id===1 || id===2){
    const sample={}
    for(let i=0;i<(low?46000:98000);i++){
      const z=rand()*60-30, x=centre(z)+(rand()-.5)*(id===1?2.45:4.6)
      const wear=ways.sample(x,z,sample).wear
      if(wear<.15 || rand()>.37+.6*noise(x*3,z*3,372)) continue
      const radius=.003+(.009+.016*(1-wear))*rand()**2
      if(id===2 && wear<.71 && radius>.014){
        for(let j=0;j<5;j++){
          const u=x+.15*(rand()-.5),v=z+.07*(rand()-.5)
          put(2,u,height(u,v),v,.009,.006,.012,0xa37e5e,j*1.7)
        }
      }
      put(2,x,height(x,z)-.13*radius,z,radius,.58*radius,.79*radius,
        rand()<.48?0xc0ad98:rand()<.72?0x887567:0x594e48,rand()*6.28,rand()*.45)
    }
  }
  if(!id) for(let j=0;j<(low?17000:35000);j++){
    const z=rand()*51-30, x=centre(z)+(rand()<.5?-1:1)*(1+rand()*9)
    const cover=noise(x*.73,z*.73,238)
    if(cover<.53 || noise(x*.45,z*.45,39)>.65) continue
    const r=.052+rand()**2*.28*cover
    const bush=cover>.66
    const bloom=noise(x*1.72,z*1.72,54)
    const colour=bush?(bloom>.49?0xaa9063:0x766e42):0x95904a
    const anchor=Math.min(height(x,z),height(x+r*.31,z),height(x-r*.31,z))
    put(bush?7:3,x,anchor-.04*r,z,r*(.83+cover),r*(.72+bloom),r,colour,rand()*6)
    stamp(x,z,r,r,.53)
  }
  const support = crossing(scene,id,height,put,rand)
  const shapes = [id===3?wornTread():new T.BoxGeometry(),new T.CylinderGeometry(.76,1,1,9),new T.IcosahedronGeometry(1,id===5?1:0),tuft(T),new T.PlaneGeometry(),leafGeometry(T),trunk(T,id===3)]
  if(!id){ shapes[2]=basalt(T); shapes.push(heather(T),new T.DodecahedronGeometry(1,0),basalt(T,1),basalt(T,2)) }
  if(!id) shapes.push(deckBoard(),deckBoard(0,0),deckBoard(-.26,1.35),deckBoard(.04,.64))
  if(id>=2 && id<=4){
    const spray=new T.PlaneGeometry(1,1,6,6)
    const p=spray.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)
      p.setZ(i,.17*Math.cos(8*x+3*y)*Math.cos(6*y)-.49*(x*x+y*y))
    }
    spray.computeVertexNormals()
    shapes[4]=spray
    batches[4]=batches[4].filter(row=>{
      const e=row[0].elements
      const d=Math.abs(e[12]-centre(e[14]))
      if(d>(id===4?12:7) || Math.abs(e[14])>29) return true
      // Retain a folded inner spray in the dense crowns of the avenue.
      if(id===2 && e[0]<0) return true
      batches[13].push(row)
      return false
    })
  }
  if(id===1) shapes[0]=stake(T)
  if(id===1) shapes[4]=rowShoot(T)
  if(id===1) shapes.push(stock(T),blade(T),new T.IcosahedronGeometry(1,1),stock(T,true),blade(T,true))
  if(id===2) shapes.push(ivy(T))
  if(id===2) shapes[0]=kerb()
  if(id===5) shapes.push(twigFan(T))
  if(id===5){
    // Local -X is the upward side of a limb after yaw and negative tilt.
    const cap=new T.SphereGeometry(1,12,16)
    const p=cap.attributes.position
    for(let i=0;i<p.count;i++){
      const t=p.getY(i)
      const side=p.getZ(i), depth=.52+.17*Math.sin(11*t+side*2)+.08*Math.sin(19*t)
      const sag=.28*side*side+.115*t
      p.setXYZ(i,-.81+depth*p.getX(i)+sag,t*.497,side*(.95+.13*Math.cos(t*9)))
    }
    cap.computeVertexNormals()
    shapes[8]=cap
    // Heavy primary limbs flare where the bark rolls into the trunk.
    const limb=new T.CylinderGeometry(.76,1,1,12,10)
    const ring=limb.attributes.position
    for(let i=0;i<ring.count;i++){
      const t=ring.getY(i)+.5
      const lip=Math.exp(-((t-.16)**2)*58)
      const r=1+.48*lip+.12*Math.sin(13*t)*Math.sin(Math.PI*t)
      ring.setXYZ(i,ring.getX(i)*r,t-.5,ring.getZ(i)*r+.29*Math.sin(Math.PI*t))
    }
    limb.computeVertexNormals()
    shapes[9]=limb
    for(const group of [1,9]) for(const [matrix] of batches[group]){
      const e=matrix.elements
      if(e[5]<.89*Math.hypot(e[4],e[5],e[6]) && e[13]>.4 && -e[1]>.011){
        const deposit=noise(e[12]*1.8+e[13],e[14]*1.2,557)
        if(deposit<(-e[1]<.017?.49:.17)) continue
        const snow=matrix.clone()
        const length=.52+.46*deposit
        const shift=(1-length)*.45*Math.sin(e[12]*8)
        for(let i=0;i<3;i++){
          snow.elements[12+i]+=shift*e[4+i]
          snow.elements[4+i]*=length
          snow.elements[8+i]*=.66+.48*deposit
        }
        batches[8].push([snow,new T.Color(0xdce9fb)])
      }
    }
  }
  if(id===4){
    const head=new T.CapsuleGeometry(1,7,3,7)
    head.scale(1,1/9,1)
    shapes.push(tuft(T,true),head)
  }
  if(id===3) for(let j=1;j<=4;j++) shapes.push(wornTread(j))
  if(id===3) shapes.push(fern(T),trunk(T))
  if(id>=2 && id<=4) shapes[13]=crownSpray(T,id===2?.62:1)
  if(id===5){
    const p=shapes[2].attributes.position
    for(let i=0;i<p.count;i++){
      const n=noise(p.getX(i)*3,p.getZ(i)*3,71)
      p.setY(i,p.getY(i)*(.52+.92*n))
    }
    shapes[2].computeVertexNormals()
    const normals=shapes[2].attributes.normal
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i), len=Math.hypot(x,y,z)
      normals.setXYZ(i,x/len,y/len,z/len)
    }
  }
  batches.forEach((batch,i)=>{
    if(!batch.length)return
    if(!shapes[i]) throw new Error(`Missing geometry for study ${id}, batch ${i}`)
    const grass=(id===3 && i===11) || i===3 || ((id===4 || id===2 || !id) && i===7)
    const fine=(!id && i>=8 && i<=10) || i===2 || grass || i===5
    const material=i===4 || grass || i===5 ? new T.MeshLambertMaterial() : new T.MeshStandardMaterial()
    if((id===1 && (i===8 || i===11)) || (id===5 && i===7)) material.side=T.DoubleSide
    if(id===1 && (i===8 || i===11)){
      material.defines={USE_UV:1,VINE_RIBS:i===11?3:5}
      material.onBeforeCompile=shader=>{
        shader.vertexShader="varying float leafSeed;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          leafSeed=fract(dot(instanceMatrix[3].xyz,vec3(11.31,7.23,9.78)));
        `)
        shader.fragmentShader="varying float leafSeed;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
          #include <color_fragment>
          vec2 b=vUv-.5;
          float r=length(b);
          float angle=atan(b.y,b.x);
          float vein=abs(sin(.5*float(VINE_RIBS)*(angle-1.5708)))*r;
          float aa=max(.002,fwidth(r));
          float rib=(1.-smoothstep(.003,.011+aa,vein))*min(1.,.017/aa);
          float stem=(1.-smoothstep(.002,.009+aa,abs(b.x)))*step(.0,b.y);
          rib=max(stem,rib);
          float lateral=abs(fract((11.+leafSeed*4.)*r-4.*vein+.17*sin(angle*7.))-.5);
          float secondary=(1.-smoothstep(.01,.094+aa*8.,lateral))*(1.-smoothstep(.004,.026,aa));
          vec2 bite=b-.31*vec2(cos(27.*leafSeed),sin(27.*leafSeed));
          float margin=length(bite)+.006*sin(91.*b.y+3.*sin(b.x*56.));
          if(leafSeed>.61 && margin<.037) discard;
          float yellow=leafSeed>.61?1.-smoothstep(.037,.058,margin):0.;
          diffuseColor.rgb*=.64+.91*r+.054*sin(23.*r+vein*49.+leafSeed*17.)+.13*secondary;
          diffuseColor.rgb+=vec3(.112,.101,.027)*(rib+yellow+.42*secondary);
        `).replace("#include <opaque_fragment>",`
          vec3 ray=normalize(mat3(viewMatrix)*vec3(-15.,8.,-9.));
          float thin=max(0.,-dot(ray,normal));
          outgoingLight+=diffuseColor.rgb*vec3(.67,.74,.29)*thin*(1.-.62*rib)*(.63+.62*leafSeed+.31*r);
          #include <opaque_fragment>
        `)
      }
    }
    if(i===5 || grass || (i===4 && id===1)){
      material.side=T.DoubleSide
      material.vertexColors=true
    }
    if(!id && grass && wind){
      material.onBeforeCompile=shader=>{
        shader.uniforms.windTime=wind
        shader.vertexShader="uniform float windTime;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          vec2 root=instanceMatrix[3].xz;
          float wave=dot(root,vec2(1.47,.66))-windTime*2.15;
          float breeze=.14+.102*sin(wave)+.038*sin(wave*2.34+root.y*3.);
          float tip=clamp(position.y,0.,1.);
          vec3 push=vec3(1.,-.14,.31)*breeze*tip*tip*length(instanceMatrix[1].xyz);
          transformed+=inverse(mat3(instanceMatrix))*push;
        `)
      }
    }
    const canopyBlade=id>=2 && id<=4 && i===13
    if(canopyBlade) material.vertexColors=true
    if((i===4 && id!==1) || canopyBlade){
      if(i===4) material.map=new T.CanvasTexture(spray(rand))
      material.side=T.DoubleSide
      material.alphaTest=.39
      if(id===3 || canopyBlade) material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
          vec3 ray=normalize(mat3(viewMatrix)*vec3(-15.,8.,-9.));
          float through=pow(max(0.,dot(ray,normalize(-vViewPosition))),3.);
          outgoingLight+=diffuseColor.rgb*vec3(1.,.79,.38)*(.18+through)*abs(dot(normal,ray));
          #include <opaque_fragment>
        `)
      }

    }
    if(i===2 || (!id && i>=8 && i<=10)){
      const detail = noiseMap.clone()
      detail.repeat.set(3.1,2.4)
      if(!id) material.defines={BASALT:1}
      material.bumpMap=detail
      material.bumpScale=id?.012:.001
      material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 rock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          rock=(instanceMatrix*vec4(position,1.)).xyz;
        `)
        shader.fragmentShader='varying vec3 rock;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          #ifdef BASALT
            vec3 n=abs(cross(dFdx(rock),dFdy(rock)));
            n/=max(1e-10,n.x+n.y+n.z);
            vec3 flake=n.x*texture2D(bumpMap,rock.zy*8.).rgb
                      +n.y*texture2D(bumpMap,rock.xz*8.).rgb
                      +n.z*texture2D(bumpMap,rock.xy*8.).rgb;
            float pore=smoothstep(.57,.72,flake.g+.26*(flake.r-.5));
            diffuseColor.rgb*=(.48+flake.b)*(1.-.83*pore);
            diffuseColor.rgb+=vec3(.068,.063,.036)*smoothstep(.65,.83,flake.r)*n.y;
          #else
            vec3 grain=texture2D(bumpMap,vBumpMapUv).rgb;
            diffuseColor.rgb*=.55+.56*grain.g+.34*grain.r;
          #endif
        `).replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          #ifdef BASALT
            float relief=(.0016*flake.b-.0035*pore)*(1.-smoothstep(3.,11.,length(vViewPosition)));
            vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
            vec3 u=cross(dy,normal), v=cross(normal,dx);
            float det=dot(dx,u);
            vec3 slope=dFdx(relief)*u+dFdy(relief)*v;
            normal=normalize(normal-sign(det)*slope/max(1e-8,abs(det)));
          #endif
        `)
      }
    }
    if((id>=2 && (i===1 || i===6 || (id===3 && i===12) || (id===5 && i===9))) || (id===1 && (i===7 || i===10))){
      const bark = noiseMap.clone()
      if(id===3 && i===6) material.defines={MOSS_FOOT:1}
      if(id===5 && i===6) material.defines={SNOW_FOOT:1}
      bark.repeat.set(i===6?6.2:3.2,i===6?22:1.4)
      material.bumpMap=bark
      material.bumpScale=.046
      material.roughness=.92
      material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float nap; varying float pad; varying vec3 barkPoint; varying float stemY; varying vec2 wrapBark; varying vec3 radial;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            pad=0.;
            radial=mat3(instanceMatrix)*vec3(position.x,0.,position.z);
            wrapBark=vec2(uv.x, max(4.,floor(116.*length(instanceMatrix[0].xyz))));
            stemY=position.y*length(instanceMatrix[1].xyz);
            barkPoint=(instanceMatrix*vec4(position,1.)).xyz;
          #else
            pad=nap;
            radial=vec3(0.,1.,0.); wrapBark=vec2(0.);
            stemY=0.;
            barkPoint=position;
          #endif
        `)
        shader.fragmentShader='varying float pad; varying vec3 barkPoint; varying float stemY; varying vec2 wrapBark; varying vec3 radial;\n'+shader.fragmentShader
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 uvBark=vBumpMapUv;
          // Project lichen in metres across both the trunk and root meshes.
          vec3 n=abs(cross(dFdx(barkPoint),dFdy(barkPoint)));
          n/=max(1e-10,n.x+n.y+n.z);
          vec3 scab=n.x*texture2D(bumpMap,barkPoint.zy*1.14).rgb
                   +n.y*texture2D(bumpMap,barkPoint.xz*1.14).rgb
                   +n.z*texture2D(bumpMap,barkPoint.xy*1.14).rgb;
          vec3 speck=texture2D(bumpMap,(barkPoint.xz+barkPoint.y*vec2(.31,.67))*6.).rgb;
          // Project around the trunk in metres to avoid stretched cylinder UVs.
          vec2 q=vec2(barkPoint.x+.73*barkPoint.z,barkPoint.y)*vec2(23.,7.);
          // Wrap the cell lattice around stems. Repeat the seed at the seam.
          if(wrapBark.y>0.) q.x=wrapBark.x*wrapBark.y;
          #ifdef MOSS_FOOT
            q.y*=.31;
            q.x+=.43*sin(barkPoint.y*3.+scab.r*1.6);
          #endif
          q+=.39*scab.gb+.11*speck.rg;
          vec2 cell=floor(q), f=fract(q);
          float first=9., second=9., tone=0.;
          for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
            vec2 off=vec2(float(i),float(j));
            vec2 key=cell+off;
            if(wrapBark.y>0.) key.x=mod(key.x,wrapBark.y);
            vec2 seed=fract(sin(mat2(127.1,311.7,269.5,183.3)*key)*43758.54);
            vec2 v=off+.16+.68*seed-f;
            float d=dot(v,v);
            second=min(second,max(first,d));
            if(d<first){ first=d; tone=seed.x; }
          }
          float seam=sqrt(second)-sqrt(first);
          float closeUp=1.-smoothstep(.08,.51,length(fwidth(q)));
          float lip=smoothstep(.018,.126,seam);
          float broken=smoothstep(.22,.64,speck.g+.28*(tone-.5));
          float relief=.56+.44*lip+.27*exp(-abs(seam-.15)*24.);
          relief=mix(.95,relief,.34+.66*broken);
          float barkRise=closeUp*(.0028*lip+.0014*tone+.001*speck.b);
          #ifdef MOSS_FOOT
            float fibre=q.x*6.283185+.61*scab.g+.67*speck.b;
            float gouge=pow(max(0.,cos(fibre)),5.)*smoothstep(.24,.57,scab.g);
            float splinter=smoothstep(.35,.68,speck.r+.32*scab.b);
            barkRise+=closeUp*(.0028*splinter-.009*gouge);
            relief=mix(1.,relief,.34);
            relief*=1.+closeUp*(.29*(splinter-.5)-.57*gouge);
          #endif
          diffuseColor.rgb*=(.62+.77*speck.g)*mix(.87,relief*(.67+.55*tone),closeUp);
          diffuseColor.rgb+=vec3(.045,.054,.032)*smoothstep(.59,.82,scab.r);
          #ifdef SNOW_FOOT
            vec3 outward=normalize(radial);
            float windward=max(0.,dot(outward,vec3(-.84,.32,.44)));
            float crust=.046+.17*windward*windward+.16*(scab.b-.5)+.063*(speck.g-.5);
            float rim=1.-smoothstep(crust-.037,crust+.018,stemY+.027*lip);
            float lee=smoothstep(.53,.94,windward+.31*(scab.g-.5));
            float frost=smoothstep(.38,.65,scab.b+.31*(speck.g-.5)+.17*lip);
            rim=max(rim,lee*frost*(1.-smoothstep(.55,3.8,stemY)));
            float thaw=1.-smoothstep(crust,crust+.19,stemY);
            diffuseColor.rgb*=1.-.44*thaw;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.72,.83)*(.75+.31*scab.g),rim);
            barkRise*=1.-rim;
          #endif
          #ifdef MOSS_FOOT
            vec3 face=normalize(cross(dFdx(barkPoint),dFdy(barkPoint)));
            float north=max(0.,-face.z);
            float foot=1.-smoothstep(.21,.98+.74*north,stemY);
            // Pads favour ledges. Restrict their spread across vertical
            // faces and break the margins with fine upright shoots.
            float shelf=smoothstep(.04,.77,face.y);
            vec2 anchor=barkPoint.xz+barkPoint.y*vec2(.57,-.62);
            vec3 islands=texture2D(bumpMap,anchor*.87+.064*scab.rg).rgb;
            vec3 hub=barkPoint*10.+speck*.018;
            vec3 heads=n.x*texture2D(bumpMap,hub.zy).rgb
                      +n.y*texture2D(bumpMap,hub.xz).rgb
                      +n.z*texture2D(bumpMap,hub.xy).rgb;
            float moisture=.31*foot+.16*north+.12*shelf+.105*pad;
            float cover=moisture+.52*islands.b+.35*(scab.r-.5)+.19*(speck.g-.5);
            float moss=smoothstep(.667,.825,cover+.26*(heads.g-.5));
            float tips=smoothstep(.32,.68,heads.r+.29*(speck.b-.5));
            vec3 cushion=mix(vec3(.028,.039,.008),vec3(.143,.156,.036),tips);
            diffuseColor.rgb=mix(diffuseColor.rgb,cushion*(.51+.65*islands.g),moss);
            barkRise=mix(barkRise,.005+.004*heads.g+.002*tips,moss*closeUp);
          #endif
        `).replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
          vec3 u=cross(dy,normal), v=cross(normal,dx);
          float det=dot(dx,u);
          vec3 slope=dFdx(barkRise)*u+dFdy(barkRise)*v;
          normal=normalize(normal-sign(det)*slope/max(1e-8,abs(det)));
        `)
      }
    }
    if(i===6 && rootMaterial) rootMaterial.onBeforeCompile=material.onBeforeCompile
    if(id===1 && i===0){
      const timber=noiseMap.clone()
      timber.repeat.set(.71,2.1)
      material.map=timber
      material.bumpMap=timber
      material.bumpScale=.008
      material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          vec3 grain=texture2D(map,vMapUv).rgb;
          float stain=smoothstep(.15,.55,vMapUv.y+.12*(grain.b-.5));
          diffuseColor.rgb*=(.24+.78*grain.r+.49*grain.g)*(.41+.59*stain);
        `)
      }
    }
    if((id===3 || id===2) && i===0){
      const strata=noiseMap.clone()
      material.bumpMap=strata
      material.bumpScale=.021
      material.onBeforeCompile=shader=>{
        shader.vertexShader="varying vec3 tread;\n"+shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\n tread=position; vBumpMapUv+=fract(instanceMatrix[3].xz*1.713);")
        shader.fragmentShader="varying vec3 tread;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
          #include <color_fragment>
          vec3 grit=texture2D(bumpMap,vBumpMapUv*vec2(4.,2.)).rgb;
          vec3 stain=texture2D(bumpMap,vBumpMapUv*.54+grit.rg*.07).rgb;
          float seam=1.-smoothstep(-.5,-.23,tread.z+.09*(grit.b-.5));
          float moss=smoothstep(.57,.84,stain.r+.26*seam+.22*(grit.b-.5));
          diffuseColor.rgb*=.49+.76*grit.b+.27*stain.g;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.108,.026)*(.5+grit.g),moss);
          diffuseColor.rgb*=mix(.39,1.,smoothstep(-.22,.37,tread.y))*(1.-.56*seam);
        `)
      }
    }
    if((!id && (i===0 || i>=11)) || (id===3 && i>=7 && i<=10)) {
      const grain = boardMap ??= noiseTexture()
      const data = grain.image.data
      if(!grain.userData.grey) for(let j=0;j<data.length;j+=4){
        const value = 52+data[j]*.64
        data[j]=data[j+1]=data[j+2]=value
      }
      grain.userData.grey=true
      grain.anisotropy=4
      grain.repeat.set(1.9,id===3?1.8:1.3)
      material.onBeforeCompile = shader=>{
        shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>',
          '#include <uv_vertex>\n vMapUv += fract(instanceMatrix[3].z*2.35);')
      }
      const boardShader = material.onBeforeCompile
      if(!id) material.defines={ DECK:1 }
      material.onBeforeCompile = shader=>{
        boardShader(shader)
        if(!id){
          shader.vertexShader="varying float joint; varying vec2 plank;\n"+shader.vertexShader.replace("#include <uv_vertex>",
            "#include <uv_vertex>\n joint=uv.y; plank=vec2(uv.x-.5,length(instanceMatrix[0].xyz));")
          shader.fragmentShader="varying float joint; varying vec2 plank;\n"+shader.fragmentShader
        }
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 uvWood=vMapUv;
          #ifdef DECK
            float footprint=max(.001,fwidth(joint));
            float edge=min(joint,1.-joint);
            if(plank.y>1.5){
              // Dark fibres follow the grain. Water lingers at fasteners
              // and in the two shallow troughs worn by feet.
              // Weather patches measured in board metres, independent of grain.
              vec2 metre=uvWood*vec2(1.54/1.9,.145/1.3);
              float bloom=texture2D(map,metre*2.7).g;
              float pits=texture2D(map,metre*11.+bloom*.09).r;
              // Polishing removes silvered fibres on the two walking lines.
              float patina=fract((uvWood.y-1.3*joint)*43.);
              float path=abs(abs(plank.x+.036*(bloom-.5))-.13);
              float polish=(1.-smoothstep(.028,.123,path))*smoothstep(.31,.53,pits+.32*(bloom-.5));
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.412,.397),.12+.26*patina);
              diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.692,.605),polish);
              diffuseColor.rgb*=.72+.54*smoothstep(.31,.66,bloom+.65*(pits-.5));
              float wash=texture2D(map,uvWood*vec2(.26,.17)).r;
              float run=texture2D(map,uvWood*vec2(.45,1.9)+wash*.19).r;
              float ridge=texture2D(map,uvWood*vec2(.93,9.1)+run*.12).r;
              float fibreY=joint+.024*sin(21.*plank.x+wash*3.)+.013*(run-.5);
              float cells=fibreY*29.+.17*(pits-.5);
              float ring=abs(fract(cells*.36+wash*.38)-.5);
              float latewood=1.-smoothstep(.022,.086+footprint*4.,ring);
              diffuseColor.rgb*=1.-.092*latewood*(1.-smoothstep(.016,.14,footprint));
              float strandSeed=fract(sin(floor(cells)*94.71+floor((uvWood.y-joint*1.3)*100.))*1723.4);
              float fineCut=1.-smoothstep(.035,.12+footprint*9.,abs(fract(cells)-.5));
              float fineFade=1.-smoothstep(.012,.085,footprint);
              diffuseColor.rgb*=1.-fineCut*fineFade*(.095+.42*strandSeed*strandSeed);
              float traffic=1.-smoothstep(.028,.151,abs(abs(plank.x)-.125+.15*(wash-.5)));
              float water=smoothstep(.48,.65,run+.36*(wash-.5)+.07*traffic);
              float streak=smoothstep(.55,.69,ridge+.39*(run-.5));
              diffuseColor.rgb*=mix(vec3(1.04,1.055,1.08),vec3(.74,.67,.59),water);
              diffuseColor.rgb*=1.-streak*.21-.18*traffic;
              vec2 local=vec2(abs(plank.x)*1.54-.64,(joint-.5)*.145);
              float stain=texture2D(map,uvWood*vec2(.73,2.)).r;
              float head=length(local);
              diffuseColor.rgb+=vec3(.16,.14,.12)*(1.-smoothstep(.001,.003+footprint*.05,abs(head-.014)));
              float rust=1.-smoothstep(.007,.018+.032*stain,length(local*vec2(.68,1.)));
              float check=abs(local.y+.009*(stain-.5));
              float splitEnd=(1.-smoothstep(.0006,.002+footprint*.06,check))*smoothstep(-.09,.04,local.x);
              diffuseColor.rgb*=1.-.85*(1.-smoothstep(.008,.012+footprint*.03,length(local)));
              diffuseColor.rgb*=1.-rust*vec3(.39,.52,.62);
              diffuseColor.rgb*=1.-splitEnd*.76*(1.-smoothstep(.02,.18,footprint));
            }
            diffuseColor.rgb*=1.-.78*(1.-smoothstep(.009,.028+footprint*.76,edge))*min(1.,.095/footprint);
          #endif
          float curl=texture2D(map,uvWood*.34).r;
          uvWood.y+=.033*curl;
          vec2 cell=vec2(uvWood.x*1.7,uvWood.y*.94);
          vec2 knot=fract(cell)-.5+.39*(texture2D(map,floor(cell)*.318).rg-.5);
          float d=length(knot*vec2(1.7,1.));
          float present=step(.547,texture2D(map,floor(cell)*.217).g);
          float burl=present*exp(-d*d*56.)*(1.-smoothstep(.04,.19,fwidth(d)));
          uvWood.y+=knot.y*burl*1.74;
          diffuseColor.rgb*=1.-burl*(.43+.16*cos(106.*d));
          float fissure=texture2D(map,uvWood*vec2(.73,5.)).r;
          #ifdef DECK
            diffuseColor.rgb*=.72+.27*smoothstep(.35,.52,fissure);
          #else
            diffuseColor.rgb*=.46+.64*smoothstep(.35,.52,fissure);
          #endif
          float fibre=texture2D(map,uvWood*vec2(4.,8.)).r;
          float grainLine=sin(uvWood.y*274.+fibre*6.);
          float fade=1.-smoothstep(.001,.013,fwidth(uvWood.y));
          diffuseColor.rgb*=1.+fade*((fibre-.5)*.81+grainLine*.067);
        `)
      }
      material.map = grain
      material.bumpMap = grain
      material.bumpScale = .002
      material.color.setScalar(1.86)
    }
    addCells(scene,shapes[i],material,batch,fine)
  })
  return (x,z)=>!id && Math.abs(x-centre(z))<.77?deck(z):support(x,z)
}
