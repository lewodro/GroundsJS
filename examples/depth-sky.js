// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import { tilePieces } from './depth-breakout.js'
import { hash4 } from '../src/hash.js'
import { DataTexture, RedFormat, LinearFilter, Color, InstancedMesh, IcosahedronGeometry, Object3D, BackSide, BufferGeometry, Float32BufferAttribute, Mesh, MeshLambertMaterial, ShaderMaterial, SphereGeometry } from 'three'
import { endBank } from './depth-landscape.js'
import { swellNoise } from '../src/surfaces/base.js'

// Two atlas strips serve both the walkable sheet and the outer skirt.
export function bankContact(){
  const shade=new DataTexture(new Uint8Array(1024*512),1024,512,RedFormat)
  shade.minFilter=shade.magFilter=LinearFilter
  return shade
}

// The skirt overlaps the walkable mesh. Project the same static rock
// shadows on whichever surface wins the depth test.
export function shadeOverlap(material,shade){
  const original=material.onBeforeCompile,key=material.customProgramCacheKey
  material.customProgramCacheKey=()=>key()+'-bank-contact'
  material.onBeforeCompile=function(shader,renderer){
    original.call(this,shader,renderer)
    shader.uniforms.bankShadow={value:shade}
    shader.fragmentShader='uniform sampler2D bankShadow;\n'+shader.fragmentShader.replace(
      '/* ground-depth */',`/* ground-depth */
      vec2 uvBank=vec2(p.x/40.+.5,(abs(p.y)-18.)/16.+.5*step(0.,p.y));
      float contactBank=texture2D(bankShadow,uvBank).r*smoothstep(18.,18.22,abs(p.y));
      s.ao*=1.-.49*contactBank;
      s.colour*=1.-.66*contactBank;`)
  }
}

export function surroundings(scene, landscape, noise, shade) {
  const sky = new Mesh(new SphereGeometry(150,48,20),new ShaderMaterial({
    side:BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 direction;
      void main(){
        vec3 ray=normalize(direction);
        float glow=pow(max(0.,dot(ray,normalize(vec3(-1.,.223,-.55)))),8.);
        vec3 haze=mix(vec3(.77,.826,.85),vec3(.99,.78,.51),glow);
        vec3 sky=mix(haze,vec3(.065,.221,.481),1.-exp(-5.3*max(ray.y,0.)));
        gl_FragColor=vec4(sky+.68*glow,1.);
        #include <colorspace_fragment>
      }`
  }))
  const points=[], indices=[]
  const count=1024, rings=[-4,-3.6,-3.2,-2.8,-2.4,-2,-1.65,-1.26,-.98,-.73,-.46,-.21,0,...Array.from({length:42},(_,i)=>(i+1)*.25),
    ...Array.from({length:26},(_,i)=>11+i*.84),...Array.from({length:44},(_,i)=>33+i)]
  for(let j=0;j<rings.length;j++){
    const r=rings[j]
    for(let i=0;i<count;i++){
      // Stagger outer spokes while keeping square corners fixed.
      const offset=i%(count/8)===0 ? 0 : .27*Math.sin(27*i+13*j)
      const angle=Math.PI*2*(i+offset)/count
      const u=Math.cos(angle), v=Math.sin(angle)
      const scale=(20+r)/Math.max(Math.abs(u),Math.abs(v))
      const x=u*scale,z=v*scale
      const hill=swellNoise(x*.047,z*.045,245)
      const detail=swellNoise(x*.37,z*.37,148)
      const bank=Math.min(1,Math.max(0,r*.5))
      const far=Math.max(0,r-10)
      const ridgeNoise=swellNoise(x*.123,z*.13,647)
      const rough=detail*.42+.17*swellNoise(x*2.7,z*2.7,821)
      // A resistant bed crops out along a tilted seam. Cut gullies
      // through it where the neighbouring ridges drain into the valley.
      const seam=ridgeNoise+.23*(detail-.5)+.11*Math.sin(.28*x-.17*z)
      const shelf=Math.max(0,Math.min(1,(seam-.48)*6))
      const cliff=Math.min(1,far*.091)*shelf*(.37+1.85*hill)
      // Cut branching ravines across the contour instead of raising
      // independent rounded peaks. Smaller ribs survive on the crest.
      const divide=Math.abs(swellNoise(x*.095+hill*.35,z*.078,391)-.49)
      const spine=1-Math.min(1,divide*3.1)
      const gully=Math.max(0,1-7*Math.abs(ridgeNoise+.18*detail-.51))
      const ribs=Math.abs(detail-.5)*.11+.18*spine**2-.079*gully
      // A broad watershed ties the smaller erosion features together.
      const massif=swellNoise(.021*x+.16*hill,.018*z,471)
      const valley=cliff*.67+hill*1.35+rough-.64+far*(hill*.105+massif*.24+ridgeNoise*.041-.103)+Math.min(far,16)*ribs*.68
      const toe=Math.min(1,Math.max(0,(r+2)*.65))
      // Close the last centimetres even in a hollow. The thin leading
      // edge crosses the sheet at a different radius on every bank.
      const closure=Math.max(0,Math.min(1,1+r*1.35))
      const apron=toe*(.19*detail+.12*ridgeNoise+.05*rough)-.143
      const overlap=apron+closure*Math.max(0,.044-apron)
      // A broken cross-bank hides the cut end of the square. Vary its
      // crest across the road and taper it into the outer valley.
      const y=(bank<1?(landscape(x,z)+overlap)*(1-bank):0)+bank*(valley+endBank(x,z))
      points.push(x,y,z)
      if(j){
        const k=j*count+i, next=j*count+(i+1)%count
        indices.push(k-count,next-count,k,k,next-count,next)
      }
    }
  }
  const ridge=new BufferGeometry()
  ridge.setAttribute('position',new Float32BufferAttribute(points,3))
  ridge.setIndex(indices)
  ridge.computeVertexNormals()
  // Sample in metres so the coarse outer triangles cannot stretch
  // a patch of ground colour into a radial streak.
  const earth=new MeshLambertMaterial({color:0x71694b})
  // Two narrow world-space strips store ambient contact under static
  // apron stones, including those outside the moving shadow camera.
  const contact=shade.image.data
  shade.needsUpdate=true
  earth.onBeforeCompile=shader=>{
    shader.uniforms.bedNoise=noise
    shader.uniforms.contactMap={value:shade}
    shader.vertexShader='varying vec3 hillside;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n hillside=position;')
    shader.fragmentShader='varying vec3 hillside; uniform sampler2D bedNoise,contactMap;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec2 slope=hillside.xz+hillside.y*vec2(.24,-.31);
      vec3 fold=texture2D(bedNoise,slope*.048).rgb;
      vec3 grit=texture2D(bedNoise,slope*.42+.16*fold.rb,-.85).rgb;
      vec3 fines=texture2D(bedNoise,slope*1.72+.08*grit.gb,-.78).rgb;
      float gravel=smoothstep(.48,.73,fines.r+.39*(grit.b-.5));
      float sand=(1.-smoothstep(12.,18.,abs(hillside.x)+2.4*(fold.g-.5)))*smoothstep(18.4,20.,hillside.z)*(1.-smoothstep(19.9,22.4,hillside.z+2.6*(fold.b-.5)));
      float range=length(hillside-cameraPosition);
      float detail=1.-smoothstep(8.,39.,range);
      float heather=smoothstep(29.,47.,length(hillside.xz)+8.*(fold.r-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.087,.085),heather);
      float turf=smoothstep(.43,.64,fold.g+.38*(grit.r-.5));
      diffuseColor.rgb*=mix(vec3(1.,.86,.77),vec3(.53,.87,.39),turf)
        *(.24+.87*grit.b+.64*fold.r)*mix(.94,.52+.61*fines.g+.47*gravel,detail);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.079,.094,.069),.23*(1.-detail));
      vec3 face=normalize(cross(dFdx(hillside),dFdy(hillside)));
      float broken=smoothstep(.15,.43,1.-abs(face.y)+.27*(grit.r-.5));
      float layer=fract(hillside.y*.36+.021*hillside.x+.032*hillside.z+.35*fold.b+.17*grit.b);
      float ledge=smoothstep(.07,.31,layer)*(1.-smoothstep(.76,1.,layer));
      vec3 shale=vec3(.169,.146,.119)*(.41+.74*grit.b+.25*ledge);
      diffuseColor.rgb=mix(diffuseColor.rgb,shale,broken*smoothstep(.15,.65,fold.b+.45*(grit.b-.5))*smoothstep(27.,35.,length(hillside.xz)));
      // Valleys scatter more skylight than exposed crests.
      float air=smoothstep(29.,94.,range-1.6*hillside.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.143,.208,.272),air*.73);
      float drift=smoothstep(.22,.78,sand*(.52+.72*fold.g)+.54*(grit.g-.5)+.28*(fines.b-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.341,.213)*(.5+.47*grit.b+.56*fines.b),drift);
      vec2 uvBed=vec2(hillside.x/40.+.5,(abs(hillside.z)-18.)/16.+.5*step(0.,hillside.z));
      float contact=texture2D(contactMap,uvBed).r;
      diffuseColor.rgb*=1.-.77*contact*step(18.,abs(hillside.z))*(1.-step(26.,abs(hillside.z)));`)
  }
  // Embed broken rock at actual apron vertices so the fragments follow
  // both the square overlap and the outer hillside without a second sampler.
  const shape=new IcosahedronGeometry(1,2)
  const p=shape.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const r=.98+.09*Math.sin(x*5+z*2)*Math.cos(6*y-z*4)
    // Keep a weathered back opposite two intersecting cleavage planes.
    const fault=.62+.29*x-.38*z
    p.setXYZ(i,Math.min(x*r,.73-.32*y),Math.min(y*r,fault),z*r*(1+.18*x))
  }
  shape.computeVertexNormals()
  const normals=shape.attributes.normal
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const t=y<.60+.29*x-.38*z && x<.71-.32*y ? .72 : .17
    normals.setXYZ(i,t*x+(1-t)*normals.getX(i),t*y+(1-t)*normals.getY(i),t*z+(1-t)*normals.getZ(i))
  }
  shape.normalizeNormals()
  const granite=new MeshLambertMaterial()
  granite.onBeforeCompile=shader=>{
    shader.uniforms.rockNoise=noise
    shader.vertexShader='varying vec3 siteRock; varying float footRock;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n siteRock=(instanceMatrix*vec4(position,1.)).xyz;footRock=position.y;')
    shader.fragmentShader='varying vec3 siteRock; varying float footRock; uniform sampler2D rockNoise;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec2 uvRock=siteRock.xz+siteRock.y*vec2(.73,-.69);
      vec3 rust=texture2D(rockNoise,uvRock*1.72).rgb;
      vec3 quartz=texture2D(rockNoise,uvRock*8.15).rgb;
      diffuseColor.rgb*=mix(vec3(.89,.94,.96),vec3(1.09,.95,.79),smoothstep(.41,.69,rust.g));
      // Crustose colonies grow on the exposed upper backs and fragment at the rim.
      vec3 crust=texture2D(rockNoise,uvRock*3.85+.14*rust.rb).rgb;
      float colony=crust.g+.38*(quartz.r-.5)+.19*(rust.b-.5);
      float rim=smoothstep(.55,.64,colony)*smoothstep(.19,.62,footRock);
      vec3 lichen=mix(vec3(.34,.32,.16),vec3(.118,.157,.068),smoothstep(.63,.73,colony));
      diffuseColor.rgb=mix(diffuseColor.rgb,lichen,rim*.86);
      diffuseColor.rgb*=(.46+.72*quartz.g+.47*rust.r)*(.21+.79*smoothstep(.04,.67,footRock));`)
  }
  const rock=new InstancedMesh(shape,granite,11400)
  const pose=new Object3D(), tint=new Color()
  let n=0
  function place(x,y,z,r,u,w,q){
    const cx=(x/40+.5)*1024,cz=(Math.abs(z)-18)*32+(z>0 ? 256 : 0)
    const rx=48*r,rz=49*r
    // Project a short penumbra away from the sun, even outside the shadow camera.
    const side=z>0 ? 256 : 0
    for(let j=Math.max(side,Math.floor(cz-rz*1.6));j<Math.min(side+256,cz+rz*1.6);j++)
    for(let i=Math.max(0,Math.floor(cx-rx));i<Math.min(1024,cx+rx*2);i++){
      const a=(i+.5-cx)/rx,b=(j+.5-cz)/rz*Math.sign(z)
      const foot=1-a*a-b*b
      const cast=.82-((a-.61)**2+.98*(b-.38)**2)
      const shade=Math.min(1,Math.max(foot*1.57,cast*.95))
      if(shade>0) contact[j*1024+i]=Math.max(contact[j*1024+i],255*shade)
    }
    pose.position.set(x,y-r*(.035+.32*u*u),z)
    pose.rotation.set(.7*(w-.5),q*6.28,.86*(u-.5))
    pose.scale.set(r*(.94+.59*q),r*(.67+.55*w),r*(.52+.58*u))
    pose.updateMatrix()
    rock.setMatrixAt(n,pose.matrix)
    rock.setColorAt(n++,tint.setHex(w>.6 ? 0xa59c88 : 0x797871).multiplyScalar(.63+.61*q))
  }
  for(let k=0;k<points.length && n<=rock.instanceMatrix.count-3;k+=3){
    const x=points[k],y=points[k+1],z=points[k+2]
    if(Math.abs(z)<18.6 || Math.abs(z)>25 || Math.abs(x)>19) continue
    const [u,v,w,q]=hash4(k,8,121)
    const exposure=swellNoise(x*.84,z*1.27,925)
    if(exposure+.48*u<.85) continue
    // Occasional resistant blocks sit in fans of much smaller spalls.
    const r=(.013+.34*v**4)*(.56+.58*exposure)
    place(x,y,z,r,u,w,q)
    // Shed chips into the triangle adjoining each exposed block.
    if(r<.074) continue
    const a=k+3,b=k+3*count
    for(let j=0;j<2;j++){
      const [s,t,d,h]=hash4(k,j,147)
      const l=.81*s,m=(1-l)*t
      place(x+l*(points[a]-x)+m*(points[b]-x),
        y+l*(points[a+1]-y)+m*(points[b+1]-y),
        z+l*(points[a+2]-z)+m*(points[b+2]-z),
        .006+r*.39*d*d,s,t,h)
    }
  }
  rock.count=n
  rock.receiveShadow=rock.castShadow=true
  const hillside=new Mesh(ridge,earth)
  hillside.receiveShadow=true
  scene.add(sky,tilePieces(rock),hillside,treeLine(points),scrub(points,noise))
}

// Broken thickets follow sheltered folds below the taller conifers.
function scrub(points,noise){
  const crown=new IcosahedronGeometry(1,1)
  const p=crown.attributes.position,colours=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const r=.82+.29*Math.sin(x*11+z*13)*Math.cos(y*7-x*6)
    p.setXYZ(i,x*r,y*r+.13*x,z*r)
    const light=.49+.47*y+.19*r
    colours.push(light,light,light)
  }
  crown.setAttribute('color',new Float32BufferAttribute(colours,3))
  crown.computeVertexNormals()
  const foliage=new MeshLambertMaterial({vertexColors:true})
  foliage.onBeforeCompile=shader=>{
    shader.uniforms.leafNoise=noise
    shader.vertexShader='varying vec3 twig;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n twig=(instanceMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader='varying vec3 twig; uniform sampler2D leafNoise;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      vec2 uvLeaf=twig.xz+twig.y*vec2(.72,-.55);
      vec3 tufts=texture2D(leafNoise,uvLeaf*.73).rgb;
      float cluster=texture2D(leafNoise,uvLeaf*2.7+.05*tufts.gb).r;
      diffuseColor.rgb*=.24+.76*tufts.g+.74*cluster;`)
  }
  const brush=new InstancedMesh(crown,foliage,7200)
  const pose=new Object3D(),tint=new Color()
  let n=0
  for(let i=0;i<points.length && n<brush.instanceMatrix.count;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2]
    const range=Math.max(Math.abs(x),Math.abs(z))
    if(range<23 || range>43 || y>2.8) continue
    const [u,v,w,q]=hash4(i,78,419)
    const shade=swellNoise(x*.26,z*.23,918)
    // The inner rings use 25 cm spacing, the outer rings 84 cm.
    // Thin the inner samples before they consume the whole instance pool.
    const density=range<30.75 ? .23 : .54
    if(shade+.28*u<.72 || v>density) continue
    const r=(.115+.43*q*q)*shade
    pose.position.set(x,y+.13*r,z)
    pose.rotation.set(.26*(w-.5),u*6.28,.34*(q-.5))
    pose.scale.set(r*(.85+.61*w),r*(.55+.33*u),r)
    pose.updateMatrix()
    brush.setMatrixAt(n,pose.matrix)
    brush.setColorAt(n++,tint.setHex(w>.7 ? 0x626234 : 0x42512a).multiplyScalar(.69+.49*v))
  }
  brush.name='depth-scrub'
  brush.count=n
  return brush
}

// Overlapping branch tiers make a broken outline even from the far station.
// Root instances on the same staggered vertices as the surrounding banks.
function treeLine(points){
  const vertices=[],faces=[]
  for(let tier=0;tier<8;tier++){
    const base=vertices.length/3
    const y=.105*tier
    vertices.push(.079*y*y,y+.232,.018*Math.sin(tier))
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5+1.4*tier
      // Older whorls lose branches on the shaded side. Offset the
      // leaders so the remaining crown leans away from the gap.
      const [lost,sag,length]=hash4(tier,i,795)
      const r=(.32-.031*tier)*(i%2 ? .31 : .71+.48*length)
        *(lost<.17 && tier<6 ? .24 : 1)
      vertices.push(.079*y*y+r*Math.cos(a),y+.077*(sag-.5)-.27*r,r*Math.sin(a))
      faces.push(base,base+1+(i+1)%10,base+i+1)
    }
  }
  const crown=new BufferGeometry()
  crown.setAttribute('position',new Float32BufferAttribute(vertices,3))
  crown.setIndex(faces)
  crown.computeVertexNormals()
  const trees=new InstancedMesh(crown,new MeshLambertMaterial(),6000)
  const pose=new Object3D(),tint=new Color()
  let n=0
  for(let i=0;i<points.length && n<trees.instanceMatrix.count;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2]
    const range=Math.max(Math.abs(x),Math.abs(z))
    if(range<37 || range>62 || y>4.7) continue
    const [u,v,w,q]=hash4(i,31,617)
    const grove=swellNoise(x*.142,z*.123,762)
    if(grove+.35*u<.71+.061*Math.max(0,y) || v>.68) continue
    const h=(.41+1.21*w*w)*(.58+.61*grove)
    pose.position.set(x,y-.13*h,z)
    pose.rotation.set(.1*(q-.5),6.28*v,.13*(w-.5))
    const breadth=.56+.89*q
    pose.scale.set(h*breadth,h*(.78+.39*u),h*(.58+.79*v))
    pose.updateMatrix()
    trees.setMatrixAt(n,pose.matrix)
    trees.setColorAt(n++,tint.setHex(q>.54 ? 0x354736 : 0x293f39).multiplyScalar(.69+.72*u))
  }
  trees.count=n
  return trees
}
