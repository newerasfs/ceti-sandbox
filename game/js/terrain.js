/* js/surface.js - Surface (walk) view camera and lazy high-res sphere geometry
 * Defines: setView, exitSurf, tan2, surfCam, _sg, SG
 * Needs:   state.js (sl, shd, yaw, pit, KY via camera-input.js)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
let ringSurfaceAltitude=0;
const ringSurfaceFrame={inv:new T.Matrix4(),normal:V3(),x:V3(),y:V3(),eq:V3(),target:V3()};
function ringSurfaceAxes(b){
  b.grp.updateMatrixWorld(true);
  const a=ringSurfaceFrame,r=b.pgxRing;
  a.inv.copy(b.mesh.matrixWorld).invert();
  a.normal.copy(r.axis).transformDirection(a.inv);
  a.x.copy(r.x).transformDirection(a.inv);
  a.y.crossVectors(a.normal,a.x).normalize();
  return a;
}
function ringSurfaceGo(latitude,longitude,altitude){
  if(vm!=='surf'||!sel?.pgxRing)return;
  const sl=V3(),shd=V3();let pit;
  const r=sel.pgxRing,f=ringSurfaceAxes(sel),lat=latitude*Math.PI/180,lon=longitude*Math.PI/180;
  // The target altitude is applied by the flight controller.
  f.eq.copy(f.x).multiplyScalar(Math.cos(lon)).addScaledVector(f.y,Math.sin(lon));
  sl.copy(f.eq).multiplyScalar(Math.cos(lat)).addScaledVector(f.normal,Math.sin(lat));
  const relativeHeight=altitude/(sel.rE*PGSC.earthKm)+.004;
  const ground=pgGroundR(sel,sl)/sel.vr;
  const a=r.inspectRadius*(1-r.e*r.e)/(1+r.e*Math.cos(lon-r.apsis));
  f.target.copy(f.eq).multiplyScalar(a).addScaledVector(sl,-ground-relativeHeight);
  const rise=f.target.dot(sl);
  shd.copy(f.target).addScaledVector(sl,-rise);
  if(shd.lengthSq()<1e-10)shd.copy(f.normal).addScaledVector(sl,-f.normal.dot(sl));
  pit=pgClamp(Math.atan2(rise,shd.length()),-1.42,1.42);
  if(Math.abs(latitude)<1&&relativeHeight<.023){
    const edge=1-sstep(0,1,Math.abs(latitude));
    f.target.crossVectors(f.normal,f.eq).normalize();
    shd.lerp(f.target,edge);pit+=(.24-pit)*edge;
  }
  SurveyFlight.navigate(sl,shd.normalize(),pit,altitude*1000);
}
$('ring-observer').addEventListener('toggle',()=>{
  if(!$('ring-observer').open||vm!=='surf'||!sel?.pgxRing)return;
  const a=ringSurfaceAxes(sel);
  $('ring-lat').value=(Math.asin(pgClamp(sl.dot(a.normal),-1,1))*180/Math.PI).toFixed(2);
  $('ring-lon').value=(Math.atan2(sl.dot(a.y),sl.dot(a.x))*180/Math.PI).toFixed(2);
  $('ring-alt').max=Math.ceil(3*sel.rE*PGSC.earthKm);
  $('ring-alt').value=Math.round(ringSurfaceAltitude);
});
$('ring-coordinates').addEventListener('submit',e=>{
  e.preventDefault();
  if(vm==='surf'&&sel?.pgxRing&&e.currentTarget.reportValidity()){
    ringSurfaceGo(+$('ring-lat').value,+$('ring-lon').value,+$('ring-alt').value);
    $('ring-observer').open=false;
  }
});
// Body-fixed metres. All samples, including contact tests, use the same field.
// Globe and local mesh use the same atlas plus edits to the simulation grid.
const SurveyField=(()=>{
 function hash(x){
   x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
   return (x^(x>>>16))>>>0;
 }
 function random(seed){
   return ()=>hash(seed=(seed+0x9e3779b9)|0)/4294967296;
 }
 function cloudDeck(b){
   return !!b.belts||b.kind==='gas'||b.kind==='ice'||(b.kind==='ocean'&&b.rE>2.6);
 }
 function profile(b){
   const u=b.u,env=u.biosphere.value,R=PGSC.radius(b)*1000;
   const g=pgClamp(PGSC.gravity(b),.025,50),titan=b.kind==='cryo',temp=b.T;
   const gas=cloudDeck(b);
   const air=pgClamp(b.atm,0,12),sun=env.x,flux=2**env.y;
   const water=titan?sstep(77,89,temp)*(1-sstep(122,144,temp))*sstep(.01,.08,air)
       :pgClamp(b.optical?.liquid??(b.water>.01?1:0));
   const level=titan?b.lakeLevel-.036*(1-water):(b.optical?.level??(b.pg?b.pg.sl/b.pg.scale:0));
   const frost=!titan&&b.water>.015?1-sstep((b.freeze||273)-12,(b.freeze||273)+2,temp):0;
   const life=b.kind!=='airless'&&!gas&&!titan&&air>.035&&temp>145&&temp<490&&b.water>.007&&(!b.fx||b.name==='Earth');
   const moisture=pgClamp(b.water*1.12*water+.12*air-.22*sstep(299,390,temp));
   const wind=pgClamp(.23*air+.31*Math.abs(env.y)+.27*b.surfaceTraits.storms);
   const seed=hs(u.sd.value+'|'+u.tv.value+'|terrain');
   const scale=b.pg?1000*b.pg.scale:Math.min(R*.032,22000);
   const relief=Math.min(1,R/180000)*pgClamp(g**(-.34)*(.76+.32*u.world.value.z)*
     (1-.24*wind+.12*(sun-.5)+.07*Math.log2(flux)+.12*frost-.13*water),.38,1.65);
   return {epoch:b.atlas?.epoch,datum:u.chartDatum?.value.x||0,b,R,g,titan,temp,gas,air,sun,flux,water,level,frost,life,moisture,wind,seed,
     scale,relief,sd:u.sd.value,tv:u.tv.value,crater:u.cr.value,lake:u.lakeData.value,
     habitat:pgClamp((1-Math.abs(temp-286)/174)*air*1.8),unit:b.vr/R};
 }
 const {bowl,macro,habitat}=terrainKernel;
 // Use the same triangle fan and corner averages as the PG vertex
 // shader. Interpolate the edit, never the underlying continent twice.
 const center=V3(),edgeA=V3(),edgeB=V3(),hit=V3(),weights=V3(),ray=new T.Ray();
 function residual(b,p){
   const g=b.pg;if(!g?.ready)return 0;
   const t=g.topo,i=pgNearest(t,p);
   function value(id){
     const x=pgEdit(g,id);
     return g.float===false?(pgClamp(Math.round(x*255)+128,0,255)-128)/255:x;
   }
   function corner(j){
     const k=2*j;
     return (value(i)+value(t.pair[k])+value(t.pair[k+1]))/3;
   }
   ray.direction.copy(p);
   center.fromArray(t.position,3*(i+t.off[i]));
   for(let j=t.off[i];j<t.off[i+1];j++){
     const a=t.index[3*j+1],b=t.index[3*j+2];
     edgeA.fromArray(t.position,3*a);edgeB.fromArray(t.position,3*b);
     if(ray.intersectTriangle(center,edgeA,edgeB,false,hit)){
       T.Triangle.getBarycoord(hit,center,edgeA,edgeB,weights);
       return weights.x*value(i)+weights.y*corner(a)+weights.z*corner(b);
     }
   }
   return value(i);
 }
 function biome(f,h,bed){
   const {wet,high,chill}=h;
   const cold=sstep(.43,.88,chill+.009*(285-f.temp));
   const shore=f.water*(1-sstep(0,.009,Math.abs(bed)/f.scale));
   const arid=1-sstep(.16,.42,wet),woods=sstep(.43,.78,wet);
   const name=bed<0&&f.water>.001?(f.frost>.6?'Морской лёд':f.titan?'Метановое озеро':'Море'):
     f.titan?(high>.58?'Ледяное нагорье':shore>.4?'Берег озера':wet>.54?'Русла и впадины':'Дюны'):
     !f.life?(high>.58?'Горный массив':wet>.5?'Осадочные равнины':'Скалистая пустыня'):
     high>.62?'Высокогорье':cold>.76?'Тундра':shore>.42&&wet>.43?'Заболоченный берег':
     arid>.52?'Полупустыня':woods>.52?'Влажный лес':'Луг';
   return {name,wet,high,cold,shore,arid,woods};
 }
 function sample(f,p,out,displaced=true){
   const {b,sd,tv,R,scale,titan,water,level,relief}=f;
   const x=p.x,y=p.y,z=p.z,X=x*R,Y=y*R,Z=z*R;
   const macroData=b.atlas?.grid?PlanetAtlas.read(b,p):macro(f,p);
   const climate=macroData.climate;
   const edit=residual(b,p);
   const base=macroData.bed+edit*scale;
   const region=macroData.habitat||habitat(f,p,base,climate);
   const zone=biome(f,region,base);
   let bed=base/scale,a,h,c,amp;
   // Ridged multifractal, with domain warp in physical coordinates. The
   // attenuation on lowlands leaves broad depositional plains intact.
   const warp=pgNoise(X/5100+sd,Y/5100,Z/5100)-.5;
   const upland=sstep(-.04,.21,bed+.28*warp);
   const coast=water*(1-sstep(0,.027,Math.abs(bed)));
   a=X/3400+sd+warp*1.7;h=Y/3400-warp*.78;c=Z/3400+warp;
   const cut=Math.abs(pgNoise(a*.48,h*.48,c*.48,2)-.48);
   const canyon=(1-sstep(.006,.091,cut))*(.29+.71*upland);
   let ridges=0; amp=1;
   for(let i=0;i<5;i++){
     const r=1-Math.abs(2*pgNoise(a,h,c)-1);
     ridges+=amp*(r*r-.38);
     const k=1.62*h+1.215*c,l=-1.62*a+.729*h-.972*c;
     c=-1.215*a-.972*h+1.296*c;a=k;h=l;amp*=.435;
   }
   const grain=pgNoise(X/29+sd,Y/29,Z/29,2);
   // Reduce incision in marshes. Exposed alpine slopes and dry
   // wind-carved ridges continue the mapped regional relief.
   const erosion=(1-.7*zone.shore*zone.wet)*(1-.36*zone.woods);
   let local=(23+81*zone.high+87*upland)*ridges-76*canyon*erosion+3.1*(grain-.5);
   local+=zone.arid*(1-upland)*6*Math.cos((.69*X+.34*Y+.19*Z)/74+warp*8);
   if(b.martian){
     const type=b.u.province.value.x;
     if(type===1)local-=206*canyon;
     if(type===2)local*=.41+.97*upland;
     if(type===3)local+=12*(.5+.5*Math.cos((.72*X+.18*Y+.42*Z)/62+warp*6))**3*(1-upland);
     if(type===4)local*=.08+.92*sstep(-.18,.03,bed);
     if(type===5)local+=116*ridges*upland;
   }
   if(f.crater>.02){
     local+=f.crater*(490*bowl(X/12800+sd,Y/12800,Z/12800)
           +43*bowl(X/756,Y/756+sd,Z/756)+1.4*bowl(X/23,Y/23,Z/23+sd));
   }
   if(titan){
     // Longitudinal dune trains, with an irregular wavelength and eroded crest.
     const dune=pgNoise(X/430,Y/430,Z/430);
     const wave=(.69*X+.34*Y+.19*Z)/74+warp*8+3*dune;
     local+=7*(.5+.5*Math.cos(wave))**3*(1-upland);
   }
   // Sub-atlas orogeny in physical coordinates. Ridge amplitude goes
   // continuously to zero at a flooded shore. The atlas and edits still
   // define all wet/dry signs and the same field drives contact and mesh.
   const district=pgNoise(X/35400+sd,Y/35400,Z/35400,2);
   const uplift=sstep(.26,.77,district)*(.48+.52*upland);
   const ridgeLine=1-Math.abs(2*pgNoise(X/11900+sd+warp*.45,Y/11900,Z/11900-warp*.19)-1);
   const rockBand=sstep(.05,.98,ridgeLine)**2;
   const landMask=water?sstep(0,202,base):1;
   const folded=displaced?landMask*uplift*relief*Math.min(1,R/3e5)*
     Math.max(0,rockBand*(920+460*ridges)+188*ridges+55*warp):0;
   const metre=pgNoise(X/3.5,Y/3.5+sd,Z/3.5)-.5;
   const grit=pgNoise(X/.67+sd,Y/.67,Z/.67,2)-.5;
   local=local*(1-coast*.76)+.42*metre+.083*grit;
   // Do not move the shoreline with sub-pixel erosion.
   const dry=base+folded+relief*local*(water?Math.min(1,.7*Math.abs(base)/(Math.abs(local*relief)+.01)):1);
   // A partially depleted reservoir retreats across the basin. Its
   // remaining free surface follows an equipotential sphere.
   const filled=water>.001?Math.max(dry,0):dry;
   if(out){
     out.dry=water>.001?dry:6000;
     out.tint=pgClamp(.48+.42*(climate-.5)+.26*(grain-.5)+.13*metre+.11*ridges);
     out.upland=pgClamp(upland+.001*folded);
     out.moist=zone.wet;out.zone=zone;out.edit=edit;out.bed=base;
   }
   return filled;
 }
 // Keep simulation particle impacts on their original radial field.
 const collisionHeight=(f,p)=>sample(f,p,null,false);
 return {cloudDeck,profile,sample,collisionHeight,macro,habitat,biome,residual,random,hash};
})();

// Shared, mipmapped material scans. Unpack once when a descent begins.
// Keep texture uniform objects stable across chart and preset replacements.
const GroundMaterials=(()=>{
 const scans={outcropMap:{value:null},normalTile:{value:null},coatMap:{value:null},grainMap:{value:null},scanBlend:{value:0}};
 let job,readyAt=Infinity;
 function prepare(){
   if(job)return job;
   // The bundled Basis transcoder requires a Worker. Without it retain
   // the local relief shader and avoid a rejected transcoder job.
   if(typeof Worker==='undefined'){
     job=new T.TextureLoader().loadAsync(DETAIL_MAP).then(tile=>{
       tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.needsUpdate=true;
       scans.normalTile.value=imageFilters.apply(tile);
     });
     return job;
   }
   const loader=new T.BasisTextureLoader().setTranscoderPath('lib/basis/').setWorkerLimit(1).detectSupport(R);
   job=Promise.all([
     new T.TextureLoader().loadAsync(DETAIL_MAP),
     loader.loadAsync('assets/materials/albedo-rough.basis'),
     loader.loadAsync('assets/materials/normal-height.basis'),
     loader.loadAsync('assets/materials/outcrop.basis')
   ]).then(([tile,coat,grain,outcrop])=>{
     outcrop.wrapS=outcrop.wrapT=T.RepeatWrapping;outcrop.needsUpdate=true;
     scans.outcropMap.value=outcrop;
     tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.needsUpdate=true;
     for(const tex of [tile,coat,grain,outcrop])imageFilters.apply(tex);
     scans.normalTile.value=tile;scans.coatMap.value=coat;scans.grainMap.value=grain;
     readyAt=performance.now();
   }).finally(()=>loader.dispose());
   return job;
 }
 function update(){
   scans.scanBlend.value=sstep(0,480,performance.now()-readyAt);
 }
 function uniforms(f){
   const u=f.b.u;surfaceProfile(f.b);
   // Share uniforms by reference, including ring shadow and eclipse data.
   return {...u,
     detailReach:{value:renderTier.detail},canopy:{value:null},shadeSize:{value:0},sunAxes:{value:new T.Matrix3()},texelShift:{value:V3()},
     clockTime:TU,localDisk:{value:Array.from({length:8},()=>V3())},sunDir:{value:V3()},upDir:{value:V3()},skyColor:u.ac,
     air:{value:pgClamp(f.air**.42,0,1.8)},...scans,
     offsetM:{value:V3()},offsetKM:{value:V3()},metres:{value:1/f.unit},worldToBody:{value:new T.Matrix3()},
     state:{value:new T.Vector4(+f.titan,f.temp,f.frost,f.sun)},
     bodyRadius:{value:f.R},veil:{value:0},refine:{value:1},invDist:{value:1/f.R},patchWidth:f.b.u.surveyCut,capBlend:f.b.u.capBlend,solar:{value:1},distScale:{value:1}};
 }
 const lighting=transferGL+`
 uniform vec3 sunDir,upDir,skyColor,localDisk[8];
 uniform float air,veil,solar,bodyRadius;
 uniform vec4 state,province;
 varying vec3 vEye;
 uniform sampler2D canopy;
 uniform float shadeSize;
 uniform mat3 sunAxes;
 uniform vec3 texelShift;
 float canopyMask(vec3 p){
   if(shadeSize<=0.)return 1.;
   vec3 q=sunAxes*p+texelShift;
   vec2 uv=q.xy/62.+.5;
   float edge=1.-smoothstep(20.,30.,max(abs(q.x),abs(q.y)));
   if(edge<=.0||abs(q.z)>70.)return 1.;
   float z=.5-q.z/144.-.00046;
   vec2 f=fract(uv*shadeSize-.5);
   vec2 base=(floor(uv*shadeSize-.5)+.5)/shadeSize;
   float shade=0.;
   for(int i=0;i<2;i++)for(int j=0;j<2;j++){
     vec2 offset=vec2(float(i),float(j));
     vec2 code=texture2D(canopy,base+offset/shadeSize).rg;
     vec2 w=mix(1.-f,f,offset);
     float depth=floor(255.*code.x+.001)/255.+code.y/255.;
     shade+=w.x*w.y*step(depth,z);
   }
   return 1.-.68*edge*shade*smoothstep(.018,.18,dot(sunDir,upDir));
 }
 vec3 horizon(float day){
   return mistColor(dot(upDir,sunDir),dot(-normalize(vEye),sunDir))*solar;
 }
 vec3 lightFogSource(vec3 color,vec3 normal,float occlusion,vec3 spec,vec3 emission){
   float sun=dot(upDir,sunDir),mu=dot(-normalize(vEye),sunDir);
   float day=smoothstep(-.19,.25,sun)*solar;
   vec3 beam=skyBeam(.0,sun)*solar;
   // Hemispherical skylight with the diffuse term separated from direct illumination.
   vec3 ambient=mistColor(sun,.1)*day;
   float haze=smoothstep(.15,2.,airOpt.x);
   ambient=mix(ambient,airM*airM*day*.76,haze)*min(1.,8.*(airR.g+airOpt.x));
   // Foliage and rocks occlude the direct beam more than the sky vault.
   vec3 bounce=vec3(.18,.164,.15)*day;
   float direct=max(0.,dot(normal,sunDir));
   if(diskWeight>0.){
     float extended=0.;
     for(int i=0;i<8;i++)extended+=max(0.,dot(normal,localDisk[i]))*.125;
     direct=mix(direct,extended,diskWeight);
   }
   vec3 lit=color*((.009+ambient*1.03+bounce)*mix(.64,1.,occlusion)+
         beam*occlusion*direct)+spec*day;
   lit=max(vec3(0.),lit+emission);
   vec3 endpoint=upDir*(1.+veil*airGeo.z/bodyRadius)-vEye/bodyRadius;
   return throughAir(lit,endpoint,normalize(vEye),length(vEye)/bodyRadius,sunDir,vec3(solar));
 }
 vec3 lightFog(vec3 color,vec3 normal,float occlusion,vec3 spec){
   return lightFogSource(color,normal,occlusion,spec,vec3(0.));
 }
 `;
 function ground(u){
   return spaceMaterial({uniforms:u,vertexShader:`
    attribute vec4 biome;
    attribute vec2 habitat;
    attribute vec3 parentDelta;
    uniform vec3 offsetM,offsetKM;
    uniform float refine;
    uniform mat3 worldToBody;
    uniform float metres;
    varying vec3 vEye,vMap,vNormal,vMacro;
    varying vec4 vField;
    varying vec2 vHabitat;
    void main(){
      vec3 pos=position+(1.-refine)*parentDelta;
      vec4 w=modelMatrix*vec4(pos,1.);
      vEye=worldToBody*(-w.xyz*metres);
      vMap=pos+offsetM;vMacro=(pos+offsetKM)/262144.;
      vNormal=normal;
      vField=biome;vHabitat=habitat;
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,fragmentShader:lighting+'\n#define CETI_FRAGMENT 1\n'+atlasCoords+NZ+atlasLand+opticsGL+weatherGL+cloudFieldGL+'uniform vec3 uL;\n'+ringShadowGL+`
    uniform float cloudAmount;uniform vec2 wind;uniform mat3 worldToBody;
    varying vec3 vMap,vNormal,vMacro;
    varying vec4 vField;
    varying vec2 vHabitat;
    uniform sampler2D normalTile,coatMap,grainMap,outcropMap;
    uniform float scanBlend,detailReach;
    vec2 cell;
    // Keep 1/16th of each tile as a wrap border. Explicit gradients do
    // not cross the texture discontinuity at fract(uv).
    vec4 readScan(sampler2D source,vec2 uv,vec2 dx,vec2 dy){
      vec2 coord=.5*(cell+.0625+.875*fract(uv));
      #ifdef CETI_GRAD
      return texture2DGradEXT(source,coord,.4375*dx,.4375*dy);
      #else
      return texture2D(source,coord);
      #endif
    }
    vec4 scanSurface(vec3 p,vec3 w,vec3 dx,vec3 dy,out vec3 grad,out float h){
      grad=vec3(0.);h=0.;
      vec4 c=vec4(0.);
      if(w.x>.005){
        vec4 n=readScan(grainMap,p.yz,dx.yz,dy.yz);
        grad.yz+=w.x*(n.xy-.5);h+=w.x*n.w;
        c+=w.x*readScan(coatMap,p.yz,dx.yz,dy.yz);
      }
      if(w.y>.005){
        vec4 n=readScan(grainMap,p.zx,dx.zx,dy.zx);
        grad.zx+=w.y*(n.xy-.5);h+=w.y*n.w;
        c+=w.y*readScan(coatMap,p.zx,dx.zx,dy.zx);
      }
      if(w.z>.005){
        vec4 n=readScan(grainMap,p.xy,dx.xy,dy.xy);
        grad.xy+=w.z*(n.xy-.5);h+=w.z*n.w;
        c+=w.z*readScan(coatMap,p.xy,dx.xy,dy.xy);
      }
      return c;
    }
    uniform vec4 patchWidth;
    uniform float clockTime,invDist,capBlend;
    // All projections are periodic in body metres. Derivatives for POM are
    // computed before divergent control flow, keeping the mip choice stable.
    vec3 weights(vec3 N){
      vec3 w=N*N;w*=w;return w/max(.001,dot(w,vec3(1.)));
    }
    // Block-scale aerial photography and paired heights. No chart-local
    // coordinates: the sample remains fixed during a floating-origin shift.
    vec2 deposits(vec3 p,vec3 w,float life){
      vec4 field=texture2D(outcropMap,p.yz)*w.x+
                 texture2D(outcropMap,p.zx)*w.y+
                 texture2D(outcropMap,p.xy)*w.z;
      return mix(field.xy,field.zw,life)-vec2(.38,.548);
    }
    vec4 triplanar(vec3 pos,vec3 N){
      vec3 w=weights(N);
      vec3 x=texture2D(normalTile,pos.yz).rgb-.5;
      vec3 y=texture2D(normalTile,pos.zx).rgb-.5;
      vec3 z=texture2D(normalTile,pos.xy).rgb-.5;
      vec3 g=vec3(0.,x.xy)*w.x+vec3(y.y,0.,y.x)*w.y+vec3(z.xy,0.)*w.z;
      return vec4(g-N*dot(g,N),dot(w,vec3(x.z,y.z,z.z)));
    }
    float reliefHeight(vec3 p,vec3 w,vec3 dx,vec3 dy){
      float z=0.;
      if(w.x>.005)z+=w.x*readScan(grainMap,p.yz,dx.yz,dy.yz).a;
      if(w.y>.005)z+=w.y*readScan(grainMap,p.zx,dx.zx,dy.zx).a;
      if(w.z>.005)z+=w.z*readScan(grainMap,p.xy,dx.xy,dy.xy).a;
      return z;
    }
    vec3 occlusionRay(vec3 p,vec3 N,vec3 V,float depth,vec3 dx,vec3 dy,out float sunMask){
      sunMask=1.;
      if(depth<.0005||airQuality.x<.5)return p;
      float nv=max(.18,dot(N,V));
      vec3 w=weights(N),slope=(V-N*dot(N,V))*(depth/nv);
      float layers=floor(mix(7.,4.,nv)*airQuality.x+2.);
      float stepZ=1./layers;
      vec3 q=p+slope*.5;
      float z=1.,gap=z-reliefHeight(q,w,dx,dy);
      for(int i=0;i<24;i++){
        if(gap<=0.)break;
        q-=stepZ*slope;z-=stepZ;
        float g=z-reliefHeight(q,w,dx,dy);
        if(g<=0.){
          float t=stepZ*g/min(-.00001,g-gap);
          z+=t;q+=t*slope;
        }
        gap=g;
      }
      float sun=dot(N,sunDir);
      if(airQuality.x>1.5&&sun>.0){
        vec3 L=(sunDir-sun*N)*depth/max(.12,sun);
        for(int i=1;i<=5;i++){
          float h=float(i)*.089;
          float blocker=reliefHeight(q+h*L,w,dx,dy)-z-h;
          sunMask=min(sunMask,1.-.72*smoothstep(.01,.12,blocker));
        }
      }
      return q;
    }
    // GGX normal distribution with Smith masking and Schlick Fresnel.
    vec3 mineralBRDF(vec3 N,vec3 V,float roughness,float f0){
      vec3 H=normalize(V+sunDir);
      float nh=max(0.,dot(H,N)),nv=max(.002,dot(N,V)),nl=max(.001,dot(N,sunDir));
      float a=roughness*roughness,a2=a*a,b=nh*nh*(a2-1.)+1.;
      float D=a2/(3.14159265*b*b);
      float k=.5*a;
      float vis=.25/(mix(nl,1.,k)*mix(nv,1.,k));
      float F=f0+(1.-f0)*pow(1.-clamp(dot(V,H),0.,1.),5.);
      return skyBeam(.0,dot(upDir,sunDir))*min(2.4,D*F*vis*nl);
    }
    void main(){
      vec3 N=normalize(vNormal),V=normalize(vEye);
      float d=length(vEye);
      vec3 radial=normalize(upDir-vEye*invDist);
      if(1.-dot(radial,patchWidth.xyz)>patchWidth.w+.0025)discard;
      float slope=1.-clamp(dot(N,radial),0.,1.);
      float bed=atlasBed(radial,vField.w);
      vec4 region=atlasSoil(radial,bed);
      float ice=region.a;
      float width=max(.5,fwidth(bed)*.52);
      float sea=chartInfo.z*(1.-smoothstep(-width,width,bed));
      float shore=chartInfo.z*(1.-smoothstep(.3,21.,abs(bed)))*(1.-ice);
      float nearD=d/detailReach;
      float detail=1.-smoothstep(24.,140.,nearD);
      // Large ridges use the same spherical coordinates as the atlas.
      // No dominant-axis switch on cliffs or across cube diagonals.
      vec4 hill=triplanar(vMacro,N),ledge=triplanar(vMacro*16.,N);
      vec4 coarse=triplanar(vMap/128.,N);
      vec3 regional=radial*944.+sd;
      float pixel=max(length(dFdx(regional)),length(dFdy(regional)));
      vec2 warp=noisePair(regional*.54)-.5;
      vec2 ridge=noisePair(regional+warp.yxy*1.72)-.5;
      vec2 gullies=vec2(0.);
      float amp=.57,screen=pixel;
      regional+=ridge.xyx*1.25;
      for(int i=0;i<6;i++){
        vec2 detailRock=noisePair(regional)-.5;
        gullies+=amp*detailRock*(1.-smoothstep(.26,1.3,screen));
        regional=octave(regional)+detailRock.yxy*.91;
        amp*=.72;screen*=2.02;
      }
      float drainage=smoothstep(.08,.47,gullies.x+ridge.x*.35-.47*warp.y);
      float basin=.24*warp.y+.18*ridge.y+.67*gullies.y-.13*drainage;
      float mid=scanBlend*smoothstep(85.,680.,d)*(1.-smoothstep(.007,.039,d/bodyRadius));
      vec2 block=vec2(0.);float terrainShade=0.;
      if(mid>.001){
        // A 128 km projection retains the fine scan structure at flight
        // altitude. The 32 km and 8 km layers rotate around the body axes.
        // Each period divides the 262144 m origin rebase exactly.
        vec3 wp=vMacro*2.+sd+.007*ridge.xyx+.014*warp.yxy;
        vec3 w=weights(N);
        block=deposits(wp,w,chartEco.x);
        vec3 tangent=sunDir-N*dot(sunDir,N);
        // Keep differences in the source field, independent of quad layout.
        vec3 delta=.0024*tangent;
        vec2 face=deposits(wp+delta,w,chartEco.x);
        vec2 back=deposits(wp-delta,w,chartEco.x);
        vec2 difference=back-face;
        terrainShade=mid*clamp(2.35*difference.y+.6*difference.x,-.32,.37);
        vec3 secondary=wp.yzx*4.+.026*warp.yxy;
        block+=.73*deposits(secondary,w.yzx,chartEco.x);
        if(airQuality.x>1.5){
          vec3 slopeStep=.0041*tangent.yzx;
          vec2 shape=deposits(secondary-slopeStep,w.yzx,chartEco.x)-deposits(secondary+slopeStep,w.yzx,chartEco.x);
          terrainShade+=mid*clamp(shape.y*1.65+.37*shape.x,-.24,.25);
          block+=.48*deposits(wp.zxy*16.,w.zxy,chartEco.x);
        }
        block.x*=1.17+.87*chartEco.x;
        block*=mid;
      }
      float grain=hill.w+.88*ledge.w+.51*coarse.w+basin;
      float crag=smoothstep(.016,.16,slope+.065*vField.z+.052*grain);
      float dry=1.-smoothstep(.15,.55,chartInfo.z);
      float sand=clamp((.69*dry+.81*shore+.37*(1.-vField.z))*(1.-crag)*(1.-ice),0.,1.);
      float relief=mix(.025,.008,sand)*(1.-.56*ice)*(1.-sea*(1.-ice));
      // Scan selection follows the landing climate. Transition between
      // deposits and bedrock is continuous on cliffs and in gullies.
      float latitude=abs(radial.y);
      float heat=chartEco.w-36.*latitude-.006*max(0.,bed);
      float frostLine=(1.-smoothstep(258.,276.,heat))*smoothstep(.08,.38,chartInfo.z);
      float wet=clamp(vHabitat.x+.32*shore-.33*crag+.2*drainage,0.,1.);
      float green=chartEco.x*(1.-smoothstep(.15,.55,ice))*(1.-frostLine)
                 *smoothstep(.14,.66,wet+.26*vHabitat.y);
      sand=clamp(sand+.39*(1.-wet)*(1.-ice)-.31*green,0.,1.);
      float snow=max(ice,frostLine);
      // Базовый скан выбирается по типу мира, локальные границы смешиваются ниже.
      cell=vec2(step(.62,snow),max(step(.62,snow),step(.5,chartEco.x)));
      if(cell.y<.5)cell.x=step(.012,air)*step(.2,dry);
      vec3 flow=vMap*.049087385; // 2 pi / 128 m, matches the recentering period
      vec3 coord=vMap*.25+.29*sin(4.*flow.zxy+3.*flow.yzx+sd)+.15*sin(7.*flow+flow.zxy*5.);
      vec2 primary=cell;
      // Оба периода кратны смещению начала сетки (128 м).
      vec4 strata=vapor(vMap/32.+fract(sd*.27)+.05*coarse.xyz);
      float patchMix=smoothstep(.22,.77,strata.b+.23*coarse.w);
      float deposit=clamp(.17+.5*patchMix+.23*sand+.35*crag,0.,1.);
      float scan=scanBlend*(1.-smoothstep(36.,160.,nearD))*(1.-sea*(1.-ice));
      relief*=scan;
      vec3 dx=dFdx(coord),dy=dFdy(coord);
      float shadePOM;
      vec3 local=occlusionRay(coord,N,V,relief*(1.-smoothstep(6.,36.,nearD)),dx,dy,shadePOM);
      vec3 scanNormal=vec3(0.);
      vec4 samplePBR=vec4(.45,.44,.41,.76);
      float micro=.5;
      if(scan>.001){
        samplePBR=scanSurface(local,weights(N),dx,dy,scanNormal,micro);
        if(airQuality.x>.5){
          float exposure=clamp(crag+.32*grain,0.,1.);
          vec4 splat=vec4(exposure,sand*(1.-exposure),green*(1.-exposure),snow);
          splat.xyz*=1.-snow;
          float best=max(max(splat.x,splat.y),max(splat.z,splat.w));
          cell=best==splat.x?vec2(0.):best==splat.y?vec2(1.,0.):best==splat.z?vec2(0.,1.):vec2(1.);
          float runner=max(min(max(splat.x,splat.y),max(splat.z,splat.w)),max(min(splat.x,splat.y),min(splat.z,splat.w)));
          float outcrop=deposit*smoothstep(.0,.32,best-runner);
          vec3 rockNormal;float rockHeight;
          vec4 substrate=scanSurface(local*1.59375+vec3(.31,.67,.23),weights(N),dx*1.59375,dy*1.59375,rockNormal,rockHeight);
          samplePBR=mix(samplePBR,substrate,outcrop);
          scanNormal=mix(scanNormal,rockNormal,outcrop);
          micro=mix(micro,rockHeight,outcrop);
        }
      }
      vec4 fine=triplanar(local,N);
      fine.w=mix(fine.w,micro-.45,.79*scan);
      vec4 grit=triplanar(local*8.,N);
      float footprint=max(length(dx),length(dy));
      if(airQuality.x>1.5&&detail>.01){
        vec4 secondary=triplanar(local*5.25+strata.brg*.18,N);
        grit=mix(grit,secondary,patchMix);
      }
      grit*=1.-smoothstep(.04,.26,footprint);
      fine*=1.-smoothstep(.31,1.,footprint);
      float close=1.-smoothstep(1.5,13.,nearD);
      float fleck=texture2D(normalTile,local.xy+local.z*vec2(.5,.75)).a-.5;
      float phase=6.2831853*dot(local,vec3(14.5,1.75,7.))+.72*coarse.w+fine.w*5.;
      float ripples=sin(phase)*close*(1.-smoothstep(1.3,3.14,fwidth(phase)));
      float sediment=sand*(.08*ripples+.33*grit.w);
      vec3 perturb=.48*coarse.xyz+.42*ledge.xyz+.6*hill.xyz;
      perturb+=detail*(1.-.62*sand)*((.93-.68*scan)*fine.xyz+.5*grit.xyz*close);
      // Resolve slope below the clipmap spacing from the screen-space
      // derivatives of a band-limited height field in body metres.
      vec3 axisX=dFdx(-vEye),axisY=dFdy(-vEye);
      vec3 right=cross(axisY,N),forward=cross(N,axisX);
      float area=dot(axisX,right);
      float massif=basin;
      vec3 gradient=right*dFdx(massif)+forward*dFdy(massif);
      gradient*=sign(area)*min(124.,bodyRadius*.000027)/max(.001,abs(area));
      float range=smoothstep(70.,960.,d)*(1.-smoothstep(.012,.065,d/bodyRadius));
      perturb+=range*gradient*inversesqrt(1.+3.*dot(gradient,gradient));
      perturb-=scan*1.52*(scanNormal-N*dot(scanNormal,N));
      vec3 normal=normalize(N-perturb*(1.-.52*ice));
      vec3 albedo=exposedRock(atlasColor(radial,bed,sea,region),radial,length(fwidth(radial))*.65,sunDir,1.-sea);
      float resolved=1.-smoothstep(.005,.047,d/bodyRadius);
      float cavity=clamp(.88+.59*fine.w+.31*grit.w,.46,1.);
      float textureLight=.52*grain+.22*(vField.y-.5)+detail*(.75*fine.w+sediment+.39*grit.w+.27*fleck*close);
      vec3 land=albedo*max(.31,1.+resolved*textureLight);
      land=mix(land,mix(vec3(.23,.18,.13),land,.65),crag*resolved*.49);
      float vegetation=chartEco.x*(1.-sea)*(1.-ice)*resolved;
      vec3 grove=mix(vec3(.10,.19,.075),vec3(.39,.42,.18),smoothstep(-.26,.24,basin+.25*ridge.x));
      land=mix(land,grove,.45*vegetation*(1.-crag)*smoothstep(250.,3500.,d));
      land*=1.-.13*vegetation*drainage;
      land*=clamp(1.+terrainShade+1.04*block.x+.43*block.y,.46,1.67);
      // Preserve the host mineral hue and use the measured reflectance
      // contrast within each deposit. Snow and foliage keep more local colour.
      float luminance=dot(samplePBR.rgb,vec3(.2126,.7152,.0722));
      float avg=mix(mix(.304,.451,primary.x),mix(.36,.65,primary.x),primary.y);
      vec3 soil=land*clamp(luminance/avg,.33,1.81);
      soil=mix(soil,samplePBR.rgb,.19+.27*green+.32*snow);
      soil*=1.24;
      land=mix(land,soil,.89*scan);
      // Вторая шкала ячеек даёт одновременно края трещин, гальку и поры.
      vec3 domain=vMap*(geotype.y/128.)+.043*coarse.xyz+.028*strata.brg+fract(sd*.09);
      vec4 chip=vapor(domain),dust=vapor(domain.zxy*5.+.14*chip.brg);
      float microFade=1.-smoothstep(.006,.055,footprint);
      float mesoFade=1.-smoothstep(.055,.5,footprint*geotype.y*.18);
      float opening=chip.g+.18*(dust.b-.5)*microFade;
      float fissure=(1.-smoothstep(.045,.19,opening))*mesoFade;
      float pebbles=smoothstep(.43,.88,chip.r+.13*dust.b)*mesoFade;
      float pores=(dust.a-.5)*microFade;
      float flowLine=6.2831853*dot(vMap/128.,vec3(3.,1.,2.)*geotype.y)+9.*strata.b+chip.b;
      float waveBand=(.5+.5*cos(flowLine))*(1.-smoothstep(1.2,3.14,fwidth(flowLine)));
      float flecks=smoothstep(.44,.8,dust.r)*microFade;
      float m=geotype.x,vein=fissure,shape=.32*pebbles-.19*fissure;
      float coverage=.19+.36*crag,polish=0.;
      if(m<.5){
        shape+=.24*flecks+.16*pores;vein=pebbles;
      }else if(m<1.5){
        vein=waveBand*waveBand*(1.-crag);shape=.19*vein+.17*pores+.13*ripples+.32*crag*shape;
      }else if(m<2.5){
        vein=max(fissure,.45*flecks);shape=-.53*fissure+.12*pebbles;polish=.13*(1.-vein);
      }else if(m<3.5){
        vein=fissure*smoothstep(.15,.64,strata.r+.25*chip.b);
        shape=.36*pebbles-.46*fissure+.24*pores;coverage=.52;
      }else if(m<4.5){
        vein=max(fissure,.6*flecks);shape=.3*vein+.15*step(.61,chip.r)*mesoFade;
        coverage=.25+.45*shore;polish=.12*wet;
      }else if(m<5.5){
        vein=green*smoothstep(.19,.7,chip.b+.27*pebbles)*(1.-crag);
        shape=.19*pebbles+.25*flecks-.21*fissure+.12*pores;coverage=.22+.22*wet;
      }else if(m<6.5){
        vein=clamp(.65*pebbles+.54*flecks+.3*waveBand*shore,0.,1.);
        shape=.40*vein-.19*fissure;polish=.19*wet;
      }else if(m<7.5){
        vein=fissure*(.35+.65*chip.r)+.35*flecks;
        shape=.36*vein-.19*pebbles;polish=.18*vein;
      }else{
        vein=waveBand*smoothstep(.1,.8,crag+strata.b*.48);
        shape=.28*vein+.21*pebbles-.23*fissure;
      }
      float depositMask=detail*(1.-sea*(1.-ice))*smoothstep(.0,.32,mesoFade);
      shape*=depositMask;
      vec3 contour=right*dFdx(shape)+forward*dFdy(shape);
      contour*=sign(area)*.13/max(1.e-7,abs(area));
      normal=normalize(normal-contour*inversesqrt(1.+2.4*dot(contour,contour)));
      vec3 inclusion=mix(bedrock,seamTint,clamp(vein,0.,1.));
      land=mix(land,inclusion,depositMask*min(.86,coverage+.46*vein));
      land*=clamp(1.+.98*shape+.39*pores*depositMask-.13*wet*detail,.51,1.58);
      land=mix(land,mix(vec3(.21,.26,.092),seamTint,.28),green*(1.-crag)*detail*.49);
      vec3 glowRock=seamTint*geotype.w*vein*depositMask;
      float rough=clamp(.79-.21*crag-.42*ice+.28*fine.w-.24*shore,.17,.98);
      rough=mix(rough,clamp(samplePBR.a-.17*shore,.17,.97),.88*scan);
      rough=clamp(mix(rough,geotype.z,.47*depositMask)-depositMask*(polish+.12*wet-.14*pores),.13,.97);
      // Дисперсия нормали расширяет зеркальный блик на субпиксельном рельефе.
      vec3 nx=dFdx(normal),ny=dFdy(normal);
      rough=sqrt(min(1.,rough*rough+min(.3,.34*(dot(nx,nx)+dot(ny,ny)))));
      vec3 spec=mineralBRDF(normal,V,rough,mix(.039,.022,ice));
      if(ice>.01){
        // Fracture network along the two nearest warped cell boundaries.
        vec2 uvIce=vMap.xz+vMap.y*vec2(.5,.75);
        vec2 a=uvIce/32.+.056*coarse.xz;
        vec2 g=fract(a),id=floor(a);
        float nearestCell=4.,second=4.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 offset=vec2(float(i),float(j));
          vec2 diff=offset+.16+.68*texture2D(normalTile,(mod(id+offset,4.)+.5)/4.).ba-g;
          float d2=dot(diff,diff);
          second=min(second,max(d2,nearestCell));nearestCell=min(nearestCell,d2);
        }
        float seam=(1.-smoothstep(.002,.034,second-nearestCell))*ice*detail;
        land=mix(land,deepSea+.075,.72*seam);
      }
      if(sea>.001&&ice<.999){
        float windSpeed=.35+.58*air;
        vec3 drift=clockTime*windSpeed*vec3(.011,.024,-.017);
        vec4 ripple=triplanar(vMap/8.+drift,radial);
        vec4 swell=triplanar(vMap/32.-.41*drift.yzx,radial);
        vec4 chop=triplanar(vMap/2.+2.7*drift.zxy,radial);
        vec3 wave=normalize(radial-windSpeed*(.17*swell.xyz+.13*ripple.xyz+.087*chop.xyz*detail));
        vec3 H=normalize(V+sunDir),refl=reflect(-V,wave);
        float spread=1.+min(11.,62.*dot(fwidth(wave),fwidth(wave)));
        float glint=pow(max(0.,dot(wave,H)),244./spread)/spread;
        float F0=(liquidOpt.y-1.)/(liquidOpt.y+1.);F0*=F0;
        float fres=F0+(1.-F0)*pow(1.-clamp(dot(wave,V),0.,1.),5.);
        float depth=max(0.,-bed);
        float foam=(1.-smoothstep(.15,3.8,depth))*smoothstep(-.18,.34,ripple.w+.6*chop.w);
        vec3 scatter=shelfTint*exp(-depth/liquidOpt.z)*(.23+.35*max(0.,dot(-V,sunDir)));
        vec3 seaBed=mix(albedo+scatter*resolved,vec3(.79,.86,.84),foam*resolved);
        vec3 sky=mistColor(dot(sunDir,radial),dot(refl,sunDir));
        sky*=1.-exp(-(airR.y+airOpt.x)*airMass(max(0.,dot(refl,radial)),airGeo.x));
        float liquid=sea*(1.-ice);
        spec=liquid*(sky*fres+skyBeam(0.,dot(radial,sunDir))*glint*3.1);
        land=mix(land,seaBed*(1.-fres),liquid);normal=normalize(mix(normal,wave,liquid));
      }
      float shade=coverSun(radial,sunDir,wind,cloudAmount);
      vec3 illumination=pgxShade((radial*worldToBody)*(1.+max(0.,bed)/bodyRadius));
      float occ=mix(1.,cavity*shadePOM,detail*(1.-sea))*canopyMask(-vEye);
      vec3 color=lightFogSource(land,normal,(.34+.66*shade)*occ,spec*shade*occ,glowRock);
      color*=mix(vec3(1.),illumination,.86*solar);
      // Through the orbital handoff use the same illumination and column
      // integral as the globe. Only nearby fragments resolve the micro-BRDF.
      float farField=smoothstep(.004,.07,d/bodyRadius);
      if(farField>.0){
        float sun=dot(radial,sunDir);
        float px=max(length(dFdx(radial)),length(dFdy(radial)));
        float slopes=atlasSlope(radial,sunDir,bed,vField.w,sea,px);
        vec3 glint=atlasGlint(radial,V,sunDir,sea*(1.-ice),daylight(sun));
        vec3 globe=(albedo*surfaceLight(sun)*slopes+glint)*shade*illumination;
        if(at>.00001){
          vec3 endPoint=radial*(1.+(chartInfo.z>.001?max(0.,bed):bed)/bodyRadius);
          globe=throughAir(globe,endPoint,V,d/bodyRadius,sunDir,illumination);
        }
        color=mix(color,globe,farField);
      }
      color+=vec3(1.,.69,.34)*texture2D(chartData,atlasUV(radial)).a*(1.-smoothstep(-.18,.05,dot(upDir,sunDir)))*.11;
      if(state.y>740.){
        float crack=smoothstep(.25,.55,grain+vField.y*.42);
        color+=vec3(1.46,.36,.04)*crack*smoothstep(740.,1350.,state.y);
      }
      gl_FragColor=vec4(color,capBlend);
    }`});
 }
 return {uniforms,lighting,ground,prepare,update};
})();

// A geometry clipmap is a stack of square mesh chunks. Each child replaces
// a precisely aligned hole in its parent. Mesh positions never contain AU.
$('sources-open').onclick=()=>$('atlas-about').showModal();
for(const link of $('atlas-about').querySelectorAll('a')){link.target='_blank';link.rel='noopener noreferrer'}
const Geodesy={
 frame(lat,lon){
   const a=lat*Math.PI/180,l=lon*Math.PI/180;
   const up=V3(Math.cos(a)*Math.cos(l),Math.sin(a),-Math.cos(a)*Math.sin(l));
   const east=V3(-Math.sin(l),0,-Math.cos(l));
   return {up,east,north:V3().crossVectors(up,east).normalize()};
 },
 angles(p){return [Math.asin(pgClamp(p.y,-1,1))*180/Math.PI,Math.atan2(-p.z,p.x)*180/Math.PI]}
};
class SurveyMap {
 constructor(f,dir){
   this.f=f;this.tier=renderTier;
   this.N=[28,40,56,72][renderTier.level];
   this.spacing=[.31,.24,.16,.10][renderTier.level];
   this.up=dir.clone();
   this.east=Geodesy.frame(...Geodesy.angles(dir)).east;
   this.north=V3().crossVectors(dir,this.east);
   this.root=new T.Group();this.levels=[];
   this.spare=null;this.staging=new T.BufferGeometry();
   this.staging.setIndex(new T.BufferAttribute(new Uint16Array(this.N*this.N*6),1));
   this.u=GroundMaterials.uniforms(f);
   this.material=GroundMaterials.ground(this.u);
   this.work=null;this.elapsed=0;this.point=V3();this.aux=V3();this.detail={};
   this.eye=V3();this.inverse=new T.Matrix4();this.view=new T.Matrix4();
   this.frustum=new T.Frustum();
   f.b.mesh.add(this.root);
 }
 chart(x,y,out){
   return out.copy(this.up).multiplyScalar(this.f.R)
       .addScaledVector(this.east,x).addScaledVector(this.north,y).normalize();
 }
 // Piecewise linear interpolation follows the exact diagonal of the GPU
 // triangle. Used for morph offsets, ground collision and anchoring instances.
 read(level,x,y,out){
   const {origin,step,ix,iy,raw,delta,morph}=level,N=this.N;
   const a=pgClamp(x/step-ix,0,N-.00001),b=pgClamp(y/step-iy,0,N-.00001);
   const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j;
   const k=i+j*(N+1),high=u+v>1;
   const A=3*(high?k+N+2:k),B=3*(k+1),D=3*(k+N+1);
   const w=high?u+v-1:1-u-v,r=high?1-v:u,t=high?1-u:v;
   for(let c=0;c<3;c++){
     let z=raw[A+c]*w+raw[B+c]*r+raw[D+c]*t;
     if(morph<1)z+=(1-morph)*(delta[A+c]*w+delta[B+c]*r+delta[D+c]*t);
     out.setComponent(c,z+origin.getComponent(c));
   }
   return out;
 }
 stitch(i,j,k){
   if((j===0||j===this.N)&&i%2)return k-1;
   if((i===0||i===this.N)&&j%2)return k-this.N-1;
   return k;
 }
 indices(l,child){
   const N=this.N,idx=l.mesh.geometry.index;
   const x=child?child.ix/2-l.ix:N,y=child?child.iy/2-l.iy:N;
   let t=0;
   for(let j=0;j<N;j++)for(let i=0;i<N;i++){
     if(i>=x&&i<x+N/2&&j>=y&&j<y+N/2)continue;
     const k=j*(N+1)+i;
     // Collapse an odd outside vertex onto its even neighbour. The two
     // children now share one entire edge with the parent, no T junction.
     const a=l.depth?this.stitch(i,j,k):k;
     const b=l.depth?this.stitch(i+1,j,k+1):k+1;
     const c=l.depth?this.stitch(i,j+1,k+N+1):k+N+1;
     const d=l.depth?this.stitch(i+1,j+1,k+N+2):k+N+2;
     idx.array[t++]=a;idx.array[t++]=b;idx.array[t++]=c;
     idx.array[t++]=b;idx.array[t++]=d;idx.array[t++]=c;
   }
   idx.needsUpdate=true;l.mesh.geometry.setDrawRange(0,t);
 }
 *build(depth,step,ix,iy){
   const N=this.N,f=this.f,attr=this.detail,dir=this.point,tmp=this.aux;
   const parent=this.levels[depth-1],prev=this.levels[depth];
   const count=(N+1)**2;
   const {raw,delta,fields,habitat,normals}=this.spare||{
     raw:new Float32Array(3*count),delta:new Float32Array(3*count),
     fields:new Float32Array(4*count),habitat:new Float32Array(2*count),normals:new Float32Array(3*count)
   };
   this.spare=null;
   if(!parent)delta.fill(0);
   const origin=this.chart((ix+N/2)*step,(iy+N/2)*step,V3());
   origin.multiplyScalar(f.R+SurveyField.sample(f,origin));
   for(let j=0;j<=N;j++){
     for(let i=0;i<=N;i++){
       const k=i+j*(N+1),x=(ix+i)*step,y=(iy+j)*step;
       const s=prev?ix+i-prev.ix:-1,t=prev?iy+j-prev.iy:-1;
       // Reuse the interior of a shifted chunk. Resample the old transition strip.
       if(s>=3&&t>=3&&s<=N-3&&t<=N-3){
         const q=s+t*(N+1);
         dir.fromArray(prev.raw,q*3).add(prev.origin).sub(origin);
         for(let m=0;m<4;m++)fields[4*k+m]=prev.fields[4*q+m];
         habitat[2*k]=prev.habitat[2*q];habitat[2*k+1]=prev.habitat[2*q+1];
       }else{
         this.chart(x,y,dir);
         const metres=SurveyField.sample(f,dir,attr);
         // Resolve the last decimetres in geometry. Keep both the shoreline
         // and gameplay height field independent of the detail preset.
         const rock=sstep(.04,1.5,attr.dry)*(1-sstep(.17,1.2,step));
         const clast=rock?pgNoise(dir.x*f.R*2.7+f.sd,dir.y*f.R*2.7,dir.z*f.R*2.7,2):0;
         dir.multiplyScalar(f.R+metres+rock*.13*(clast*clast-.29)).sub(origin);
         fields[4*k]=attr.dry;fields[4*k+1]=attr.tint;
         habitat[2*k]=attr.moist;habitat[2*k+1]=attr.zone.woods;
         fields[4*k+2]=attr.upland;fields[4*k+3]=attr.edit;
       }
       if(parent){
         this.read(parent,x,y,tmp).sub(origin);
         // Boundary vertices, including odd T junctions, lie on parent edges.
         const edge=1-sstep(0,3,Math.min(i,j,N-i,N-j));
         dir.lerp(tmp,edge);
         if(edge){
           const u=x/parent.step-parent.ix,v=y/parent.step-parent.iy;
           const left=Math.floor(u),bot=Math.floor(v),dx=u-left,dy=v-bot;
           const h=4*(bot*(N+1)+left),pf=parent.fields,w=4*(N+1);
           for(let c=0;c<2;c++){
             const t=h/2+c,r=parent.habitat;
             habitat[2*k+c]+=edge*(r[t]*(1-dx-dy)+dx*r[t+2]+dy*r[t+w/2]-habitat[2*k+c]);
           }
           for(let c=0;c<4;c++){
             const value=pf[h+c]*(1-dx-dy)+dx*pf[h+4+c]+dy*pf[h+w+c];
             fields[k*4+c]+=(value-fields[k*4+c])*edge;
           }
         }
         tmp.sub(dir).toArray(delta,3*k);
       }
       dir.toArray(raw,3*k);
     }
     if(j%3===2)yield;
   }
   // Finish on private arrays. A yield here must leave the live mesh,
   // parent hole and collision surface in the previous generation.
   const stage=this.staging;
   stage.setAttribute('position',new T.BufferAttribute(raw,3));
   stage.setAttribute('normal',new T.BufferAttribute(normals,3));
   this.indices({mesh:{geometry:stage},depth,ix,iy},null);
   yield;
   stage.computeVertexNormals();
   yield;
   stage.computeBoundingSphere();
   if(parent){
     const n=stage.attributes.normal,pn=parent.mesh.geometry.attributes.normal;
     for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
       const edge=1-sstep(0,3,Math.min(i,j,N-i,N-j));
       if(!edge)continue;
       const a=Math.round((ix+i)*.5)-parent.ix,b=Math.round((iy+j)*.5)-parent.iy;
       const k=i+j*(N+1);
       tmp.fromBufferAttribute(pn,a+b*(N+1));
       dir.fromBufferAttribute(n,k).lerp(tmp,edge).normalize();
       n.setXYZ(k,dir.x,dir.y,dir.z);
     }
   }
   yield;
   const geo=prev?prev.mesh.geometry:new T.BufferGeometry();
   const mesh=prev?prev.mesh:new T.Mesh(geo,this.material);
   if(!prev){
     geo.setIndex(new T.BufferAttribute(new Uint16Array(N*N*6),1));
     for(const [name,size,data] of [['position',3,raw],['normal',3,normals],['biome',4,fields],['habitat',2,habitat],['parentDelta',3,delta]])
       geo.setAttribute(name,new T.BufferAttribute(data,size).setUsage(T.DynamicDrawUsage));
     this.root.add(mesh);mesh.scale.setScalar(1/f.R);
     mesh.onBeforeRender=()=>{
       const l=mesh.userData.chunk;
       this.u.offsetM.value.copy(l.tex);this.u.offsetKM.value.copy(l.macro);
       this.u.refine.value=l.morph;
       this.material.uniformsNeedUpdate=true;
     };
   }else{
     for(const [name,data] of [['position',raw],['normal',normals],['biome',fields],['habitat',habitat],['parentDelta',delta]]){
       const v=geo.attributes[name];v.array=data;v.needsUpdate=true;
     }
   }
   mesh.position.copy(origin).multiplyScalar(1/f.R);
   const tex=V3(origin.x%128,origin.y%128,origin.z%128);
   const macro=V3(origin.x%262144,origin.y%262144,origin.z%262144);
   const l={origin,tex,macro,raw,delta,fields,habitat,normals,mesh,depth,step,ix,iy,morph:prev?prev.morph:depth?0:1};
   mesh.userData.chunk=l;this.levels[depth]=l;
   (geo.boundingSphere??=new T.Sphere()).copy(stage.boundingSphere);
   this.indices(l,this.levels[depth+1]);
   if(parent)this.indices(parent,l);
   if(prev)this.spare={raw:prev.raw,delta:prev.delta,fields:prev.fields,habitat:prev.habitat,normals:prev.normals};
 }
 pop(){
   const l=this.levels.pop();
   this.root.remove(l.mesh);l.mesh.geometry.dispose();
   if(this.levels.length)this.indices(this.last,null);
 }
 get last(){return this.levels[this.levels.length-1]}
 project(dir){
   const k=this.f.R/Math.max(.05,dir.dot(this.up));
   this.x=k*dir.dot(this.east);this.y=k*dir.dot(this.north);
 }
 surface(dir){
   this.project(dir);
   for(let i=this.levels.length-1;i>=0;i--){
     const l=this.levels[i];
     if(Math.abs(this.x/l.step-l.ix-this.N/2)<this.N/2-1&&
        Math.abs(this.y/l.step-l.iy-this.N/2)<this.N/2-1)
       return this.read(l,this.x,this.y,this.eye).dot(dir)-this.f.R;
   }
   return SurveyField.sample(this.f,dir);
 }
 stream(dir,agl,dt,budget){
   this.project(dir);
   const f=this.f,N=this.N,first=f.R*1.65/N;
   const target=Math.max(this.spacing,agl*.049);
   const deep=Math.max(0,Math.ceil(Math.log2(first/target)));
   const start=performance.now();
   this.elapsed+=dt;
   for(const l of this.levels)l.morph=Math.min(1,l.morph+dt*6.5);
   if(this.last&&this.last.depth>deep+1&&!this.work){
     this.last.morph=Math.max(0,this.last.morph-dt*14);
     if(!this.last.morph)this.pop();
   }
   // Only one pending allocation. Publish a level and its parent's new
   // index buffer together after all rows are complete.
   if(!this.work){
     for(let i=0;i<=deep;i++){
       const step=first/2**i,old=this.levels[i];
       const snap=v=>4*Math.round(v/(step*4))-N/2;
       const ix=i?snap(this.x):-N/2,iy=i?snap(this.y):-N/2;
       if(old&&old.ix===ix&&old.iy===iy)continue;
       if(i&&this.levels[i-1].morph<1)break;
       // Never move the hole away from a child while catching up to warp.
       const child=this.levels[i+1];
       if(child&&(Math.abs(child.ix/2-ix-N/4)>N/4-1||Math.abs(child.iy/2-iy-N/4)>N/4-1)){
         while(this.last.depth>i)this.pop();
       }
       this.work=this.build(i,step,ix,iy);break;
     }
   }
   while(this.work&&performance.now()-start<budget){
     if(this.work.next().done)this.work=null;
   }
 }
 prepare(dir,dist,agl,dt,quality){
   const {u,f}=this,b=f.b;
   GroundMaterials.update();
   const cut=agl<.254*f.R?.105:0;
   b.u.capBlend.value=sstep(.254,.108,agl/f.R)*sstep(.04,.34,this.elapsed);
   b.u.surveyCut.value.set(dir.x,dir.y,dir.z,this.levels.length?cut:0);
   this.root.visible=b.u.surveyCut.value.w>0&&b.u.capBlend.value>0;
   // At orbital distance composite the new opaque terrain ahead of cloud
   // shells. Once resolved, only the cutout and regular depth test remain.
   this.material.transparent=b.u.capBlend.value<1;
   this.material.depthTest=!this.material.transparent;
   this.material.depthWrite=!this.material.transparent;
   u.invDist.value=1/dist;u.upDir.value.copy(dir);
   u.veil.value=Math.max(0,dist-f.R)/Math.max(1,b.air.H);
   u.distScale.value=quality;
   u.worldToBody.value.setFromMatrix4(this.inverse.makeRotationFromQuaternion(bq(b).invert()));
   u.sunDir.value.copy(b.u.uL.value).applyMatrix3(u.worldToBody.value).normalize();
   if(u.diskWeight.value>0)for(let i=0;i<8;i++)
     u.localDisk.value[i].copy(u.diskLight.value[i]).applyMatrix3(u.worldToBody.value);
   const star=mainStar();u.solar.value=star?visibleStar(star,C.position,b):.12;
   u.shadeSize.value=0;
   if(!+$('field-density').value||SurveyField.cloudDeck(b)){
     this.scatter?.dispose();this.scatter=null;return;
   }
   if(agl<1850&&this.last?.step<128){
     // Re-evaluate the habitat after a temperature or inventory edit.
     const s=this.scatter;
     const changed=s&&!f.gas&&s.life!==!!b.u.chartEco.value.x&&s.life!==FieldModels.viable(SurveyField.profile(b));
     if(!s||changed||s.pack.id!==FieldModels.type(b)||s.density!==+$('field-density').value||
        s.speculative!==$('field-hypotheses').checked){
       this.scatter?.dispose();
       this.scatter=new SurveyScatter(this,SurveyField.profile(b));
     }
     this.scatter.update(dir,dist,agl,dt);
   }else if(this.scatter)this.scatter.group.visible=false;
 }
 dispose(){
   this.f.b.u.surveyCut.value.w=0;
   this.scatter?.dispose();this.work=this.spare=null;this.staging.dispose();
   this.f.b.mesh.remove(this.root);
   while(this.levels.length)this.pop();
   this.material.dispose();
 }
}
