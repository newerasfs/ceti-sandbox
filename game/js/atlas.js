/* js/shaders-planet.js — shared planet-space fields and optical shells. */
const VS=`varying vec3 vO,vN,vW;void main(){vO=position;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
// Cell centers and their three-way corners interpolate only the simulation
// residual. There is no nearest-site lookup in the natural surface pass.
const faultGL=`
uniform float faults;
uniform sampler2D faultMap;
vec2 faultUV(vec3 p){
 p/=max(1.e-6,abs(p.x)+abs(p.y)+abs(p.z));
 if(p.z<0.)p.xy=(1.-abs(p.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),p.xy));
 return p.xy*.5+.5;
}`;
// North-up, +X at Greenwich, east towards -Z. texel centres are identical
// on CPU and GPU. RGB albedo or moisture, height, chill, climate, RG signed metres + climate + lights.
const atlasCoords=`
uniform sampler2D chartData,chartPaint,chartOld;
uniform float cloudSurvey,dustCoat;
uniform vec4 chartMode; // map index, transition, airless, procedural detail quality
uniform vec4 chartInfo; // width, physical radius in m, liquid mask strength, edit scale in m
uniform vec4 chartDatum; // vertical offset, metres/code, frost, ice latitude
uniform vec3 deepSea,shelfTint;uniform vec4 liquidOpt;
vec2 atlasUV(vec3 p){
 return vec2(.5+atan(-p.z,abs(p.x)+abs(p.z)>0.?p.x:1.)/6.283185307,.5-atan(p.y,max(1.e-9,length(p.xz)))/3.141592654);
}
vec4 atlasTex(sampler2D map,vec3 p){
 vec2 uv=atlasUV(p);
 #ifdef CETI_FRAGMENT
 // Bias a discontinuous longitude derivative back to the spherical footprint.
 #ifdef CETI_GRAD
 // Cap anisotropy at the poles. A single longitude texel represents
 // vanishing physical width there, but latitude still has full resolution.
 vec2 longitudinal=vec2(p.z,-p.x)/(6.283185*max(.000001,length(p.xz)*max(.125,length(p.xz))));
 return texture2DGradEXT(map,uv,vec2(dot(longitudinal,dFdx(p.xz)),dFdx(uv.y)),vec2(dot(longitudinal,dFdy(p.xz)),dFdy(uv.y)));
 #else
 float crossSeam=step(.49,fwidth(uv.x));
 float correction=log2(clamp(length(fwidth(p))*.16,.00001,1.));
 return texture2D(map,uv,correction*crossSeam);
 #endif
 #else
 return texture2D(map,uv);
 #endif
}
// Hardware filtering a packed 16-bit value rounds the two bytes
// independently. Decode before interpolating, including at the seam.
float atlasMetres(vec2 uv){
 vec2 code=texture2D(chartData,uv).rg;
 return dot(floor(code*255.+.5),vec2(256.,1.))-32768.;
}
float atlasBed(vec3 p,float edit){
 vec2 dims=vec2(1.,.5)*max(2.,chartInfo.x);
 vec2 grid=atlasUV(p)*dims-.5,f=fract(grid);
 vec2 a=(floor(grid)+.5)/dims,b=a+1./dims;
 float lo=mix(atlasMetres(a),atlasMetres(vec2(b.x,a.y)),f.x);
 float hi=mix(atlasMetres(vec2(a.x,b.y)),atlasMetres(b),f.x);
 return mix(lo,hi,f.y)*chartDatum.y+chartDatum.x+edit*chartInfo.w;
}
`;
const atlasLand=`
// Shared albedo for orbital fragments and the local mesh. Real RGB maps
// keep their own pixels. Procedural maps carry smoothly blended habitat
// weights, so climate and palette edits need no new geometry.
uniform vec3 chartSoil,chartPeak,ss,floe,silt,shelfColor;
uniform vec4 hydro,ecology,world,biosphere;
uniform float tl;
uniform vec4 geotype;
uniform vec3 seamTint,bedrock;
uniform vec4 chartEco; // viability, stellar spectrum, methane, temperature
// Never filter the two bytes of a signed height independently. At a
// distance the secondary height channel supplies area-averaged mip levels.
float visibleBed(vec3 p,float edit,float pixel){
 float t=chartMode.x<.5?smoothstep(1.05,3.8,pixel*chartInfo.x/6.283185):0.;
 if(t<=0.)return atlasBed(p,edit);
 float average=(atlasTex(chartPaint,p).g*255.-128.)/240.;
 float h=(average+edit)*chartInfo.w+chartDatum.x;
 if(t>=1.)return h;
 return mix(atlasBed(p,edit),h,t);
}
vec4 atlasSoil(vec3 p,float h){
 vec4 sampleMap=atlasTex(chartPaint,p);
 if(chartMode.y<1.)sampleMap=mix(atlasTex(chartOld,p),sampleMap,chartMode.y);
 vec3 c=sampleMap.rgb;
 float pixel=max(length(dFdx(p)),length(dFdy(p)));
 float ice=max(chartDatum.z,smoothstep(chartDatum.w,chartDatum.w+.036,abs(p.y)+max(h,0.)*.000009));
 if(chartMode.x<.5){
   float wet=c.r,chill=c.b;
   float high=smoothstep(.024,.19,max(h,0.)/chartInfo.w+.079*(sampleMap.a-.5));
   float cold=smoothstep(.43,.88,chill+.009*(285.-chartEco.w));
   float shore=chartInfo.z*(1.-smoothstep(.0,.009,abs(h)/chartInfo.w));
   float arid=1.-smoothstep(.16,.42,wet);
   float exposure=h/chartInfo.w;
   vec2 bedding=noisePair(p*23.+sd)-.5;
   bedding*=1.-smoothstep(.018,.075,pixel);
   vec2 veins=(noisePair(p*88.+sd+2.2*bedding.xyx)-.5)*(1.-smoothstep(.004,.016,pixel));
   float fine=(n(p*340.+sd+2.3*veins.yxy)-.5)*(1.-smoothstep(.0012,.006,pixel));
   float strata=.45*bedding.y+.39*veins.x+.24*fine;
   float ore=smoothstep(-.19,.29,exposure+.31*strata+.23*(sampleMap.a-.5));
   vec3 base=mix(chartSoil,chartPeak,.18*high+.7*ore+.07);
   base*=.69+.55*sampleMap.a+.25*strata;
   // Arid provinces expose dust or quartz sand between the old escarpments.
   float bareDry=(1.-chartMode.z)*(1.-smoothstep(.0,.08,chartInfo.z))*(1.-chartEco.z);
   vec3 quartz=mix(vec3(.39,.28,.19),vec3(.86,.7,.47),ore);
   vec3 oxide=mix(vec3(.245,.126,.086),vec3(.81,.476,.306),ore);
   base=mix(base,mix(quartz,oxide,dustCoat),bareDry*.51);
   // Seasonal canopy reaches the lower mountain slopes. Exposed rock
   // gradually replaces it above the treeline, followed by the snowline.
   float temperate=smoothstep(.04,.40,chartEco.y);
   vec3 sand=mix(chartPeak,vec3(.76,.55,.31),.72);
   vec3 meadow=mix(vec3(.33,.145,.22),vec3(.32,.425,.16),temperate);
   vec3 forest=mix(vec3(.19,.064,.11),vec3(.054,.215,.105),temperate);
   vec3 canopy=mix(meadow,forest,smoothstep(.36,.79,wet+.11*strata));
   canopy=mix(canopy,sand,.87*arid);
   canopy=mix(canopy,vec3(.35,.34,.23),cold*.83);
   canopy=mix(canopy,forest*.85,shore*wet);
   vec3 summit=mix(base,vec3(.44,.40,.34),.63);
   float bare=smoothstep(.095,.29,exposure+.075*strata);
   c=mix(base,mix(canopy,summit,bare),chartEco.x);
   c=mix(c,vec3(.79,.66,.48),shore*(1.-wet*.66)*.71);
   float snowline=.32+.0022*(chartEco.w-hydro.x-13.)-.19*abs(p.y);
   ice=max(ice,chartEco.x*smoothstep(snowline,snowline+.065,exposure+.056*strata));
   if(chartEco.z>.5){
     c=mix(base,chartPeak*(.66+.48*sampleMap.a),chill*.69);
     c=mix(c,chartSoil*.46,.47*wet+.25*shore);
   }
   // Regional deposits and wind-scoured tholin ridges are fixed to
   // the same coordinates on both sides of the mesh transition.
   float grain=(n(p*117.+sd)-.5)*(1.-smoothstep(.003,.014,pixel));
   if(chartEco.z>.5){
     float phase=184.*dot(p,vec3(.69,.34,.19))+10.*sampleMap.a+3.1*grain;
     float sand=(1.-high)*(1.-smoothstep(.34,.83,abs(p.y)));
     float crests=pow(.5+.5*cos(phase),3.)*(1.-smoothstep(.6,3.,fwidth(phase)));
     c*=.85+.22*strata+.23*high;
     c=mix(c,c*vec3(.69,.51,.43),sand*(.76-.42*crests));
     c=mix(c,vec3(.12,.082,.051),.6*shore);
   }else if(chartInfo.y>9556500.&&chartMode.z<.5&&ecology.x<.5&&liquidOpt.x==0.){
     // Arid and alpine districts remain visible on high-gravity worlds
     // beyond the biological treeline. Respect the simulated shoreline.
     float warmth=smoothstep(233.,288.,chartEco.w);
     float lee=smoothstep(.22,.75,arid+.15*strata)*(1.-high);
     c=mix(c,vec3(.71,.47,.245)*(.89+.41*strata),lee*warmth*.63);
     c=mix(c,vec3(.31,.28,.25)*(.94+.47*strata),high*.56);
     ice=max(ice,smoothstep(.8,1.,chill+.006*(277.-chartEco.w)+.12*strata)*smoothstep(.02,.2,chartInfo.z));

   }
   if(province.x>.0){
     // High plateau deposits contrast with the darker, freshly exposed
     // material on fault scarps and crater floors.
     float deposits=smoothstep(.02,.14,exposure+.16*strata+.23*(sampleMap.a-.5));
     float scarp=1.-smoothstep(-.23,-.09,exposure+.14*strata);
     c*=.81+.27*deposits-.22*scarp;
     c=mix(c,chartPeak*(.74+.4*sampleMap.a),.24*deposits);
   }
   if(province.w>.0){
     float rock=h/chartInfo.w;
     if(province.x==2.)c=mix(c,vec3(.16,.13,.14),.7*smoothstep(.57,.84,sampleMap.a-rock));
     if(province.x==3.)c*=1.+.11*cos(57.*rock+3.*sampleMap.a);
     if(province.x==4.)c=mix(c,vec3(.92,.8,.68),.85*(1.-smoothstep(-.175,-.043,rock)));
   }
   c*=1.+.28*strata+.12*grain+.09*fine;
   // Resolve finer grains only within their pixel footprint.
   if(pixel<.0018){
     float dust=n(p*1350.+veins.yxy+sd)-.5;
     c*=1.+.13*dust*(1.-smoothstep(.00035,.0018,pixel));
   }
   if(tl>.5&&chartInfo.z>.01)ice=max(ice,1.-smoothstep(.04,.31,dot(p,ss)+.29*(sampleMap.a-.5)+.006*(chartEco.w-273.)));
   if(chartEco.x>.0)ice=max(ice,smoothstep(.83,1.,chill+.008*(hydro.x+4.-chartEco.w)));
 }
 // Ferric ochre accumulates more readily on bright dust than on
 // exposed, dark basalt. Use the same reflectance at both scales.
 if(dustCoat>0.&&chartMode.x>.5){
   float dust=smoothstep(.43,.88,c.r);
   vec3 tint=vec3(c.r*1.12,.74*c.g+.258*c.r,.89*c.b+.058*c.r);
   vec3 basalt=vec3(.79*c.r,.82*c.g+.1*c.r,c.b+.051*c.r);
   c=mix(c,mix(basalt,tint,dust)*(.53+.53*dust),dustCoat);
 }
 if(chartMode.x==4.){
   // The measured Titan mosaic is low contrast under the tholin veil.
   float phase=283.*dot(p,vec3(.73,.19,.28))+14.*sampleMap.r;
   float dune=pow(.5+.5*cos(phase),3.)*(1.-smoothstep(.45,2.7,fwidth(phase)));
   c=max(vec3(.026),(c-.31)*1.58+.3);
   c*=1.+(.27*dune-.14)*(1.-smoothstep(.28,.65,abs(p.y)));
 }
 if(chartMode.x==3.){
   float caldera=atlasTex(chartData,p).b;
   c=mix(c,vec3(.21,.105,.047),.57*caldera)+vec3(1.3,.32,.035)*pow(caldera,5.);
 }
 vec3 frost=vec3(.77,.84,.88);
 if(ice>.001&&chartMode.x<.5){
   // Regional ice facies. A thin isocontour of value noise made
   // unbroken dark loops even on entirely frozen oceans.
   vec3 plate=p*(4.+4.4*world.y)+sd;
   vec2 drift=noisePair(plate)-.5;
   vec2 fieldIce=noisePair(octave(plate)+1.4*drift.xyx)-.5;
   float floes=(n(p*59.+sd+fieldIce.xyx*2.)-.5)*(1.-smoothstep(.006,.026,pixel));
   float debris=smoothstep(.03,.46,drift.x+.67*fieldIce.y+.39*floes);
   frost=mix(floe,silt,.26*debris)*(.93+.16*drift.y+.18*fieldIce.x+.18*floes);
 }
 return vec4(mix(c,frost,ice),ice);
}
vec3 atlasSea(float h){return mix(deepSea,shelfTint,.86*exp(min(h,0.)/liquidOpt.z));}
vec3 atlasColor(vec3 p,float h,float water,vec4 soil){
 vec3 ocean=atlasSea(h);
 if(chartMode.x<.5&&chartEco.z<.5){
   // Abyss, continental slope and the shallow shelf respond to the
   // actual sea level. Do not scatter isolated noise blobs in deep water.
   float depth=max(0.,-h/chartInfo.w);
   float shelf=1.-smoothstep(.004,.064,depth);
   float slope=1.-smoothstep(.044,.27,depth);
   vec3 basin=deepSea*mix(.39,.84,slope);
   ocean=mix(basin,shelfTint,.59*shelf+.065*slope);
   ocean=mix(ocean,atlasSea(h),.21*(1.-smoothstep(.001,.018,depth)));
   if(ecology.x>.5){
     float light=clamp(.65+.26*biosphere.y+.33*biosphere.z*p.y-.24*abs(p.y),.08,1.);
     float niche=ecology.y==1.?light:ecology.y==2.?light*shelf:
         ecology.y==3.?1.-slope:smoothstep(.38,.72,soil.r);
     float bloom=ecology.w*niche*smoothstep(hydro.x,hydro.x+6.,chartEco.w)*
       (1.-smoothstep(319.,335.,chartEco.w));
     ocean=mix(ocean,shelfColor,.17*shelf+.22*bloom*slope);
   }
 }
 if(chartMode.x==2.)ocean=mix(soil.rgb,ocean,.24)*vec3(1.13,1.15,1.13);
 return mix(soil.rgb,ocean,water*(1.-soil.a));
}
// A body-fixed impact field. Each excavation and rim fits within its
// cell. Sampling a 3D lattice avoids meridian cuts and polar stretching.
float impactGrain(vec3 p,float scale,float pixel,vec3 sun){
 float resolved=1.-smoothstep(.05,.37,pixel*scale);
 if(resolved<=0.)return 0.;
 vec3 q=p*scale+sd;
 vec3 id=floor(q);
 vec2 jitter=noisePair(id);
 vec3 delta=fract(q)-(.29+.42*vec3(jitter,n(id+42.)));
 float r=.09+.19*jitter.y;
 float t=length(delta)/r;
 float shape=exp(-19.*(t-.91)*(t-.91));
 float inner=1.-smoothstep(.32,1.,t);
 float light=dot(sun-p*dot(p,sun),delta)/r;
 return resolved*(.116*shape-.087*inner+light*(.32*inner-.12*shape));
}
vec3 exposedRock(vec3 albedo,vec3 p,float px,vec3 L,float solid){
 if(solid<=.001||px>.075)return albedo;
 vec3 q=p*17.+sd;
 vec2 folds=noisePair(q)-.5;
 vec2 beds=(noisePair(octave(q)+1.2*folds.yxy)-.5)*(1.-smoothstep(.009,.058,px));
 vec3 cut=p*122.+sd+3.*beds.xyx+folds.yxy;
 vec2 cracks=(noisePair(cut)-.5)*(1.-smoothstep(.002,.012,px));
 float ridge=.31-abs(cracks.y*1.6+.43*beds.x);
 float shade=.14*folds.x+.24*beds.x+.23*cracks.x+.19*ridge;
 float detail=1.-smoothstep(.001,.006,px);
 shade+=detail*.24*(n(octave(cut)+cracks.yxy)-.5);
 float barren=(1.-chartInfo.z)*(1.-chartEco.x);
 if(barren>.05){
   shade+=barren*(impactGrain(p,16.,px,L)+impactGrain(p,52.,px,L));
   if(chartMode.w>1.5)shade+=barren*impactGrain(p,147.,px,L);
 }
 float k=solid*(1.-smoothstep(.017,.075,px));
 if(chartMode.x>.5)k*=.08+.68*(1.-smoothstep(.0001,.001,px));
 return albedo*max(.48,1.+k*shade);
}
float atlasSlope(vec3 p,vec3 sun,float height,float delta,float water,float px){
 float ds=max(6.283185/chartInfo.x,min(px,.08));
 if(chartMode.x<.5){
   // A central difference along the incident light works at both poles.
   vec3 tangent=sun-p*dot(sun,p);
   float incidence=length(tangent);
   vec3 dx=tangent*(ds/max(.005,incidence));
   float a=visibleBed(normalize(p+dx),delta,px);
   float b=visibleBed(normalize(p-dx),delta,px);
   float gain=clamp(19.*.00345*chartInfo.y/chartInfo.w,3.,28.)/(ds*chartInfo.y);
   float diffuse=.5*(a-b)*gain*incidence;
   float hollow=clamp((.5*(a+b)-height)*gain,-.32,.45);
   float relief=1.-diffuse*inversesqrt(1.+3.*diffuse*diffuse)-.4*hollow;
   return mix(relief,1.,max(water,smoothstep(.024,.086,px)));
 }
 vec3 east=normalize(vec3(p.z,0.,-p.x)+vec3(1.e-7,0.,0.)),north=cross(p,east);
 vec2 forward=vec2(atlasBed(normalize(p+east*ds),delta),atlasBed(normalize(p+north*ds),delta));
 vec2 L=vec2(dot(east,sun),dot(north,sun));
 float gain=mix(6.7,2.1,water);
 return mix(clamp(1.-dot(forward-height,L)*gain/(ds*chartInfo.y),.58,1.38),1.,water);
}
vec3 atlasGlint(vec3 p,vec3 eye,vec3 sun,float liquid,float day){
 float spread=1.+min(10.,48.*dot(fwidth(p),fwidth(p)));
 return vec3(1.,.91,.73)*liquid*day*1.06*pow(max(0.,dot(p,normalize(eye+sun))),161./spread)/spread;
}
`;
// Семейство, цвет включений, порода, число периодов на 128 м,
// шероховатость, интенсивность свечения. Цвет хранится как в макроатласе.
const surfaceTypes={
 airless:      [0,0xbfb6ab,0x645e5d,21,.94,0],
 martian:      [1,0xe29b62,0x763a27,9,.88,0],
 desert:       [1,0xffdb91,0x9d602d,5,.86,0],
 titan_like:   [1,0xebb474,0x593123,3,.44,0],
 frozen:       [2,0x89e2fa,0xb6d5f6,8,.26,0],
 glacial:      [2,0x319bbc,0xd4e7ef,4,.32,0],
 ammonia:      [2,0xc0f4ba,0x6a9690,14,.38,.07],
 mixed:        [2,0x7ed2eb,0x91679a,11,.34,.02],
 io:           [3,0xffbd36,0x89622c,12,.72,1.3],
 lava:         [3,0xff4b0d,0x32262c,7,.56,2.4],
 copper:       [3,0x51dec0,0x90472c,15,.36,.19],
 saffron:      [3,0xffce36,0x996c24,19,.69,.32],
 brine:        [4,0xfff9cd,0x9a8f71,8,.47,0],
 rose:         [4,0xfecde3,0x9a516e,13,.41,.035],
 scarlet:      [4,0xff8d67,0x872227,17,.43,.075],
 earth:        [5,0xa5ad57,0x503b29,14,.71,0],
 marine:       [5,0x71bc91,0x3c6542,18,.61,0],
 jade:         [5,0x84e8b6,0x205d44,9,.59,.08],
 olive:        [5,0xb5bd58,0x595032,22,.67,0],
 lacustrine:   [5,0xadd87c,0x4b5332,11,.57,0],
 island:       [6,0xe1df9c,0x6e6c46,16,.64,0],
 azure:        [6,0x6aecff,0x33668d,10,.55,.09],
 oceanic:      [6,0x57d5cb,0x395958,19,.47,.03],
 superoceanic: [6,0x5391fa,0x192f4c,5,.40,.17],
 opal:         [6,0xf9dfed,0x93799b,12,.51,.08],
 beltsea:      [6,0xdab977,0x5c5134,7,.65,0],
 ink:          [7,0x38fdc6,0x272540,15,.63,.36],
 purple:       [7,0xf275fb,0x532a76,11,.42,.29],
 indigo:       [7,0x5f9bff,0x26245c,6,.44,.49],
 rust:         [8,0xe48952,0x5c3229,23,.73,0],
 venusian:     [8,0xfbd286,0x85643f,5,.79,0],
 super_earth:  [8,0xb6a791,0x594e45,9,.82,0],
 hothouse:     [8,0xffec8b,0x70652e,18,.45,.04],
 locked:       [8,0xe0b7ad,0x453850,13,.64,.035],
 gas_giant:    [9,0xf6d8b2,0x77523c,24,.8,0],
 ice_giant:    [10,0xa5fcff,0x344a91,14,.4,0],
 oceanic_giant:[11,0xf5fbfe,0x145276,8,.5,0]
};
function surfaceProfile(b){
 const u=b.u,id=FieldModels.type(b);
 if(b.atlas.surfaceId===id)return;
 b.atlas.surfaceId=id;
 const [mode,vein,rock,frequency,rough,glow]=surfaceTypes[id]||surfaceTypes.airless;
 u.geotype.value.set(mode,frequency,rough,glow);
 u.seamTint.value.setHex(vein);u.bedrock.value.setHex(rock);
}
const PlanetAtlas=(()=>{
 function init(b){
   const key=b.fx&&SOLAR_MAPS[b.name]?({Earth:2,Io:3,Titan:4,Venus:5,Mercury:6,Jupiter:7}[b.name]||1):0;
   const uniforms={geotype:{value:new T.Vector4()},seamTint:{value:new T.Color()},bedrock:{value:new T.Color()},chartSoil:b.ocean?b.u.rockColor:b.u.c1,chartPeak:b.u.c3,
     chartEco:{value:new T.Vector4()},chartMode:{value:new T.Vector4(key,1,+(b.kind==='airless'||!b.atm),visualTier())},
     chartOld:{value:null},chartInfo:{value:new T.Vector4(0,1,0,1)},chartDatum:{value:new T.Vector4(0,1,0,2)},
     liquidOpt:{value:new T.Vector4(b.solution?.fraction||0,b.solution?.ior||(b.kind==='cryo'?1.29:1.333),b.solution?.attenuation||33,0)},
     shelfTint:{value:new T.Color(b.solution?.shelf||WORLD_TYPES[b.variant]?.shallow||0x377f81)},
     dustCoat:{value:0},cloudSurvey:{value:0},chartPaint:{value:null},chartData:{value:null},deepSea:{value:new T.Color()}};
   Object.assign(b.u,uniforms);b.atlas={uniforms,epoch:0};
 }
 function texture(p,w){
   const t=new T.DataTexture(p,w,w/2,T.RGBAFormat);
   t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;
   t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
   t.needsUpdate=true;
   return t;
 }
 function dispose(b){
   const a=b.atlas;a.dead=true;a.cancelBake?.();a.preview=null;GiantWeather.release(b);a.controller?.abort();a.staged=null;
   for(const k of ['chartPaint','chartData','chartOld'])a.uniforms[k].value?.dispose();
   a.grid=null;
 }
 function allocate(w,unit){return terrainKernel.allocate(w,unit)}
 function write(...args){return terrainKernel.write(...args)}
 function publish(b,g){
   const a=b.atlas;if(a.dead)return;
   for(const [k,arr] of [['chartPaint',g.paint],['chartData',g.data]]){
     const u=a.uniforms[k];
     if(k==='chartPaint'&&u.value&&!g.quick&&g.w>512){
       a.uniforms.chartOld.value?.dispose();a.uniforms.chartOld.value=u.value;
       a.uniforms.chartMode.value.y=0;a.switchTime=performance.now();
     }else{
       u.value?.dispose();
       if(k==='chartPaint'){
         a.uniforms.chartOld.value?.dispose();a.uniforms.chartOld.value=null;a.uniforms.chartMode.value.y=1;
       }
     }
     u.value=texture(arr,g.w);
     // Height is a packed signed value. Hardware mip filtering loses precision.
     if(k==='chartData'){
       u.value.generateMipmaps=false;u.value.anisotropy=1;
       u.value.magFilter=u.value.minFilter=T.NearestFilter;
     }else {
       // ShaderMaterial r128 reads raw sRGB in the existing display-referred palette.
       // Only colour maps use sRGB. Alpha and height fields stay linear.
       if(g.real)u.value.encoding=T.sRGBEncoding;
       imageFilters.apply(u.value);
     }
   }
   a.uniforms.cloudSurvey.value=+!!g.weather;
   a.grid=g;a.epoch++;sync(b,SurveyField.profile(b));
 }
 function sync(b,f){
   const a=b.atlas,g=a.grid,u=a.uniforms;
   const offset=g.real&&!g.dem?0:g.dem?(b.pg?.atlasEpoch===a.epoch&&f.water>.001?-1000*b.pg.sl:0):
     (g.level-(f.titan||f.water>.001?f.level:0))*f.scale*(f.titan?.48:1);
   const polar=g.real&&b.kind==="airless"?2:b.name==='Mars'?.985:f.titan||f.gas||!b.water?2:pgClamp(.92+(f.temp-287)*.002,.57,1.08);
   u.chartEco.value.set(+FieldModels.viable(f),f.sun,+f.titan,f.temp);
   u.chartInfo.value.set(g.w,f.R,f.gas?0:f.water,f.scale);
   u.chartDatum.value.set(offset,g.unit,g.real&&b.kind==="airless"?0:f.frost,polar);
   u.deepSea.value.copy(f.titan||b.ocean||b.solution?b.u.solvent.value:b.u.c2.value);
   if(b.martian){
     const m=b.u.province.value;
     const limit=m.x===5.?.73+.15*m.z:.944+.12*m.z;
     u.chartDatum.value.w=limit+.22*sstep(199,279,f.temp);
   }
   if(b.solution){
     u.deepSea.value.set(b.solutionTones[0]);
     u.shelfTint.value.set(b.solutionTones[1]);
   }
   if(b.solution)u.chartDatum.value.w=pgClamp(.68+(b.T-b.freeze)/70,.56,1.08);
   if(b.name==='Earth')u.deepSea.value.setRGB(.026,.106,.192);
 }
 function read(b,p){
   const {grid:g,uniforms:u}=b.atlas,w=g.w,d=g.data;
   const x=(.5+Math.atan2(-p.z,p.x)/pgTau)*w-.5,y=pgClamp((.5-Math.asin(pgClamp(p.y,-1,1))/Math.PI)*w*.5-.5,0,w/2-1);
   const i=Math.floor(x),j=Math.floor(y),a=x-i,c=y-j;
   let bed=0,climate=0,wet=0,high=0,chill=0;
   for(let n=0;n<4;n++){
     const k=4*((i+(n&1)+w)%w+Math.min(w/2-1,j+(n>>1))*w);
     const wt=(n&1?a:1-a)*(n&2?c:1-c);
     bed+=wt*(256*d[k]+d[k+1]-32768);climate+=wt*d[k+2]/255;
     if(!g.real){
       wet+=wt*g.paint[k]/255;chill+=wt*g.paint[k+2]/255;
       const alt=Math.max(0,256*d[k]+d[k+1]-32768)*g.unit/u.chartInfo.value.w;
       high+=wt*sstep(.024,.19,alt+.079*(d[k+2]/255-.5));
     }
   }
   return {bed:bed*g.unit+u.chartDatum.value.x,climate,habitat:g.real?null:{wet,high,chill}};
 }
 // Cooperative slices leave the physics clock and input queue responsive.
 function slice(rows,fn,stop){
   return new Promise((resolve,reject)=>{
     let j=0;
     function tick(){
       if(stop())return resolve(false);
       const end=performance.now()+(MOB?2:4);
       try{do{fn(j++)}while(j<rows&&performance.now()<end)}catch(error){reject(error);return}
       if(j<rows)setTimeout(tick,0);else resolve(true);
     }
     tick();
   });
 }
 // Snapshot only the numeric inputs used by the shared sampler. Meshes,
 // local textures and simulation state never cross the worker boundary.
 function snapshot(b){
   if(!b.optical)thVis(b,0,0);
   const u={};
   for(const name of ['province','sd','ecology','strata','biosphere']){
     const v=b.u[name].value;
     u[name]={value:typeof v==='number'?v:{x:v.x,y:v.y,z:v.z,w:v.w}};
   }
   const f=SurveyField.profile(b);
   f.b={name:b.name,fx:b.fx,kind:b.kind,island:b.island,variant:b.variant,
     martian:!!b.martian,ocean:b.ocean?{shape:b.ocean.shape}:null,u};
   return f;
 }
 function bake(b,target){
   const a=b.atlas;
   if(a.dead||a.target===target&&a.pending)return;
   a.cancelBake?.();
   // Only the current subject needs the full-size CPU and GPU copies.
   a.target=target;
   if(target<=512&&a.preview){
     if(a.grid!==a.preview)publish(b,a.preview);
     return;
   }
   if(a.grid?.w===target)return;
   const f=a.inputs??=snapshot(b);
   if(!a.grid){
     const preview=terrainKernel.painter(f,128);
     for(let j=0;j<64;j++)preview.row(j);
     preview.grid.quick=true;publish(b,preview.grid);
   }
   const widths=[...new Set([512,1024,target])].filter(w=>w<=target&&w>a.grid.w);
   const workers=[];
   let done,closed=false,grid,next,complete,stage=0;
   a.progress=0;
   function stopWorkers(){
     for(const worker of workers)worker.terminate();
     workers.length=0;grid=null;
   }
   a.pending=new Promise(resolve=>{done=resolve});
   function finish(){
     if(closed)return;
     closed=true;stopWorkers();a.pending=null;a.cancelBake=null;done();
   }
   a.cancelBake=finish;
   function accept(grid){
     if(closed||a.dead)return;
     if(grid.w===512)a.preview=grid;
     if(grid.w>a.grid.w)publish(b,grid);
     if(grid.w===target)finish();
   }
   let fallback=false;
   async function local(){
     if(closed||fallback)return;
     fallback=true;stopWorkers();
     a.progress=null;
     try{
       for(const w of widths){
         if(closed)return;
         if(a.grid.w>=w)continue;
         const {row,grid}=terrainKernel.painter(f,w);
         if(!await slice(w/2,row,()=>closed||a.dead))return;
         accept(grid);
       }
     }finally{finish()}
   }
   if(target===512||typeof Worker==='undefined'){local();return}
   // Only one strip in flight per worker. Send completed LODs to the GPU
   // atomically, never a partially filled map or a previous target's result.
   function dispatch(worker){
     const rows=Math.min(32,grid.w/2-next);
     if(rows<=0)return;
     worker.postMessage({width:grid.w,start:next,rows});next+=rows;
   }
   function startStage(){
     grid=terrainKernel.painter(f,widths[stage]).grid;
     complete=next=0;
     for(const worker of workers)dispatch(worker);
   }
   function receive({data:{height,paint,start,rows},target:worker}){
     if(closed||fallback)return;
     grid.data.set(height,start*grid.w*4);grid.paint.set(paint,start*grid.w*4);
     complete+=rows;
     if(grid.w===target)a.progress=Math.floor(200*complete/target);
     if(complete!==grid.w/2){dispatch(worker);return}
     accept(grid);
     if(!closed){stage++;startStage()}
   }
   try{
     const threads=Math.max(1,Math.min(MOB?2:4,(navigator.hardwareConcurrency||2)-1));
     for(let i=0;i<threads;i++){
       const worker=new Worker('js/terrain-worker.js');
       workers.push(worker);
       worker.onerror=e=>{e.preventDefault();console.warn('Резервный расчёт рельефа',e.message);local()};
       worker.onmessageerror=local;
       worker.onmessage=receive;
       worker.postMessage({lattice:fieldTex.image.data,profile:f});
     }
     startStage();
   }catch{local()}
 }
 function request(b){
   const a=b.atlas;
   if(a.staged&&!(vm==='surf'&&sel===b)){publish(b,a.staged);a.staged=null}
   if(b.belts&&!b.fx){GiantWeather.request(b);return}
   if(Observatory.request(b)||b.belts)return;
   const focused=b===sel||(!sel&&(b===fol||!fol&&b.pgPx>innerHeight*.32));
   // Two RGBA buffers plus a mip chain. Avoid allocating 128 MiB
   // of CPU copies on every phone just to show a selected planet.
   const cap=MOB&&(navigator.deviceMemory||4)<=4?2048:4096;
   const target=focused?Math.min([1024,2048,4096,4096][renderTier.level],cap,R.capabilities.maxTextureSize):512;
   if(a.grid?.w!==target||a.pending&&a.target!==target)bake(b,target);
 }
 function update(b){
   const a=b.atlas,m=a.uniforms.chartMode.value;
   surfaceProfile(b);
   if((b.pgPx>24&&!b.previewPass)||sel===b||a.grid?.w>512||a.target>512)request(b);
   a.uniforms.dustCoat.value=b.u.airOpt.value.z;
   m.z=+(b.kind==='airless'||b.atm<.012);m.w=visualTier();
   if(m.y<1){
     m.y=sstep(0,470,performance.now()-a.switchTime);
     if(m.y===1){a.uniforms.chartOld.value?.dispose();a.uniforms.chartOld.value=null}
   }
   if(a.grid&&(b.pgPx>3||sel===b))sync(b,SurveyField.profile(b));
 }
 return {init,update,request,read,publish,allocate,write,slice,dispose};
})();
