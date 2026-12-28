// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'

// Shared display-space light for geometry in the chase. All coordinates in metres.
export const shadowGLSL=/* glsl */`
uniform bool shaded;
uniform mat4 lightMatrix;
uniform sampler2D cover;
float leafShadow(vec3 p) {
  if(!shaded) return 1.;
  vec3 uv=(lightMatrix*vec4(p,1.)).xyz*.5+.5;
  float v=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) {
    vec2 k=vec2(float(i),float(j));
    float d=texture2D(cover,uv.xy+k/1536.).r;
    v+=smoothstep(.000105,.00041,uv.z-d);
  }
  vec2 edge=smoothstep(vec2(.0),vec2(.17),min(uv.xy,1.-uv.xy));
  return 1.-.071*v*edge.x*edge.y;
}
`
export const contactGLSL=/* glsl */`
uniform sampler2D marks;
uniform vec2 centre,span;
uniform vec4 ball;
vec3 pressureAt(vec2 p) {
  vec2 q=(p-centre)/span+.5;
  vec2 f=smoothstep(vec2(0.),vec2(.085),min(q,1.-q));
  return texture2D(marks,q).rgb*f.x*f.y;
}
float sphereShade(vec3 p, vec3 sun) {
  vec3 ray=ball.xyz-p;
  float h=max(.0,dot(ray,sun));
  float d=length(ray-h*sun)/ball.w;
  float occlusion=exp(-dot(ray.xz,ray.xz)/(ball.w*ball.w*.64));
  return mix(.52,1.,smoothstep(.73,1.22,d))*(1.-.69*occlusion);
}
`

export function relief(uniforms,colour,{vertex='',fragment='',attributes='',paint=false,period=0}={}) {
  const mat=new T.ShaderMaterial({
    uniforms:{...uniforms,albedo:{value:new T.Color(colour).convertLinearToSRGB()}},
    side:T.DoubleSide,
    vertexShader:contactGLSL+`
      uniform float time,local,depth,meshMix;
      uniform sampler2D hills;
      uniform float mid;
      varying vec3 P,N,tint;
      uniform vec3 albedo;
      ${paint?'attribute vec3 color;':''}
      ${attributes}
      void main(){
        vec3 p=position,n=normal;
        tint=albedo;
        ${paint?'tint*=color;':''}
        #ifdef USE_INSTANCING
          p=(instanceMatrix*vec4(p,1.)).xyz;
          n=transpose(inverse(mat3(instanceMatrix)))*n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          tint*=instanceColor;
        #endif
        p=(modelMatrix*vec4(p,1.)).xyz;
        n=normalize(mat3(modelMatrix)*n);
        ${vertex}
        P=p;N=n;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:shadowGLSL+contactGLSL+`
      uniform sampler2D grain;
      uniform vec3 sun,fog;
      uniform float time,local,meshMix,wet,wear;
      uniform int sceneID;
      varying vec3 P,N,tint;
      float noiseAt(vec2 p){return texture2D(grain,(p+.5)/256.).r;}
      void main(){
        vec2 surfaceXZ=P.xz;
        ${period?`surfaceXZ.x=mod(surfaceXZ.x,${period.toFixed(5)});`:''}
        vec3 v=normalize(cameraPosition-P);
        vec3 n=normalize(N);
        if(dot(n,v)<0.)n=-n;
        float fleck=noiseAt(surfaceXZ*284.+P.y*47.);
        float dapple=noiseAt(surfaceXZ*24.+P.y*11.);
        float light=leafShadow(P)*sphereShade(P,sun);
        vec3 albedo=tint*(.807+.21*fleck+.19*dapple);
        vec3 col=albedo*(vec3(.48,.552,.656)*(.75+.25*n.y)+
          vec3(1.,.809,.559)*max(.0,dot(sun,n))*light)*(.665+.335*light);
        ${fragment}
        float mist=sceneID==12?.0:1.-exp(-(sceneID==14||sceneID==13?.018:.082)*max(0.,length(P-cameraPosition)-2.4));
        gl_FragColor=vec4(mix(col,fog,mist),1.);
      }
    `
  })
  return mat
}

export function instances(parent,geometry,material,list) {
  if(!list.length) return
  const mesh=new T.InstancedMesh(geometry,material,list.length)
  const pose=new T.Object3D(), tint=new T.Color()
  list.forEach(([x,y,z,sx,sy,sz,rx,ry,rz,c=0xffffff],i)=>{
    pose.position.set(x,y,z)
    pose.scale.set(sx,sy,sz)
    pose.rotation.set(rx,ry,rz)
    pose.updateMatrix()
    mesh.setMatrixAt(i,pose.matrix)
    mesh.setColorAt(i,tint.setHex(c).convertLinearToSRGB())
  })
  parent.add(mesh)
  return mesh
}
