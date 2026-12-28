// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {hash4} from '../../src/hash.js'
import {swellNoise} from '../../src/surfaces/base.js'
import {clamp,ease} from '../../tools/story.mjs'

// A closed two-lobed seam on the unit sphere. Measure along the closest chord
// instead of using a latitude band, which pinches at the pole.
function seamCurve() {
  const edges=[], a=.808, b=1-a
  function at(i) {
    const t=i*Math.PI/96
    return new T.Vector3(a*Math.cos(t)+b*Math.cos(3*t),a*Math.sin(t)-b*Math.sin(3*t),2*Math.sqrt(a*b)*Math.sin(2*t))
  }
  for(let i=0;i<192;i++){
    const p=at(i), d=at(i+1).sub(p)
    edges.push({p,d,k:1/d.lengthSq()})
  }
  const v=new T.Vector3()
  return n=>{
    let best=2
    for(const {p,d,k} of edges){
      v.subVectors(n,p)
      const u=clamp(v.dot(d)*k)
      best=Math.min(best,v.addScaledVector(d,-u).lengthSq())
    }
    return Math.sqrt(best)
  }
}
function bald({x,y,z}){
  return ease(.35,.76,.71*swellNoise(3*x+z*2,3*y-z,171)+.29*swellNoise(9*z-x,9*y+x,74))
}
function nick({x,y,z}){
  let dent=0
  for(const [a,b,c] of [[.72,.44,.535],[-.61,-.3,.73],[.02,.92,-.39],[.92,-.31,-.24],[-.5,.51,-.699]]){
    const u=(x-a)*1.6-.41*(z-c), v=(y-b)*.84+.19*u
    dent+=Math.exp(-514*(u*u+v*v+(z-c)**2))
  }
  return dent
}

const vertex=/* glsl */`
attribute vec3 nap;
varying vec3 V,N,F,P;
void main(){
  P=normalize(position);
  V=(modelMatrix*vec4(position,1.)).xyz;
  N=normalize(mat3(modelMatrix)*normal);
  F=nap;
  gl_Position=projectionMatrix*viewMatrix*vec4(V,1.);
}`
const fragment=/* glsl */`
uniform vec4 coating,ball;
uniform int sceneID;
uniform vec3 sun,fog;
uniform sampler2D grain;
varying vec3 V,N,F,P;
float mottling(float k) {
  return texture2D(grain,(P.xy+P.z*vec2(.55,.38))*k).r*.52+
    texture2D(grain,(P.yz+P.x*vec2(.65,.31))*k).b*.48;
}
void main() {
  vec3 eye=normalize(cameraPosition-V), n=normalize(N);
  float pile=mottling(.48), nap=mottling(1.63), lint=mottling(.13), dirt=mottling(.025);
  float bald=F.y;
  float seam=1.-smoothstep(.032,.044,F.x+(.5-pile)*.013);
  float channel=1.-smoothstep(.003,.019,abs(F.x-.044));
  vec3 lime=mix(vec3(.636,.597,.164),vec3(.923,.909,.291),.76*lint+.24*(1.-bald));
  lime=mix(lime,vec3(.572,.522,.235),bald*.71);
  vec3 albedo=mix(lime,vec3(.864,.824,.668)*(.76+.4*dirt),seam);
  albedo*=1.-.32*channel-.46*F.z;
  albedo*=.78+.22*nap+.18*pile+.064*lint;
  float clod=1.-smoothstep(.0,.54,abs(P.z+.23*P.y)+.41*(dirt-.5));
  float stain=clod*.36+dirt*.34+lint*.16+.24*pile+.14*nap;
  float snow=smoothstep(.82,.949,stain+.28*coating.x)*coating.x;
  float mud=smoothstep(.75,.897,stain+.181*coating.y)*coating.y;
  float sand=smoothstep(.751,.94,stain+.235*coating.z)*coating.z;
  albedo=mix(albedo,vec3(.315,.199,.104)*(.65+.54*nap),mud);
  albedo=mix(albedo,vec3(.918,.675,.369),sand*.78);
  albedo*=1.-.29*coating.w*(.57+lint);
  albedo=mix(albedo,vec3(.922,.949,1.),snow);
  float incidence=dot(n,sun)+.23*(nap-.5)+.113*(pile-.5);
  float indirect=.85+.124*n.y;
  vec3 col=albedo*(indirect*vec3(.598,.632,.644)+vec3(.77,.675,.495)*smoothstep(-.44,1.,incidence));
  float fibre=(1.-seam)*(.91-.62*bald)*(1.-.52*coating.w);
  float back=pow(1.-clamp(dot(eye,n),0.,1.),2.)*(.24+.93*max(0.,dot(n,sun)-.21*dot(eye,sun)));
  col+=fibre*back*vec3(1.,.945,.632)*(.49+.62*nap);
  if(sceneID==4||sceneID==3){
    col+=albedo*vec3(.21,.194,.103)*(.74+.26*n.y);
    col+=vec3(.96,.775,.318)*back*.51;
  }
  col*=.67+.33*smoothstep(-1.,-.39,n.y);
  #ifdef FIBRE
    col+=vec3(.13,.129,.072)*fibre;
  #endif
  col=mix(col,fog,min(.33,.036*max(0.,distance(V,cameraPosition)-2.)));
  gl_FragColor=vec4(col,1.);
}`

export function tennis(uniforms) {
  const toy=new T.Group(), seam=seamCurve()
  uniforms.coating={value:new T.Vector4()}
  const surface=new T.SphereGeometry(1,192,128)
  const p=surface.attributes.position, nap=[]
  const n=new T.Vector3()
  for(let i=0;i<p.count;i++){
    n.fromBufferAttribute(p,i).normalize()
    const d=seam(n), wear=bald(n), bite=nick(n)
    const length=1-.009*(1-ease(.028,.062,d))-.022*bite-.004*wear+.005*(hash4(i,0,592)[1]-.5)
    p.setXYZ(i,n.x*length,n.y*length,n.z*length)
    nap.push(d,wear,bite)
  }
  surface.computeVertexNormals()
  surface.setAttribute('nap',new T.Float32BufferAttribute(nap,3))
  toy.add(new T.Mesh(surface,new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment})))
  // Fibres are rooted in object space. The silhouette changes with the spin.
  const positions=[],values=[],normals=[],tip=new T.Vector3()
  for(let i=0;i<54000;i++){
    const [u,v,w,r]=hash4(i,33,125)
    const z=2*u-1,d=Math.sqrt(1-z*z),angle=v*Math.PI*2
    n.set(d*Math.cos(angle),z,d*Math.sin(angle))
    const wear=bald(n)
    if(r<wear*.78) continue
    const dist=seam(n)
    if(dist<.042) continue
    const bite=nick(n),base=.995-.022*bite-.004*wear
    tip.set(.65*w-.34,.17-r*.38,.41-v).addScaledVector(n,1.04)
    const length=(.012+.027*r*r)*(1-.69*wear)
    tip.multiplyScalar(length).addScaledVector(n,base)
    positions.push(n.x*base,n.y*base,n.z*base,tip.x,tip.y,tip.z)
    normals.push(...n.toArray(),...n.toArray())
    values.push(dist,wear,bite,dist,wear,bite)
  }
  const fuzz=new T.BufferGeometry()
  for(const [key,data] of Object.entries({position:positions,normal:normals,nap:values}))
    fuzz.setAttribute(key,new T.Float32BufferAttribute(data,3))
  const fibres=new T.LineSegments(fuzz,new T.ShaderMaterial({uniforms,defines:{FIBRE:1},vertexShader:vertex,fragmentShader:fragment}))
  toy.add(fibres)
  toy.userData.dress=(q,camera)=>{
    const {ball}=q
    const {x,y,z}=toy.position
    const angular=ball.r/Math.max(.01,Math.hypot(x-camera.position.x,y-camera.position.y,z-camera.position.z))
    // Subpixel fibres merge with the pile instead of filling the silhouette.
    fibres.visible=angular>.0022
    uniforms.coating.value.fromArray(q.coating)
  }
  return toy
}
