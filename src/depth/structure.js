// GroundsJS, https://github.com/maxliebscher/GroundsJS
// SPDX-FileCopyrightText: 2026 Max Liebscher
// SPDX-License-Identifier: Apache-2.0
// Wrap registered GLSL entry points after their declarations. Use the same
// coordinates on both sides of the cache boundary, including the distant path.
const courses = `
// Move each shared joint by less than half a pitch. Map either side
// back to the original cell so the material still owns its bevel.
float course(float x, int row, float spread){
  float k = floor(x+.5);
  float delta = (hash4(ivec2(int(k),row),611u).x-.5)*spread;
  float side = x-k-delta;
  return k+.5*side/(.5-sign(side)*delta);
}
`

const cobbles = `
void settledSetts(vec2 p, inout Surface s) {
  vec2 bed = gTex(p*.093,.093).gb-.5;
  vec2 spread = gTex(p*.42+.06*bed,.42).rg-.5;
  // Lay short runs over a drifting substrate. Each shared row boundary
  // has its own offsets at the two ends of a run. Their interpolation
  // keeps joints closed without pulling the neighbouring courses along.
  vec2 q = p + .082*bed + .036*spread;
  // Shift runs as a whole. Keep curvature small within each socket.
  q.x+=.107*sin(q.y*.86)+.043*sin(q.y*1.41);
  q.y+=.135*sin(q.x*.74)+.031*sin(q.x*1.66);
  // Lay a shallow fan across settlement hollows. Move both sides of
  // a course together before dividing it into individual sockets.
  vec3 hollow=gTex(q*.137,.137);
  q.y+=.078*sin(2.07*q.x+.71*q.y+1.6*hollow.b)+.059*(hollow.g-.5);
  q.x+=.052*sin(2.82*q.y+.55*q.x+.46*hollow.g);
  float y=q.y/.115;
  float lineId=floor(y+.5);
  float run=q.x/.31+hash4(ivec2(int(lineId),3),924u).g;
  ivec2 start=ivec2(int(floor(run)),int(lineId));
  float offsetA=hash4(start,925u).r;
  float offsetB=hash4(start+ivec2(1,0),925u).r;
  // Short straight stretches meet at a displaced joint instead of
  // bending the stone on either side of the change in direction.
  float jog=mix(offsetA,offsetB,fract(run))-.5;
  float side=y-lineId-.66*jog;
  q.y=.115*(lineId+.5*side/(.5-sign(side)*.66*jog));
  vec2 local;
  float row = course(q.y/.115, -911, .21);
  int r = int(floor(row));
  float offset = hash4(ivec2(r,0),21u).x;
  q.x+=.048*sin(3.21*q.x+offset*12.)*(offset-.5);
  // A replacement block spans a pair of existing sockets. Reuse the
  // outer joint positions and remove only the shared internal bevel.
  float rawColumn=q.x/.14+offset;
  float column=course(rawColumn,r,.48);
  float pair=floor(column*.5);
  vec4 repair=hash4(ivec2(int(pair),r),724u);
  float longBlock=step(.95-.14*smoothstep(.35,.68,hash4(ivec2(floor(pair*.33),floor(row*.17)),987u).g),repair.x);
  // Size the repair in metres. Only merge a compact pair and remove
  // the original centre joint from the mapping as well as the bevel.
  int first=int(pair)*2;
  float startJoint=2.*pair+.48*(hash4(ivec2(first,r),611u).x-.5);
  float endJoint=2.*pair+2.+.48*(hash4(ivec2(first+2,r),611u).x-.5);
  float extent=endJoint-startJoint;
  longBlock*=1.-step(1.94,extent);
  column=mix(column,pair*2.+(rawColumn-startJoint)/extent,longBlock);
  q = vec2(.14*(column-offset), .115*row);
  vec4 id = cobblesCell(q,local);
  vec2 origin=q-local;
  // Taper the face towards one end. Keep the original joint centre fixed.
  vec2 edge = local/vec2(.07,.0575);
  vec2 limit = max(vec2(0.),1.-abs(edge));
  vec2 skew=(id.ba-.5)*.043;
  vec2 shoulder=(id.rg-.5)*.013*(1.-edge.yx*edge.yx);
  q += limit*(edge.yx*skew+shoulder);
  // The grazing footprint is long along the view but still resolves
  // joints across it. Integrate their coverage along the projected axes.
  float footprint = gFp;
  gFp = min(gFp, .012 + .18*gFp);
  cobblesSurface(q,s);
  gFp = footprint;
  vec2 width = max((abs(gDx)+abs(gDy))*.5,vec2(.001));
  width.x/=mix(1.,extent,longBlock);
  vec2 distanceToBed = vec2(.07,.0575)-abs(local);
  // Resolve the two joint families independently. The projected long
  // axis may already span a full course while the other is still crisp.
  vec2 pitch=vec2(.14,.115);
  vec2 fadeJoint=smoothstep(.48*pitch,1.08*pitch,width);
  width=min(width,vec2(.006+.27*footprint));
  vec2 across = clamp((.009+width-distanceToBed)/(2.*width),0.,1.);
  across = mix(min(across,.009/width),.018/pitch,fadeJoint);
  float cover = across.x+across.y-across.x*across.y;
  float farJoint = smoothstep(.009,.042,footprint);

  float exposed = smoothstep(-.014,-.006,s.depth);
  float chip = smoothstep(.56,.82,gTex(q*2.35+id.gr,2.35).b);
  float corner = smoothstep(.52,.96,length(edge));
  float damage = chip*corner*exposed;
  s.depth += exposed*((id.g-.5)*.004+dot(id.rg-.5,local)*.067) - .006*damage;
  s.colour *= 1.-.44*damage;
  // Truncate one corner along a bedding fault. Leave a lighter strip
  // where the break exposes fresh rock above the joint fill.
  vec2 toward = edge*sign(id.rg-.5);
  float fault = dot(toward,vec2(.73,1.))+.18*(chip-.5);
  float line = mix(.84,1.82,id.b);
  // Split the opposite end along independently tilted bedding planes.
  // Unequal shoulders give the remaining stone five to seven sides.
  vec2 bevel=abs(edge)+vec2(.17,-.13)*toward.yx;
  float facet=max(dot(bevel,vec2(.79,.54)),dot(bevel,vec2(.37,.91)));
  float cut=facet-(.71+.36*id.a)+.12*(chip-.5);
  float broken = smoothstep(-.06,.09,max(fault-line,cut))*exposed*(1.-farJoint);
  float strip = (1.-smoothstep(.0,.105,abs(fault-line)))*exposed*(1.-farJoint);
  s.depth = mix(s.depth,-.014+.003*chip,broken);
  s.colour = mix(s.colour*(1.+.42*strip),vec3(.118,.099,.063)*(.76+.41*chip),broken);
  s.rough = mix(s.rough,.96,broken);
  // One decision per stone. Eroded bedding leaves groups of sunken
  // stones, with occasional complete losses on the least worn margins.
  float washout=gTex(origin*.24,.24).r;
  float loss=smoothstep(.81,.96,washout+.39*id.w-.23*gWear);
  vec3 fill=gTex(p*3.7,3.7);
  float settled=loss*(1.-smoothstep(.021,.055,footprint));
  float soil=-.015+.006*(fill.r-.5);
  s.depth=mix(s.depth,soil,settled);
  s.colour=mix(s.colour,vec3(.132,.114,.072)*(.51+fill.b),settled);
  s.slope=mix(s.slope,(fill.gb-.5)*.52,settled);
  s.rough=mix(s.rough,.97,settled);
  // Fine grit lodges in empty sockets. Moss takes hold on the
  // protected side and rises just far enough to seed the shoot pass.
  float socket=(1.-smoothstep(-.014,-.008,s.depth))*(1.-farJoint);
  vec3 crumbs=gTex(p*11.7+.13*fill.rb,11.7);
  float pile=socket*smoothstep(.48,.73,crumbs.g+.44*(fill.b-.5));
  float cushion=socket*(1.-smoothstep(.31,.77,gWear))
    *smoothstep(.42,.69,hollow.g+.38*(fill.r-.5)+.28*(crumbs.r-.5));
  s.depth+=.004*pile+(.005+.004*crumbs.b)*cushion;
  s.colour=mix(s.colour,vec3(.183,.138,.087)*(.56+.86*crumbs.b),pile);
  s.colour=mix(s.colour,vec3(.091,.161,.032)*(.49+.87*crumbs.g),cushion);
  s.ao=mix(s.ao,.78+.14*crumbs.r,cushion);
  float replacement = longBlock*exposed*(1.-settled)*(1.-broken);
  float vein = abs(edge.y+edge.x*(repair.g-.5)+.19*(chip-.5)+repair.w-.5);
  float quartz = (1.-smoothstep(.012,.07+footprint*14.,vein))*(1.-farJoint);
  vec3 rock=mix(vec3(.343,.24,.192),vec3(.445,.441,.388),repair.b);
  s.colour=mix(s.colour,rock*(.83+.28*fill.g+.48*quartz),replacement*.84);
  s.depth+=replacement*(.003+.002*edge.x);
  float polished = smoothstep(.44,.94,gWear)*(1.-settled);
  s.depth=mix(s.depth,-.005,polished*exposed*.58);
  s.slope*=1.-.52*polished*exposed;
  s.rough=mix(s.rough,.54,polished*exposed);
  s.colour*=1.-.24*polished*(.35+.65*exposed);
  // Integrate a light face and dark joint once. Multiplying a filtered
  // joint over already dark mortar turned the middle distance to mud.
  float unresolved=.5*(fadeJoint.x+fadeJoint.y);
  vec3 crown=mix(vec3(.246,.251,.263),vec3(.497,.468,.412),mix(id.w,.5,unresolved));
  float mortar=min(1.,cover*(1.21-.21*unresolved));
  crown*=.71+.51*washout;
  vec3 paving=mix(crown*(1.-.16*polished),vec3(.065,.059,.042),mortar);
  s.colour=mix(s.colour,paving,farJoint*(1.-settled));
  s.ao=mix(s.ao,1.-.36*mortar,farJoint);
  s.slope*=1.-.84*farJoint;
}
#define cobblesSurface settledSetts
`

const sand = `
// A thin wind deposit leaves the crown exposed while filling the
// adjoining joint. A thicker layer carries its own relief over both.
float driftCover(vec2 world,float amount,float bed,inout Surface cover){
  if(amount<=.002 || amount>=1.) return amount;
  float shelter=gTex(world*.81,.81).g;
  float depth=mix(-.019,.008,amount)+.007*(shelter-.5)+.46*cover.depth;
  float width=min(.007,.0018+.23*gFp);
  float exposed=smoothstep(-width,width,depth-bed);
  float burial=smoothstep(.57,1.,amount);
  cover.depth=mix(max(bed,depth),cover.depth,burial);
  cover.slope*=.46+.54*burial;
  return mix(exposed,1.,burial)*smoothstep(.0,.21,amount);
}
void windRipples(vec2 p, inout Surface s) {
  vec3 air = gTex(p*.112,.112);
  vec2 q = p + vec2(.15,.23)*(air.gb-.5);
  q.y += .036*(gTex(p*.48,.48).b-.5);
  sandSurface(q,s);
  float exposed = (.42+.58*smoothstep(.18,.69,air.r))*(1.-.65*gWear);
  // Interfere a secondary train with the main one. A crest can end
  // where the trains cancel, without a discontinuity in either height.
  float phase = q.y*61.+1.8*sin(p.x*3.+air.b);
  float crossWind = q.y*53.+q.x*6.;
  float drift = smoothstep(.37,.69,air.g)*.55;
  float wave = mix(sin(phase)-.23*sin(2.*phase),sin(crossWind),drift);
  float gradient = mix(cos(phase)-.46*cos(2.*phase),.87*cos(crossWind),drift);
  // Beyond the ray window the layer mixer samples depth directly. Average
  // subpixel ripple heights so each crest cannot carve a slot in the mask.
  float resolved = 1.-smoothstep(.006,.026,gFp);
  s.depth = -.004 + .0055*wave*exposed*resolved;
  s.slope = .32*s.slope - vec2(.03*drift*cos(crossWind),.33*gradient)*exposed*resolved;
  s.colour *= 1.+.135*wave*exposed*resolved;
  s.ao = mix(1.,s.ao,exposed);
}
#define sandSurface windRipples
`

const slabs = `
void weatheredSlabs(vec2 p, inout Surface s) {
  // Mix narrow border runs with full flags and offcuts.
  float row = course(p.y/.60, -2047, .39);
  float stagger = mod(floor(row),2.)*.5;
  float start = .26*(hash4(ivec2(int(floor(row)),0),615u).g-.5);
  p = vec2(.90*(course(p.x/.90+stagger+start,int(floor(row)),.36)-stagger), .60*row);
  vec2 local;
  vec4 id = slabsCell(p,local);
  vec2 lip = vec2(.45,.30)-abs(local);
  vec3 chip = gTex(p*3.1+id.ba,3.1);
  // A fracture crosses the corner at an angle specific to this flag.
  float fracture = dot(lip,vec2(.65+id.w,.7+id.y))-.055*id.x*id.x;
  float edge = min(min(lip.x,lip.y)-.004,fracture);
  // A soft inclusion can pull a whole flake out of an exposed arris.
  float spall=smoothstep(.58,.8,chip.g+.31*(chip.r-.5));
  edge += (chip.b-.5)*.014-.021*spall;
  float face = smoothstep(-.001,.004+gFp*.7,edge);
  float exposed = 1.-smoothstep(.008,.045,gFp);
  slabsSurface(p,s);
  // Mineral bands run through one flag at a time. Pitting is strongest
  // where softer inclusions meet the surrounding aggregate.
  vec3 strata = gTex(p*.39+id.rb,.39);
  float vein = dot(local,vec2(id.x-.5,.61))+.10*(strata.r-.5)+.016*(chip.g-.5);
  float band = (1.-smoothstep(.0,.014+gFp,abs(vein)))*smoothstep(.25,.68,strata.b);
  vec3 fleck = gTex(p*18.6+chip.rb*.19,18.6);
  float soluble = .56*fleck.g+.28*chip.r+.16*strata.g+.07*band;
  float pits = smoothstep(.56,.73,soluble)*(1.-smoothstep(.004,.012,gFp));
  float material = face*exposed;
  s.depth -= material*(.0017*pits+.0005*band);
  s.colour *= 1.+material*(.39*band-.35*pits+.23*(chip.g-.5)+.35*(fleck.r-.5));
  s.colour *= mix(vec3(1.),vec3(1.09,.93,.81),material*smoothstep(.43,.75,strata.g)*id.z);
  s.rough = mix(s.rough,.9,pits*material);
  // Lost support under one end of a flag tips the whole rigid face.
  // Choose the bearing at its centre so the pitch is constant per slab.
  vec3 supportBed=gTex((p-local)*.19,.19);
  float loose=smoothstep(.55,.84,supportBed.r+.43*(id.b-.5));
  vec2 pitchFlag=(id.zw-.5)*.014+loose*(supportBed.bg-.5)*.071;
  float tilt=dot(local,pitchFlag)+.005*(id.y-.5)-loose*.009;
  tilt=clamp(tilt,-.021,.004);
  vec2 footprint = max(abs(gDx),abs(gDy));
  float width = max(.001,lip.x<lip.y ? footprint.x : footprint.y);
  // Width in the original flag domain can be more than twice the
  // world pitch on the short side of a displaced course boundary.
  float support = 1.58*width;
  float seam = clamp((.005+.5*support-edge)/support,0.,min(1.,.018/support));
  float joint = mix(1.-face,seam,smoothstep(.005,.016,width))*exposed;
  s.depth = mix(s.depth+tilt,-.012+.004*chip.g,joint);
  // Carry the integrated dirt line through the height fade. Resolve
  // both axes independently when the view grazes the long joints.
  vec2 pixel=max(vec2(.001),.79*(abs(gDx)+abs(gDy)));
  vec2 strip=min(vec2(.008)/pixel,clamp((.008+pixel-lip)/(2.*pixel),0.,1.));
  float distant=(strip.x+strip.y-strip.x*strip.y)*(1.-exposed);
  s.colour *= 1.-.33*joint-.79*distant;
  float stain=(1.-smoothstep(.0,.037+gFp,edge))*smoothstep(.39,.71,chip.g+.25*(strata.r-.5));
  s.colour*=1.-stain*exposed*.26;
  s.colour = mix(s.colour,vec3(.075,.054,.032)*(.48+chip.r),joint*.84);
  s.slope -= pitchFlag*face;
  s.ao*=1.-.24*loose*(1.-smoothstep(.0,.046,edge));
  s.ao *= 1.-.28*joint;
  vec3 fines = gTex(p*9.8+id.zw,9.8);
  float grit = joint*smoothstep(.43,.72,fines.g+.36*(chip.r-.5));
  s.depth += grit*.004;
  s.colour = mix(s.colour,vec3(.183,.14,.088)*(.53+fleck.g),grit);
  // Fine roots spread over trapped grit and climb the ragged lip.
  float shade=smoothstep(.45,.7,strata.b+.38*(chip.b-.5));
  float fringe=1.-smoothstep(.0,.011+.012*fleck.g,edge);
  float moss=shade*fringe*exposed*smoothstep(.28,.65,fines.g+.36*(fleck.r-.5));
  s.depth=mix(s.depth,max(s.depth,-.002+.008*fleck.b),moss);
  s.colour=mix(s.colour,vec3(.091,.134,.033)*(.54+.83*fleck.g),moss);
  s.ao=mix(s.ao,.83,moss);
  s.rough = mix(s.rough,.98,joint);
  // A corner loses its support, cracks across the face and pitches down.
  // Leave the intact side in place. Dust darkens the lower fragment.
  float weak=step(.82,id.b);
  vec2 toward=local*sign(id.rg-.5);
  float fault=dot(toward,vec2(.34+.75*id.w,.88))-.085-.29*id.r
    +.096*(strata.b-.5)+.049*(chip.r-.5)+.033*abs(sin(toward.x*21.+id.w*6.));
  float split=weak*face*(1.-smoothstep(.002,.006+.57*gFp,abs(fault)))
    *min(1.,.008/max(.001,gFp));
  float sunk=weak*face*smoothstep(-.004,.006+gFp,fault);
  float drop=sunk*(.004+.021*max(0.,fault));
  s.depth-=drop+.009*split;
  s.ao*=1.-.56*split-.19*sunk;
  s.colour*=1.-.76*split-.105*sunk;
  s.rough=mix(s.rough,1.,split);
  vec3 batch=mix(vec3(.71,.81,.94),vec3(1.19,1.02,.89),id.g);
  s.colour*=mix(vec3(1.),batch*(.73+.54*id.r),1.-joint);
}
#define slabsSurface weatheredSlabs
`

const tilth = `
// Intersect a sloping cap with three pairs of fracture planes. Neighbouring
// clods may overlap, but each footprint ends inside its four-site search.
float fragments(vec2 p,uint salt) {
  ivec2 base=ivec2(floor(p-.5));
  float height=0.;
  for(int i=0;i<4;i++){
    ivec2 site=base+ivec2(i%2,i/2);
    vec4 h=hash4(site,salt);
    vec2 d=p-vec2(site)-.5-.56*(h.xy-.5);
    float a=6.283*h.w;
    d=mat2(cos(a),sin(a),-sin(a),cos(a))*d;
    float rim=max(max(abs(d.x),abs(d.y)*1.24),abs(d.x+.79*d.y)*.96);
    float cap=.15+.16*h.y+dot(d,h.zw-.5)*.49;
    height=max(height,min(cap,1.45*(.23+.28*h.z-rim)));
  }
  return height;
}
void roughTilth(vec2 p, inout Surface s) {
  float footprint = gFp;
  gFp = min(footprint,.006+.11*footprint);
  tilthSurface(p,s);
  gFp = footprint;
  float farSoil = smoothstep(.011,.046,footprint);
  // Two intersecting shear planes split the swollen bed. The contour
  // follows the warped field, including across cache page boundaries.
  vec3 shear = gTex(p*.86,.86);
  vec3 debris = gTex(p*3.46+shear.gb*.06,3.46);
  vec2 cuts = abs(shear.rg-.5 + .21*(debris.gb-.5));
  float intact = smoothstep(.008,.113,min(cuts.x,cuts.y));
  float block = min(.0,.018*(shear.b-.6)+.012*(debris.r-.6));
  float resolved = 1.-smoothstep(.004,.023,footprint);
  vec2 brokenBed=p+.012*(shear.gb-.5)+.004*(debris.bg-.5);
  float large=fragments(brokenBed/.105,307u);
  float small=fragments(brokenBed/.034,308u);
  float crust=-.027+.068*large+.033*small+block*.41-.004*(1.-intact);
  s.depth=mix(s.depth,crust,.78*resolved);
  s.ao=mix(s.ao,.79+.6*small,resolved);
  // Dry fractured faces scatter skylight even in shadow. Powder gathers
  // on the flatter caps and leaves deep cavities cooler and less saturated.
  float dust=smoothstep(.04,.31,large+.47*small)*resolved;
  s.colour=mix(s.colour,vec3(.236,.186,.155)*(.65+.71*debris.g),.36*dust);
  s.colour+=vec3(.025,.024,.026)*(1.-intact*.58);
  s.colour*=1.+resolved*(.8*small+.45*large);
  s.colour *= 1.+resolved*(.61*(debris.r-.5)-.24*(1.-intact));
  // Ragged, bleached stubble trapped in the opened furrow.
  vec2 bed=mat2(.96,-.28,.28,.96)*p/.157;
  vec4 stem=hash4(ivec2(floor(bed)),617u);
  vec2 twig=fract(bed)-.5-(stem.xy-.5)*.24;
  float angle=stem.z*2.7;
  twig=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*twig;
  twig.y+=.49*twig.x*twig.x+.013*(debris.b-.5);
  float aa=max(.005,footprint/.157);
  float fibre=(1.-smoothstep(.006,.006+aa,abs(twig.y)))*min(1.,.017/aa);
  fibre*=step(.58,stem.w)*smoothstep(.08,.27,.39-abs(twig.x))*resolved;
  fibre*=smoothstep(.19,.62,debris.g+.32*intact);
  s.depth+=.0019*fibre;
  s.colour=mix(s.colour,vec3(.46,.309,.126)*(.72+debris.b),fibre);
  s.slope *= .73-.54*farSoil;
  s.ao = mix(s.ao,.82,farSoil);
  float moisture=smoothstep(.04,.67,gI.g+.14*(debris.b-.5));
  s.colour*=mix(vec3(1.),vec3(.58,.47,.42),moisture);
  s.rough=mix(s.rough,.72,moisture);
}
#define tilthSurface roughTilth
`

const verge = `
void trackVerge(vec2 p,inout Surface s){
  rammedEarthSurface(p,s);
  vec3 bank=gTex(p*.18,.18);
  vec3 speck=gTex(p*1.6+bank.rb*.13,1.6);
  float cover=(1.-smoothstep(.15,.43,gWear))*
    smoothstep(.56,.73,bank.g+.53*(speck.g-.5));
  float pocket=smoothstep(.056,.213,gI.g+.085*(speck.g-.5))*
    (1.-smoothstep(.14,.34,gWear));
  // Loose shoulder material slides back over the compacted edge.
  float slide=smoothstep(.22,.53,gWear)*(1.-smoothstep(.58,.93,gWear))
    *smoothstep(.34,.69,speck.b+.45*(bank.r-.5));
  s.depth+=slide*(.004+.009*speck.r);
  s.colour=mix(s.colour,vec3(.18,.127,.081)*(.6+.65*speck.g),slide*.63);
  s.rough=mix(s.rough,.94,slide);
  float root=pocket*smoothstep(.26,.64,speck.r+.24*(bank.g-.5));
  float leaf=max(root,cover*smoothstep(.18,.56,speck.b));
  s.ao*=1.-.33*pocket;
  s.depth+=.004*pocket;
  s.colour*=1.-.29*pocket;
  s.colour=mix(s.colour,vec3(.074,.141,.032)*(.49+.94*speck.r),leaf);
  s.depth+=leaf*(.002+.004*speck.r);
  s.rough=mix(s.rough,.89,leaf);
}
#define rammedEarthSurface trackVerge
`

export function profiles(layers) {
  const names = new Set(layers.map(l => l.surface.name))
  let code = names.has('cobbles') || names.has('slabs') ? courses : ''
  if (names.has('cobbles')) code += cobbles
  if (names.has('sand')) code += sand
  if (names.has('slabs')) code += slabs
  if (names.has('tilth')) code += tilth
  if (layers.some(l => l.surface.name === 'rammedEarth' && l.surface.verge)) code += verge
  for (const layer of layers) {
    const finish = layer.surface.depthFinish
    if (finish && !code.includes(finish)) code += finish
  }
  return code
}
