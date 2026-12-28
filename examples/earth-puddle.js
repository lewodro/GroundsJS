// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import { daylight } from './earth-horizon.js'

export const level = -.022

// Reuse the bed triangulation. Interpolated depth reaches zero exactly
// where a triangle breaches the waterline, even on an oblique bank.
export function puddle(mesh, at, sun) {
  const pos = mesh.geometry.attributes.position
  const indices = mesh.geometry.index.array
  const vertices = []
  for (let k = 0; k < indices.length; k += 3) {
    const i = indices[k]
    if (Math.abs(pos.getX(i)) > 4 || Math.abs(pos.getZ(i) + 1.65) > 3) continue
    if (Math.min(pos.getY(i), pos.getY(indices[k + 1]), pos.getY(indices[k + 2])) >= level) continue
    for (let n = k; n < k + 3; n++) {
      const j = indices[n]
      vertices.push(pos.getX(j), pos.getY(j), pos.getZ(j))
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  // Local horizon for reflected rays, sampled only once at construction.
  const heights = new Uint8Array(256 * 192)
  for (let j = 0; j < 192; j++) for (let i = 0; i < 256; i++) {
    const y = at((i + .5) / 32 - 4, (j + .5) / 32 - 4.65)
    heights[j * 256 + i] = T.MathUtils.clamp(128 + (y - level) * 1024, 0, 255)
  }
  const bank = new T.DataTexture(heights, 256, 192, T.RedFormat)
  bank.magFilter = bank.minFilter = T.LinearFilter
  bank.needsUpdate = true
  const mat = new T.ShaderMaterial({
    uniforms: { lightDir: { value: sun.position.clone().normalize() }, bank: { value: bank }, level: { value: level } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float level;
      varying float depth;
      varying vec3 surface;
      void main(){
        depth=level-position.y;
        surface=vec3(position.x,level,position.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(surface,1.);
      }`,
    fragmentShader: `
      uniform sampler2D bank;
      uniform vec3 lightDir;
      ${daylight}
      float gust(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 h=fract(sin(dot(i,vec2(17.,53.))+vec4(0.,17.,53.,70.))*4312.);
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      varying float depth;
      varying vec3 surface;
      void main(){
        if(depth<=0.) discard;
        vec3 view=normalize(cameraPosition-surface);
        float distanceInWater=depth/sqrt(.437+.563*view.y*view.y);
        float softEdge=1.-smoothstep(.0,.015,depth);
        float opacity=1.-exp(-(22.+41.*softEdge)*distanceInWater);
        vec3 silt=vec3(.059,.045,.021);
        vec2 p=surface.xz;
        float fetch=smoothstep(.002,.029,depth)*(.21+.79*gust(p*2.7));
        vec2 drift=p+.12*vec2(gust(p*5.),gust(p.yx*6.));
        vec2 wave=vec2(gust(drift*12.),gust(drift.yx*15.))-.5;
        wave+=.39*(vec2(gust(p*46.),gust(p.yx*51.))-.5);
        vec3 n=normalize(vec3(.091*wave.x*fetch,1.,.092*wave.y*fetch));
        vec3 ray=reflect(-view,n);
        vec3 sky=daylight(ray,lightDir);
        for(int i=1;i<=18;i++){
          float stepLength=.012*float(i)+.002*float(i*i);
          vec3 q=surface+stepLength*ray;
          float rise=(texture2D(bank,(q.xz+vec2(4.,4.65))/vec2(8.,6.)).r*255.-128.)/1024.;
          if(rise>q.y-surface.y){
            sky=vec3(.084,.046,.026);
            break;
          }
        }
        float facing=clamp(dot(view,n),0.,1.);
        float fresnel=.022+.978*pow(1.-facing,5.);
        // Increase reflected radiance relative to the shaded lake bed.
        sky*=1.83;
        fresnel*=1.-.91*softEdge;
        float alpha=mix(opacity,1.,fresnel);
        vec3 colour=mix(silt*opacity,sky,fresnel)/alpha;
        gl_FragColor=vec4(colour,alpha*smoothstep(.0,.004,depth));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  mat.addEventListener('dispose', () => bank.dispose())
  return new T.Mesh(geo, mat)
}
