// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {horizon} from '../ways-sky.js'
import {sedge} from './thaw.js'
import {basalt,heather} from '../ways-heath.js'
import {hash4} from '../../src/hash.js'
import {swellNoise} from '../../src/surfaces/base.js'
import {laneWidth,roadLength,roadZ,ease} from '../../tools/story.mjs'
import {verge as bankHeight,loopVerge,bendGLSL} from './road-height.js'
import {relief,instances as place} from './relief.js'

// Bound the banks in small patches. Only the plants near the travelling
// lens need to enter the vertex shader. Density never changes during the rise.
function instances(group,form,material,items) {
  const batches=new Map()
  function insert(item) {
    const key=Math.floor(item[0]/2.82)*4+(item[2]<0?0:1)
    if(!batches.has(key))batches.set(key,[])
    batches.get(key).push(item)
  }
  for(const item of items) {
    if(group.userData.loop){
      const [x,...tail]=item
      if(x<0||x>=roadLength)continue
      insert([x+(x<roadLength*.5?roadLength:-roadLength),...tail])
    }
    insert(item)
  }
  for(const batch of batches.values())place(group,form,material,batch)
}

function water(uniforms,loop) {
  const geo=new T.PlaneGeometry(115,100,1,1).rotateX(-Math.PI/2)
  geo.translate(11,-.189,0)
  return new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}
    `,
    fragmentShader:bendGLSL+`
      uniform sampler2D grain;
      uniform vec3 sun,fog;
      uniform float time;
      varying vec3 p;
      float N(vec2 uv){return texture2D(grain,(uv+.5)/256.).r;}
      void main(){
        vec2 survey=p.xz;
        ${loop?`float a=6.28318530718*p.x/${roadLength.toFixed(5)};
        survey=vec2(sin(a)*3.5447,p.z-3.5447*cos(a));`:''}
        vec2 q=mat2(.803,.596,-.596,.803)*survey;
        float ripple=N(vec2(q.x*4.,q.y*21.+3.*sin(q.x*.64))+time*.37);
        float wave=.46*ripple+.28*N(survey*vec2(11.,57.)-time*.49)+.26*N(survey*vec2(.74,4.2));
        float distanceFromEye=length(cameraPosition-p);
        vec3 v=normalize(cameraPosition-p);
        float facets=(wave-.5)*(.6+.4*smoothstep(1.,9.,distanceFromEye));
        vec3 n=normalize(vec3(.089*facets,1.,facets*.28));
        vec3 r=reflect(-v,n);
        float sky=pow(max(0.,dot(r,sun)),39.);
        float shore=abs(p.z-wayZ(p.x));
        float bottom=N(survey*.87)+.28*N(survey*7.9);
        vec3 col=mix(vec3(.047,.212,.244),vec3(.089,.316,.376),bottom);
        col+=vec3(.12,.173,.216)*wave*.32;
        col=mix(col,vec3(.671,.782,.768),.78*pow(1.-v.y,2.4));
        col+=vec3(.837,.706,.432)*(sky*.39+smoothstep(.76,.936,wave)*.27);
        col*=.52+.48*smoothstep(.72,2.86,shore+.46*wave);
        float headland=.19+.091*sin(5.*r.x+2.)+.057*N(r.xz*12.);
        float reflection=1.-smoothstep(headland-.074,headland+.091,r.y+.163*(wave-.5));
        col=mix(col,vec3(.139,.246,.301),.53*reflection);
        col+=vec3(.043,.061,.084)*(.5+sin(11.*wave+2.7*q.x)*.5);
        float spark=pow(max(0.,dot(normalize(vec3(-.669,.368,-.78)),r)),105.);
        float cloud=N(r.xz*4.7+wave*.116);
        col+=vec3(.51,.385,.24)*(spark*(.24+wave)+.99*spark*smoothstep(.57,.71,wave));
        col=mix(col,vec3(.756,.8,.819),.21*cloud);
        col=mix(col,vec3(.611,.711,.748),.88*smoothstep(10.,37.,distanceFromEye));
        gl_FragColor=vec4(col,1.);
      }
    `
  }))
}

// A bent causeway across a tarn. Both shoulders share one survey.
export function meadow(uniforms,loop=false) {
  const group=new T.Group()
  group.userData.loop=loop
  const verge=loop?loopVerge:bankHeight
  const bankMaterial=(colour,options)=>relief(uniforms,colour,{...options,period:loop?roadLength:0})
  const mountains=new T.Group()
  mountains.background=new T.Color(.378,.46,.504)
  if(!loop) horizon(mountains,0)
  mountains.position.x=roadLength*.5
  mountains.scale.y=.74
  group.add(mountains,water(uniforms,loop))
  const geo=new T.PlaneGeometry(roadLength*2,loop?9:31,680,loop?104:292).rotateX(-Math.PI/2)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+roadLength/2,z=p.getZ(i)+roadZ(x)
    const v=Math.abs(z-roadZ(x))
    // Keep a clear shelf of water between the count and the road.
    const shelf=loop?0:.18*ease(2.24,3.54,z-roadZ(x))
    const y=verge(x,z)-.057*(1-ease(.56,.652,v))-shelf
    p.setXYZ(i,x,y,z)
  }
  geo.computeVertexNormals()
  const mat=bankMaterial(0x726246,{fragment:`
    float shoots=noiseAt(surfaceXZ*4.3);
    vec3 floorTint=mix(vec3(.248,.161,.096),vec3(.395,.424,.191),shoots);
    col=mix(col,floorTint,.43)*(.52+.56*dapple+.14*fleck);
    float ridge=smoothstep(.15,1.37,P.y);
    float crags=pow(clamp(1.09-n.y,0.,1.),.47);
    vec3 scree=mix(vec3(.191,.197,.173),vec3(.438,.371,.305),shoots);
    col=mix(col,scree*(.68+.46*dot(n,sun)),crags*ridge);
    col=mix(col,vec3(.307,.427,.459),ridge*.52);
    col*=.82+.31*noiseAt(surfaceXZ*.67);
    col*=mix(vec3(.414,.452,.419),vec3(1.),smoothstep(-.19,-.085,P.y));
  `})
  group.add(new T.Mesh(geo,mat))
  const grass=[[],[]], bushes=[],stones=[[],[],[]]
  for(let i=0;i<27017;i++){
    const [u,v,w,r]=hash4(i,2,183),[a,b,c,h]=hash4(i,423,305)
    const x=(u-.25)*2*roadLength,d=.648+v**1.87*2.43,z=roadZ(x)+(i%2?d:-d)
    const y=verge(x,z)
    const patch=swellNoise(x*1.32,z*1.82,76)
    const size=(.028+.109*w**1.5)*(.35+.68*ease(.62,.921,d))
    if(i%6&&y>-.17&&w<.39+.74*patch) {
      const brown=patch>.52
      const palette=brown?[0xd1b367,0xbd9862,0x997656]:[0x718033,0x8c9642,0x9a8b4e]
      grass[i%2].push([x,y-.009,z,size,size*(.71+.46*b),size,.21*r,3.8*r,.17*w,palette[i%3]])
      if(i%13===1&&patch>.37&&d>.741){
        const span=.076+.147*v
        bushes.push([x,y-.015,z,span,span*.828,span,0,9*r,0,h>.55?0x948348:0x857149])
      }
    } else if(y>-.358&&i%3===0) {
      const radius=.008+w*w*(.033+.103*ease(.76,1.8,d))
      stones[Math.floor(b*3)].push([x,y-.23*radius,z,radius*1.322,radius*.92,radius,.35*u,44*r,.53*w,
        [0x80766b,0x796c59,0x625e56,0x554435][i%4]])
    }
  }
  // Spruce in pockets along the opposite shore. A separate skirt of short
  // trees breaks the silhouette of the high bank at the water's edge.
  const woods=[]
  for(let i=0;!loop&&i<4700;i++){
    const [u,v,w,r]=hash4(i,451,811)
    const x=(u-.25)*2*roadLength,z=roadZ(x)-9.25-6.02*v
    const y=verge(x,z),canopy=swellNoise(x*.48,z*.58,33)
    if(y<-.161||canopy<.29||r>canopy+.32)continue
    const h=(.19+.84*w*w)*(.48+canopy)*(.43+.57*ease(-.17,.23,y))
    woods.push([x,y-.068,z,h*(.107+.134*r),h,h*.187,.04*r,17*v,.072*(u-.5),
      [0x303724,0x353c29,0x46482f,0x353a30][i%4]])
  }
  const spruce=new T.ConeGeometry(1,1,7,10).translate(0,.5,0)
  const tips=spruce.attributes.position
  for(let i=0;i<tips.count;i++){
    const r=Math.round(10*tips.getY(i))%2?.63:1.04
    tips.setXYZ(i,tips.getX(i)*r,tips.getY(i),tips.getZ(i)*r)
  }
  spruce.computeVertexNormals()
  instances(group,spruce,bankMaterial(0xffffff,{fragment:`
    col*=.52+.62*noiseAt(surfaceXZ*24.+P.y*26.);
    col=mix(col,vec3(.385,.519,.553),.26);
  `}),woods)
  for(const [j,g] of grass.entries())
    instances(group,sedge(j?6:5,5),bankMaterial(0xffffff,{fragment:`
      col=mix(col,vec3(.399,.368,.197),.11+.18*fleck);
      col+=vec3(.083,.070,.042)*pow(max(0.,dot(-v,sun)),2.);
    `}),g)
  instances(group,heather(T),bankMaterial(0xffffff,{paint:true}),bushes)
  // Low stone shoulders retain the different depths of loose fill.
  for(let i=0;i<2356;i++){
    const [u,v,r,k]=hash4(i,81,18)
    const x=roadLength*(i/1178-.5), sign=i%2?1:-1,z=roadZ(x)+sign*(laneWidth+.047*v)
    const size=.018+.024*r
    stones[i%3].push([x,verge(x,z)+.021,z,size*1.61,size*1.07,size*.74,.21*v,u*13,k*.31,0x796961])
  }
  const rock=bankMaterial(0xffffff,{fragment:`
    float stain=noiseAt(surfaceXZ*33.+P.y*26.);
    col*=.67+.27*stain+.37*fleck;
    col=mix(col,col*vec3(.58,.68,.74),1.-smoothstep(-.19,-.082,P.y));
  `})
  for(const [j,list] of stones.entries()) {
    const shape=basalt(T,j)
    const v=shape.attributes.position,n=shape.attributes.normal
    const a=new T.Vector3(),b=new T.Vector3()
    for(let i=0;i<n.count;i++){
      a.fromBufferAttribute(n,i)
      b.fromBufferAttribute(v,i).normalize()
      a.lerp(b,.68).normalize()
      n.setXYZ(i,a.x,a.y,a.z)
    }
    instances(group,shape,rock,list)
  }
  if(loop) return group
  // A soft graded continuation at the two ends of the road.
  const approach=new T.PlaneGeometry(36,1.27,431,21).rotateX(-Math.PI/2)
  const q=approach.attributes.position
  for(let i=0;i<q.count;i++){
    const x=q.getX(i)+11,z=q.getZ(i)+roadZ(x)
    q.setXYZ(i,x,verge(x,z)-(x>-.382&&x<roadLength-.39?.063:0.),z)
  }
  approach.computeVertexNormals()
  group.add(new T.Mesh(approach,bankMaterial(0x97805c)))
  return group
}
