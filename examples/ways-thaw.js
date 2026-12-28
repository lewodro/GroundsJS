// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Use the walk survey in metres. Only evaluate the nearest stride.
export function bootTrail(points) {
  const segments=points.slice(1).map(([x,z],i)=>{
    const [u,v]=points[i]
    return `axis+=(${(x-u).toFixed(6)})*clamp((${v.toFixed(5)}-p.y)/${(v-z).toFixed(5)},0.,1.);`
  })
  return `
    float axis=${points[0][0].toFixed(6)};
    ${segments.join('\n')}
    float lane=p.x-axis;
    float slush=smoothstep(.22,.53,abs(lane)+.15*(pits.r-.5))*
      (1.-smoothstep(.72,1.14,abs(lane)));
    s.colour=mix(s.colour,vec3(.21,.14,.083)*(.53+pits.g),slush*(.38+.52*crust));
    s.rough=mix(s.rough,.42+.28*pits.g,slush);
    // Grains coalesce into broken islands where brine drains from the crust.
    vec3 granules=gTex(p*5.7+pits.gb*.21,5.7);
    float compact=smoothstep(.12,.42,lip+slush*.71);
    float chunks=smoothstep(.49,.65,granules.r+.56*(pits.b-.5));
    float brine=(1.-chunks)*compact;
    float shell=compact*chunks;
    s.colour=mix(s.colour,vec3(.69,.75,.78)*(.52+.64*granules.b),shell*.8);
    s.colour*=1.-brine*(.18+.34*granules.g);
    s.rough=mix(s.rough,.21+.58*chunks,compact);
    s.slope+=(granules.gb-.5)*shell*.36;
    // A walker steps out of the flooded ruts onto the snowy verge.
    float detour=1.28+.17*sin(p.y*.93);
    bool dryStep=lane>.66;
    if(dryStep) lane-=detour;
    float pace=dryStep?.71:.62;
    float walk=dryStep?p.y+.106*sin((p.y-.082)*1.71):p.y;
    float stride=floor(walk/pace+.5);
    float side=mod(stride,2.)*2.-1.;
    vec2 jitter=vec2(sin(stride*(dryStep?2.16:1.72)),cos(stride*(dryStep?1.83:2.39)));
    vec2 foot=vec2(lane-.109*side,walk-stride*pace)-jitter*vec2(.071,.082);
    foot.x+=foot.y*(.14*side+.3*jitter.x);
    vec2 sole=foot+(.006+.009*thaw.g)*(pits.rg-.5);
    vec2 back=abs(sole-vec2(0.,.095))*vec2(21.,21.);
    float heel=length(max(back-.64,0.))+.64;
    vec2 front=abs(sole+vec2(.0,.052))*vec2(16.,10.8);
    float toe=length(max(front-vec2(.38,.56),0.)*vec2(1.61,2.27));
    float dist=min(toe,heel)+.105*(pits.r-.5);
    float printMask=1.-smoothstep(.78,1.11,dist);
    float lug=smoothstep(.23,.77,sin(sole.y*238.+abs(sole.x)*53.));
    float spill=(1.-smoothstep(1.,1.62,dist+.27*(pits.g-.5)))*smoothstep(.85,1.08,dist);
    s.colour=mix(s.colour,vec3(.39,.267,.148),spill*(.12+.26*pits.b));
    float lipShade=1.-smoothstep(.02,.31,abs(dist-1.));
    s.colour*=1.-.24*lipShade;
    s.colour=mix(s.colour,vec3(.18,.15,.117)*(.86+.48*lug),printMask*(.57+.39*thaw.r));
    s.slope-=lipShade*vec2(foot.x,foot.y-(toe<heel?-.046:.088))*5.;
    if(dryStep){
      float load=.67+.29*sin(stride*1.82);
      s.colour=mix(s.colour,vec3(.69,.78,.87),printMask*(1.-load));
      float tread=1.-smoothstep(.007,.017,abs(sole.x));
      float relief=(1.-tread)*lug;
      s.colour=mix(s.colour,vec3(.39,.49,.61)*(.77+.42*relief),printMask*load);
      s.slope+=printMask*vec2(sign(sole.x)*.18,.24)*relief;
      s.ao*=1.-.39*lipShade*load;
    }
    s.rough=mix(s.rough,.43,printMask);
  `
}

// Broad compaction survives the terrain grid. Tread details stay in GLSL.
export function bootDepth(lane,z){
  const dry=lane>.66
  if(dry) lane-=1.28+.17*Math.sin(z*.93)
  if(Math.abs(lane)>.44) return 0
  const pace=dry?.71:.62
  const walk=dry?z+.106*Math.sin((z-.082)*1.71):z
  const i=Math.floor(walk/pace+.5), side=i%2===0?-1:1
  const dx=lane-.109*side-.071*Math.sin(i*(dry?2.16:1.72))
  const dz=walk-i*pace-.082*Math.cos(i*(dry?1.83:2.39))
  const across=dx+dz*(.14*side+.3*Math.sin(i*(dry?2.16:1.72)))
  const q=(across/.061)**4+(dz/.142)**4
  return .027*(dry?1+.29*Math.sin(i*1.82):1)*Math.max(0,1-q*.44)**2
}

// Share the winter tree survey with the height and melt fields. Each
// influence is local to the cells touched by its drift.
export function winterStand(ways,centre){
  let seed=547
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const trees=[], cells=new Map()
  for(let i=0;i<320;i++){
    const x=rand()*60-30,z=rand()*60-30
    if(Math.abs(x-centre(z))<1.6 || ways.mask(x,z)>.1) continue
    const r=.065+.31*rand()**1.5
    const tree={x,z,r}
    trees.push(tree)
    for(let j=Math.floor(z-1.6);j<=Math.floor(z+1.6);j++){
      for(let k=Math.floor(x-1.6);k<=Math.floor(x+1.6);k++){
        const key=j*128+k
        if(!cells.has(key)) cells.set(key,[])
        cells.get(key).push(tree)
      }
    }
  }
  function drift(x,z){
    const row=cells.get(Math.floor(z)*128+Math.floor(x))
    if(!row)return 0
    let h=0
    for(let i=0;i<row.length;i++){
      const t=row[i], dx=x-t.x,dz=z-t.z
      const d=Math.hypot(dx,dz)-t.r
      if(d>.96)continue
      const well=Math.max(0,1-Math.max(0,d)/.31)
      const lee=Math.max(0,1-((d-.29-dx*.17)/.46)**2)
      const shoulder=d-.12-.056*Math.sin(13*dz+5*dx)
      const skirt=Math.max(0,1-Math.abs(shoulder)/.274)
      h+=-.12*well*well+.084*lee*lee*(.61+dx*.53)+.099*skirt*skirt
    }
    return Math.max(-.13,Math.min(.11,h))
  }
  // Thaw proceeds farther on the sun-facing side of the trunk.
  function thaw(x,z){
    const row=cells.get(Math.floor(z)*128+Math.floor(x))
    if(!row) return 0
    let melt=0
    for(const t of row){
      const dx=x-t.x,dz=z-t.z
      const d=Math.hypot(dx,dz)-t.r
      const sun=Math.max(0,-dx*.8-dz*.48)
      const reach=.17+.27*sun+.046*Math.sin(16*dx-10*dz)
      if(d<reach) melt=Math.max(melt,Math.min(1,(reach-d)*10))
    }
    return melt
  }
  return {trees,drift,thaw}
}
