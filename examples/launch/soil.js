// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
import * as T from 'three'
import {sediment,sedimentSize,capHeight} from './sediment.js'
import {contactGLSL,shadowGLSL} from './relief.js'
import {cue,impacts,fps,shotAt,ballAt} from '../../tools/story.mjs'

// Close views use the original surveyed bed in metres. Only the surface skin
// moves. The support under the rolling ball stays on the survey.
export const soilStyle={
  oxide:[.386,.238,.171], umber:[.246,.161,.123], dryTop:[.602,.458,.344],
  mudTable:-.020, wetness:.94, snowLip:.020, sunGain:1.08
}
const boot=(impacts.find(e=>e.kind==='shoe'&&shotAt(e.frame).name==='mud').frame-cue('mud'))/fps
const shared=contactGLSL+`
uniform sampler2D hills,grain,aggregate;
uniform float local,mid,depth,meltDepth,waterTable,snowLip,wetness;
uniform vec3 sun;
uniform vec4 ripples[8];
varying vec3 world;
varying vec2 site;
float square(float x){return x*x;}
vec3 soilNoise(vec2 p) {
  vec2 u=fract(p);
  return textureLod(grain,(floor(p)+u*u*(3.-2.*u)+.5)/256.,0.).rgb-.5;
}
// Four bilinear taps reconstruct a C2 height field. A raking specular
// highlight can cross a survey texel without revealing its square edges.
vec4 cubic(sampler2D map,vec2 uv){
  vec2 size=vec2(textureSize(map,0));
  vec2 x=uv*size-.5,k=floor(x),t=fract(x),r=1.-t;
  vec2 a=r*r*r/6.,d=t*t*t/6.;
  vec2 u=(4.-6.*t*t+3.*t*t*t)/6.+a;
  vec2 lo=(k+.5-a/u)/size,hi=(k+1.5+d/(1.-u))/size;
  return mix(mix(textureLod(map,hi,0.),textureLod(map,vec2(lo.x,hi.y),0.),u.x),
             mix(textureLod(map,vec2(hi.x,lo.y),0.),textureLod(map,lo,0.),u.x),u.y);
}
vec2 gritUV(vec2 p){return (p-vec2(mid,-.24))/vec2(${sedimentSize})+.5;}
float capAt(vec2 p){
  return ${capHeight}*cubic(aggregate,gritUV(p)).r;
}
float survey(vec2 p){
  #ifdef MELT
  return cubic(hills,(p-vec2(mid,-.36))/vec2(4.8,3.2)+.5).r;
  #else
  return cubic(hills,(p-vec2(mid,0.))/vec2(4.,2.)+.5).r;
  #endif
}
struct Soil {
  float top, rock, fill, bank, crown, grainHeight;
};
Soil soilAt(vec2 p) {
  vec3 load=pressureAt(p);
  float h=survey(p);
  float roll=smoothstep(-.025,.028,ball.x-p.x)*exp(-square((p.y+.087)*54.));
  float route=1.-smoothstep(.012,.102+.043*soilNoise(p*10.3).r,abs(p.y+.087));
  float cap=capAt(p)*(1.-.95*load.b)*(1.-.68*route);
  float level=waterTable;
  float bank=-1.,crown=0.;
  float rock;
  #ifdef MELT
    // A fixed hummock under the two paw landings outlasts the thin crust.
    // The top of the snow descends, the shoreline beneath it stays put.
    vec2 a=p-vec2(mid,-.01);
    vec2 warp=soilNoise(p*6.7).rg*.044+soilNoise(p*23.).rb*.013;
    vec2 hummock=(a+warp-vec2(-.120,.225))/vec2(.254,.128);
    float knoll=.031*exp(-dot(hummock,hummock));
    float path=.011*soilNoise((p+warp)*8.34).g+.0038*soilNoise(37.*p).b;
    float meadow=(h-.062)*.254+path+knoll;
    float top=h-meltDepth;
    // The snow line is measured against the undisturbed soil. A fresh
    // depression cannot make a new white layer appear under a paw.
    float fringe=.0053*soilNoise((p+warp)*37.).r+.0016*soilNoise(p*93.).g;
    bank=top-max(level,meadow)-snowLip+fringe;
    float rise=smoothstep(-.0058,.0058,bank);
    float rim=4.*rise*(1.-rise);
    rock=meadow+.71*cap+depth*(.21*load.g-.423*load.r);
    float floorY=max(level,rock);
    float crust=top-depth*(.86*load.r-.16*load.g)+.00061*soilNoise(p*93.).r;
    crown=max(floorY,mix(floorY,crust,rise)+rim*.0019);
    float crossing=route*route*(3.-2.*route);
    crown=mix(crown,max(level,top),crossing)-.0018*roll;
    return Soil(crown,rock,level-rock,bank,rise,cap);
  #else
    vec2 bend=soilNoise(p*3.2).rg*.079+soilNoise(p*11.4).gb*.017;
    vec2 q=mat2(.8,.6,-.6,.8)*(p+bend);
    float ground=h+.013*soilNoise(q*5.9).g+.0043*soilNoise(19.6*q).b;
    float slick=smoothstep(.15,.43,soilNoise(q*8.).r+.23*soilNoise(q*18.).g);
    float textureY=.0026*soilNoise(q*54.).b+.0012*soilNoise(p*118.).r;
    float earth=mix(ground,h,route)+textureY*(1.-load.b)*(1.-slick);
    cap*=1.-.78*slick;
    rock=earth+cap+depth*(.47*load.g-load.r-.106*roll);
    // Water creeps into the deepest recesses, below the tread bars.
    float seep=smoothstep(.057,.82,local-${boot.toFixed(3)});
    float film=earth-depth*(1.024-.188*seep);
    level=max(level,mix(-.11,film,smoothstep(.48,.86,load.b)));
    return Soil(max(rock,level),rock,level-rock,bank,crown,cap);
  #endif
}
`
const vertex=shared+`
void main(){
  site=position.xy+vec2(mid,-.24);
  Soil bed=soilAt(site);
  world=vec3(site.x,bed.top,site.y);
  #ifdef MELT
    if(bed.crown>0.&&bed.crown<1.){
      // A slight inward tuck under the exposed rim, in the downhill direction.
      vec2 k=vec2(.006,0.);
      vec2 uphill=vec2(survey(site+k)-survey(site-k),survey(site+k.yx)-survey(site-k.yx));
      float u=bed.crown;
      world.xz+=normalize(uphill+vec2(.00003))*u*(1.-u)*(.021-.044*u);
    }
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`
const fragment=shared+shadowGLSL+`
uniform vec3 oxide,umber,dryTop;
uniform float sunGain;
vec3 filtered(vec2 p){return texture2D(grain,(p+.5)/256.).rgb-.5;}
vec3 normalOf(vec2 p,float h){
  vec3 point=vec3(p.x,h,p.y);
  vec3 up=cross(dFdx(point),dFdy(point));
  return normalize(up*sign(up.y)+vec3(0.,1.e-14,0.));
}
// The joint width is measured in screen space, including on the far bank.
float fracture(vec2 uv) {
  vec2 tile=floor(uv),q=fract(uv);
  float first=10.,second=10.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 o=vec2(float(i),float(j));
    vec2 d=o+.5+soilNoise(tile+o).xy*.93-q;
    float r=dot(d,d);
    second=min(second,max(first,r));
    first=min(first,r);
  }
  float gap=sqrt(second)-sqrt(first);
  float aa=.007+min(.073,length(fwidth(uv))*.53);
  return (1.-smoothstep(.004,.019+aa,gap))*.042/(.03+aa);
}
vec3 sky(vec3 r) {
  vec2 q=r.xz/max(.16,r.y);
  float cloud=.55*soilNoise(q*3.1).r+.32*soilNoise(q*7.8).g+.13*soilNoise(q*18.3).g;
  float hill=.405+.26*soilNoise(q*2.4).r+.119*soilNoise(q*14.).g;
  float clear=smoothstep(hill-.062,hill+.052,r.y);
  vec3 blue=mix(vec3(.79,.862,.891),vec3(.24,.424,.595),smoothstep(.28,.99,r.y));
  vec3 light=mix(blue,vec3(.961,.928,.845),smoothstep(-.058,.159,cloud));
  return mix(vec3(.117,.152,.147)*(1.+cloud),light,clear);
}
vec2 ripplesAt(vec2 p){
  vec2 wave=vec2(0.);
  for(int i=0;i<8;i++){
    vec4 e=ripples[i];
    vec2 d=p-e.xy;
    float t=length(d)-.42*e.z;
    wave+=e.w*normalize(d+.0001)*sin(143.*t)*exp(-193.*t*t-3.68*e.z);
  }
  vec2 wind=soilNoise(p*vec2(16.,28.)+.35*local).xy;
  return .191*wave+.023*wind+.019*soilNoise(p*11.-local*.22).gb;
}
void main() {
  vec2 p=site;
  Soil bed=soilAt(p);
  vec3 load=pressureAt(p),view=normalize(cameraPosition-world);
  vec4 grains=texture2D(aggregate,gritUV(p));
  float pebble=grains.g*(1.-load.b);
  // Sample on the sides of prints as well as across the top of the soil.
  vec3 mineral=filtered((p+vec2(.719,-.817)*world.y)*317.);
  vec3 dust=filtered(mat2(.8,.6,-.6,.8)*(p+vec2(-.83,.41)*world.y)*582.);
  float grit=.53*mineral.r+.26*dust.g+.21*mineral.b;
  vec2 skew=mat2(.6,.8,-.8,.6)*p;
  vec3 lump=soilNoise(skew*33.);
  float wash=.61*soilNoise(7.7*skew).g+.39*lump.r;
  float scale=max(length(dFdx(p)),length(dFdy(p)));
  vec2 split=p*12.1+soilNoise(p*6.).xy*.48+soilNoise(31.*p).gb*.067+.012*mineral.rb;
  float dry=smoothstep(-.011,.025,bed.rock+.008*wash);
  #ifdef MELT
    float crack=0.;
  #else
    float crack=fracture(split)*smoothstep(-.151,.119,wash+.34*lump.b)*dry*(1.-load.b)*(1.-pebble);
  #endif
  // Capillary stain extends up each bank. Coverage itself is confined to
  // the depth crossing, with a pixel-wide transition at the meniscus.
  float aa=clamp(.68*fwidth(bed.fill),.00018,.0026);
  float pool=smoothstep(-aa,aa,bed.fill);
  float wet=smoothstep(-.014,.0008,bed.fill+.002*grit);
  float wetBand=wet*(1.-pool);
  float lip=1.-smoothstep(.0,.000096+1.58*aa,abs(bed.fill));
  float scour=.5+.46*lump.g+.62*grit+.39*wash;
  float slick=smoothstep(.28,.74,scour+.29*wet+.26*load.b);
  float film=wetness*clamp(.097+.62*wet+.37*slick+.17*load.b,0.,1.);
  float fleck=.00103*grit+.00062*lump.g+.0003*dust.b;
  vec3 micro=normalOf(p,fleck);
  vec3 n=normalOf(p,bed.rock-.0014*crack);
  float rough=(1.-.76*slick)*(1.-.75*pebble)*(1.-.51*load.b);
  n=normalize(n+vec3(micro.x,0.,micro.z)*rough*1.36);
  float shade=sphereShade(world,sun)*leafShadow(world);
  vec2 ray=normalize(sun.xz);
  float horizon=0.;
  for(int j=0;j<4;j++){
    float stepSize=.006*exp2(float(j));
    float obstruction=(soilAt(p+ray*stepSize).top-bed.top)/stepSize;
    horizon=max(horizon,obstruction);
  }
  float blocking=smoothstep(-.095,.41,horizon-sun.y/length(sun.xz));
  float sunlit=shade*(1.-blocking*.84);
  vec3 tint=mix(umber,oxide,clamp(.54+wash+grit,0.,1.));
  tint=mix(tint,dryTop,dry*clamp(.23+.52*scour+.12*grit,0.,1.));
  #ifdef MELT
    // Waterlogged peat is cooler and darker than exposed iron oxides.
    tint=mix(tint,vec3(.221,.186,.155)*(.974+.34*wash+.47*grit),.48);
  #endif
  tint*=1.+.26*lump.r+.46*grit+.19*mineral.b;
  tint*=1.-.63*crack-.34*wetBand-.144*load.b-.117*film;
  vec3 gravel=mix(vec3(.212,.169,.145),vec3(.503,.437,.368),grains.b);
  tint=mix(tint,gravel*(1.+.33*grit),pebble);
  float ao=1.-grains.a*.37*(1.-smoothstep(.0,.004,bed.grainHeight))-.18*load.r;
  ao*=1.-.27*smoothstep(.43,1.44,horizon);
  float sunward=max(0.,dot(n,sun));
  vec3 ground=tint*ao*(vec3(.488,.568,.653)*(.61+.39*n.y)*(.74+.26*shade)
    +vec3(1.,.823,.614)*sunGain*sunward*sunlit);
  vec3 r=reflect(-view,n);
  float spread=clamp(scale*343.,.12,1.1)*rough;
  float gloss=pow(max(0.,dot(r,sun)),mix(26.,68.,slick)/(1.+3.*spread))/(1.+spread);
  float grazing=pow(1.-clamp(dot(view,n),0.,1.),4.);
  ground+=film*sunlit*(vec3(.74,.87,1.)*(.041+.26*grazing)+vec3(.99,.823,.63)*gloss*.88);
  ground+=vec3(.196,.135,.087)*load.g*sunlit;
  vec3 skyFill=vec3(.154,.173,.196)*smoothstep(.0,.79,r.y);
  ground+=skyFill*(.57+.43*wash)*film*film*(1.-wetBand);
  ground+=vec3(.119,.093,.076)*(.54+.42*grit)*load.b;
  ground*=1.-.29*load.r;
  vec2 waves=ripplesAt(p);
  vec3 filmNormal=normalize(vec3(waves.x,1.,waves.y));
  vec3 reflection=reflect(-view,filmNormal);
  vec3 mirror=sky(reflection);
  vec3 toBall=ball.xyz-world;
  float reflected=(1.-smoothstep(.78,1.23,length(cross(toBall,reflection))/ball.w))*step(.0,dot(toBall,reflection));
  mirror=mix(mirror,vec3(.439,.411,.072),reflected);
  float deep=smoothstep(.0,.014,bed.fill);
  float fres=pow(1.-clamp(dot(filmNormal,view),0.,1.),2.);
  float through=.206+.298*deep+.41*fres;
  mirror+=vec3(.844,.683,.493)*pow(max(0.,dot(reflection,normalize(vec3(-.30,.65,-.69)))),99.);
  #ifdef MELT
    mirror*=vec3(.748,.847,.926);
    through=.157+.254*deep+.38*fres;
  #endif
  through=min(.86,through+.113*load.b);
  vec3 bottom=mix(tint*vec3(.694,.696,.629),vec3(.077,.071,.061),deep*.73);
  vec3 water=mix(bottom,mirror,through)*(.68+.32*shade)*(.84+.16*sunlit);
  float rimLight=smoothstep(.19,.85,sunward+.24*wash+.13*grit);
  vec3 rimSpec=vec3(.954,.901,.789)*lip*sunlit*(.019+.394*rimLight);
  vec3 col=mix(ground,water,pool)+rimSpec;
  #ifdef MELT
    // Filter sub-grain sparkle by projected diameter, never by frame.
    float top=bed.crown;
    // The compressed peat stays visible through the shallow melt in a pad.
    col*=1.-.167*load.b*(1.-pool);
    col+=.074*load.g*sunlit;
    vec3 drift=normalOf(p,bed.top);
    float glint=pow(smoothstep(.27,.5,mineral.g),3.)*(1.-smoothstep(.001,.0035,scale));
    float blue=smoothstep(-.002,.009,bed.bank);
    float frost=smoothstep(-.011,.0,bed.bank+.012*grit)*(1.-load.b);
    float shadow=1.-smoothstep(.0,.0067,abs(bed.bank+.0034));
    float soft=clamp(.5+.32*dot(drift,sun)+.21*grit,.0,1.);
    vec3 ice=mix(vec3(.154,.263,.335),vec3(.542,.766,.844),soft);
    vec3 snow=mix(vec3(.52,.675,.798),vec3(.947,.969,.988),
      smoothstep(-.21,.57,dot(normalize(drift+.18*vec3(micro.x,0.,micro.z)),sun)));
    snow*=.92+.135*grit+.082*lump.b;
    snow+=.17*glint;
    vec3 cap=mix(ice,snow,blue)*(.77+.23*sunlit)*(1.-.26*load.b)*(.64+.36*shade);
    cap*=.73+.27*smoothstep(.15,.72,top);
    col=mix(col,col*(.89+.61*grit)+vec3(.186,.217,.227),frost*(1.-pool)*.74);
    col=mix(col*(1.-.47*shadow),cap,smoothstep(.101,.49,top));
  #endif
  gl_FragColor=vec4(col,1.);
}
`

// The two beds have identical tessellation and keep separate height fields.
let sharedGrid
function grid(){
  const geo=new T.PlaneGeometry(2,2,1180,724)
  geo.deleteAttribute('normal')
  geo.deleteAttribute('uv')
  const p=geo.attributes.position
  const spread=(a,s)=>s*a+Math.sign(a)*12*Math.max(0,(Math.abs(a)-.91)/.09)**4
  for(let i=0;i<p.count;i++)p.setXY(i,spread(p.getX(i),1.58),spread(p.getY(i),1.15))
  return geo
}

export function soilFloor(uniforms,melting=false){
  const style=soilStyle
  const name=melting?'thaw':'mud',shot=shotAt(cue(name))
  const mid=ballAt(shot.from+shot.frames/2).x
  const contacts=impacts.filter(e=>shotAt(e.frame)===shot).map(e=>({
    u:e.x-mid+sedimentSize[0]/2,v:e.z+.24+sedimentSize[1]/2,
    sx:e.kind==='shoe'?.207:.068,sz:e.kind==='shoe'?.092:.062
  }))
  const material=new T.ShaderMaterial({
    uniforms:{...uniforms,
      aggregate:{value:sediment(melting?401:327,1536,contacts)},
      oxide:{value:new T.Vector3(...style.oxide)},umber:{value:new T.Vector3(...style.umber)},
      dryTop:{value:new T.Vector3(...style.dryTop)},
      waterTable:{value:melting?.002:style.mudTable},
      wetness:{value:style.wetness},sunGain:{value:style.sunGain},
      snowLip:{value:style.snowLip}
    },
    defines:melting?{MELT:1}:{},vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide
  })
  const floor=new T.Mesh(sharedGrid??=grid(),material)
  floor.frustumCulled=false
  return floor
}

// Bent stems sit on the mineral bed and emerge as the snow recedes.
// The ground and the water depth-test them, including during a footfall.
export function meadowStems(floor,geometry){
  const material=new T.ShaderMaterial({
    uniforms:floor.material.uniforms,side:T.DoubleSide,defines:{MELT:1},
    vertexShader:shared+`
      attribute vec3 colour;
      varying vec3 straw;
      void main(){
        site=position.xz;
        Soil bed=soilAt(site);
        float dry=smoothstep(-.001,.005,bed.rock);
        float height=mix(.07,1.,dry)*position.y*(1.-.94*pressureAt(site).b);
        // Keep submerged stems bent until the granular crust has gone.
        float cover=smoothstep(.01,.72,bed.crown);
        world=vec3(site.x,bed.rock+height*(1.-cover)-.004*cover,site.y);
        straw=colour;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader:shared+`
      varying vec3 straw;
      void main(){
        vec3 n=normalize(cross(dFdx(world),dFdy(world)));
        float light=.61+.83*max(0.,dot(n,sun))*sphereShade(world,sun);
        float wax=smoothstep(.002,.011,world.y);
        gl_FragColor=vec4(straw*light*(.65+.35*wax),1.);
      }
    `
  })
  return new T.Mesh(geometry,material)
}
