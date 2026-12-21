const VSP=`
${atlasCoords}
${faultGL}
uniform vec4 dent;
uniform float ridge;
float moonRadius(vec3 n){
 float belt=exp(-abs(n.y)*(ridge>1.5?11.:15.));
 vec3 axes=ridge>1.5?vec3(1.12, .65, .99):vec3(1.09, .75, .99);
 float scar=length(n-vec3(.8,.36,.48));
 float grooves=.002*sin(43.*n.y+3.*sin(n.x*8.))*cos(17.*n.z);
 return 1./length(n/axes)+belt*(ridge>1.5?.24:.19)+grooves
   -.032*exp(-95.*scar*scar)+.012*exp(-900.*(scar-.15)*(scar-.15));
}
uniform vec3 uL;
varying vec3 vO,vN,vW,vC,vSun;
#ifdef PG
attribute float cellId,edgeDist;
attribute vec2 pgPair;
varying vec3 pgCell;
varying vec4 pgWeather,pgMatter,pgPaint;
uniform vec2 pgSize;
#ifdef PG_VTF
uniform sampler2D pgA,pgB;
vec2 pgCoord(float i){return (vec2(mod(i,pgSize.x),floor(i/pgSize.x))+.5)/pgSize;}
void sampleCell(float id,inout float radius){
 vec2 uv=pgCoord(id);
 vec4 a=texture2D(pgA,uv),b=texture2D(pgB,uv);
 float flags=floor(a.a*255.+.5),state=mod(floor(flags*.25),8.);
 float ink=floor(b.a*255.+.5),tag=floor(ink/16.);
 radius+=(a.g-.5)*(.11/3.);
 pgWeather+=vec4(exp2(a.r*14.),a.b,b.r,b.g)/3.;
 pgMatter+=vec4(b.b,mod(ink,16.)/15.,floor(flags/32.)/7.,
    state==5.?-.46:state==1.?-.2:state==4.?.18:0.)/3.;
 pgPaint+=vec4(.5+.36*cos(vec3(0.,2.,4.)+tag*1.7),1.)*(step(.5,tag)/3.);
}
#else
attribute vec4 weather,matter,paint;
#endif
#endif
void main(){
 vec3 pos=position;
 #ifdef PG
 pgCell=vec3((vec2(mod(cellId,pgSize.x),floor(cellId/pgSize.x))+.5)/pgSize,edgeDist);
 #ifdef PG_VTF
 float r=1.;
 pgWeather=vec4(0.);pgMatter=vec4(0.);pgPaint=vec4(0.);
 sampleCell(cellId,r);sampleCell(pgPair.x,r);sampleCell(pgPair.y,r);
 pos*=r;
 #else
 pgWeather=weather;pgMatter=matter;pgPaint=paint;
 #endif
 #endif
 #ifdef CARTOGRAPHY
 if(chartInfo.x>0.){
   float edit=0.;
   #ifdef PG
   edit=pgWeather.y-.5;
   #ifdef PG_BYTE
   edit-=.5/255.;
   #endif
   #endif
   float h=atlasBed(normalize(pos),edit);
   pos=normalize(pos)*(1.+max(h,chartInfo.z>.0?0.:-chartInfo.y*.05)/chartInfo.y);
 }
 #endif
 if(faults>0.){
   ${R.capabilities.maxVertexTextures>0?
   'float offset=(texture2D(faultMap,faultUV(pos)).r*255.-128.)/245.;':
   'float offset=dent.w*smoothstep(.72,1.,dot(normalize(pos),dent.xyz));'}
   pos*=1.+faults*offset;
 }
 vec3 surfaceNormal=normal;
 if(ridge>.5){
   vec3 dir=normalize(pos);
   vec3 a=normalize(cross(dir,abs(dir.y)<.98?vec3(0.,1.,0.):vec3(1.,0.,0.))),b=cross(dir,a);
   vec3 x=normalize(dir+.003*a),y=normalize(dir+.003*b);
   vec3 o=dir*moonRadius(dir);
   surfaceNormal=normalize(cross(x*moonRadius(x)-o,y*moonRadius(y)-o));
   pos*=moonRadius(dir);
 }
 mat3 m=mat3(modelMatrix);
 vec3 a=cross(m[1],m[2]),b=cross(m[2],m[0]),c=cross(m[0],m[1]);
 mat3 cof=mat3(a,b,c);
 vC=((cameraPosition-modelMatrix[3].xyz)*cof)/dot(a,m[0]);
 vSun=normalize(uL*cof);
 vO=pos;vN=normalize(cof*surfaceNormal);
 vec4 world=modelMatrix*vec4(pos,1.);
 vW=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;
}`;
const NZ=`
uniform sampler2D field;
uniform float sd;
vec2 noisePair(vec3 q){
 vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 vec4 v=texture2D(field,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.);
 return mix(v.rb,v.ga,f.z);
}
float n(vec3 p){return noisePair(p).x;}
vec3 octave(vec3 p){
 return vec3(1.62*p.y+1.215*p.z,-1.62*p.x+.729*p.y-.972*p.z,
             -1.215*p.x-.972*p.y+1.296*p.z);
}
float fb(vec3 p){
 float s=0.,a=${MOB?'.5714':'.51'};
 for(int i=0;i<${MOB?3:5};i++){s+=a*n(p);p=octave(p);a*=.5;}
 return s;
}
float dither(){
 return (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
}
`;
// Co-rotating 3D wind field, shared with the surface shadow pass.
const weatherGL=`
uniform vec4 climate; // horizontal scale, vertical stretch, shear, vortex strength
uniform vec3 weatherState; // phase, coverage threshold offset, high cloud fraction
vec3 weatherSpace(vec3 p){
 vec3 original=p;
 float t=weatherState.x;
 vec3 drift=vec3(cos(t),sin(t),sin(2.*t))*.39;
 vec2 warp=noisePair(p*3.1+sd*1.09+drift)-.5;
 float lat=p.y+.075*warp.x;
 float shear=sin(10.*lat+warp.y*1.45+t);
 float polar=smoothstep(.73,.99,abs(p.y));
 float turn=.65*polar*sin(t*.4+6.*p.y)+.088*sin(4.*lat+t*.5)+climate.z*(.054*shear+.081*warp.y+.016*sin(22.*lat-t));
 p.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p.xz;
 p.y=lat;
 if(climate.w>.01){
   for(int i=0;i<4;i++){
     float fi=float(i),a=sd*2.7+fi*2.1,sgn=mod(fi,2.)<.5?-1.:1.;
     if(fi>floor(3.99*fract(sd*7.13)))break;
     vec3 axis=normalize(vec3(cos(a),sgn*(.17+.59*fract(sd*2.1+fi*.387)),sin(a)));
     float v=dot(p,axis);
     float span=.022+.026*fract(sd+fi*.73);
     float spin=sgn*min(1.,climate.w)*(1.37+.24*sin(t+fi))*smoothstep(1.-span,1.,v);
     p=mix(p,axis*v,1.-cos(spin))+cross(axis,p)*sin(spin);
   }
 }
 vec2 eddies=noisePair(original*16.+.6*drift+sd)-.5;
 return p*vec3(climate.x,climate.y,climate.x)+sd*2.7+.26*drift+eddies.xyx*(.11+.19*climate.w);
}
float deck(vec3 q){
 float s=.45*n(q);q=octave(q);
 s+=.255*n(q);q=octave(q);
 s+=.16*n(q);q=octave(q);
 return s+.09*n(q)+.045*n(octave(q));
}
`;
const opticsGL=`
uniform vec3 ac;
uniform float at;
// Soft direct light and a wider, dim skylight band. The unlit side
// remains dark, while lava and artificial lights can emit independently.
float daylight(float sun){
 float w=.095+.185*clamp(at,0.,1.);
 return smoothstep(-.78*w,1.28*w,sun);
}
float solarRoot(float sun){
 return sqrt(.5*(sun+sqrt(sun*sun+.004)));
}
float lightLevel(float sun){
 return .22*smoothstep(-.33,.16,sun)+.78*smoothstep(-.19,.46,sun);
}
vec3 scatterHue(float sun){
 float dusk=1.-smoothstep(.0,.30,abs(sun+.055));
 vec3 blue=mix(ac*ac,ac,.39);
 return mix(blue,vec3(.98,.57,.34),.41*dusk);
}
vec3 horizonHue(float sun){
 return mix(scatterHue(sun),vec3(.99,.994,1.),.71*smoothstep(-.19,.33,sun));
}
vec3 surfaceLight(float sun){
 float diffuse=daylight(sun)*(.21+.90*solarRoot(sun))+.043*at*lightLevel(sun);
 float twilight=1.-smoothstep(.0,.23,abs(sun));
 return diffuse*mix(vec3(1.),vec3(1.25,.68,.44),twilight*at*.62);
}
`;
// The same wrapped field is used for view extinction, shadows and sampling.
const ringOptics={tauMax:4.8,warpRange:.00024,width:Math.min(R.capabilities.maxTextureSize,MOB?4096:8192)};
const ringFieldGL=`
#define WIDTH_R ${ringOptics.width.toFixed(1)}
#define RING_TAU ${ringOptics.tauMax.toFixed(3)}
#define RING_WARP ${ringOptics.warpRange.toFixed(7)}
uniform vec4 pgxBounds; // inner, inverse width, optical scale, arc phase + 1
uniform sampler2D pgxLanes;
uniform vec4 pgxMotion,pgxFlow,pgxPrevious;
uniform vec4 pgxDrivers[6];
uniform vec2 pgxFormation;
uniform sampler2D pgxBreach;
float ringPattern(float x,float t){
 return .55*sin(4.*x+t*7.)+.27*cos(11.*x-t*14.)+.18*sin(21.*x+t*27.);
}
float motionScale(vec2 p,float a,float u,float width){
 float phi=atan(p.y,p.x+1.e-10);
 float c=pgxMotion.w,loss=1.-pgxFlow.y;
 float scale=1.-smoothstep(pgxFlow.y-.026,pgxFlow.y+.018,u)*smoothstep(0.,.035,loss);
 // The measured field already contains the physical wakes and gaps.
 if(pgxFlow.x<0.)return scale*smoothstep(0.,1.,pgxFormation.x);
 // Inner lanes become visible slightly before the outer edge.
 float start=.31*clamp(u,0.,1.);
 scale*=smoothstep(start,start+.69,pgxFormation.x);
 if(pgxFormation.y>.5){
   float gap=texture2D(pgxBreach,vec2(phi*.159154943+.5,(a-1.)*.5)).r;
   float rim=4.*gap*(1.-gap);
   scale*=(1.-smoothstep(.0,.91,gap))*(1.+rim*(.23+.18*sin(39.*phi+87.*a-pgxMotion.x)));
 }
 if(pgxFlow.x==6.&&u>.92){
   float turn=fract((phi-pgxFlow.z)*.159154943+.5)-.5;
   float arc=1.-smoothstep(.007,.028,abs(turn));
   arc+=1.-smoothstep(.003,.011,abs(turn-.046));
   arc+=1.-smoothstep(.005,.015,abs(turn+.062));
   scale*=mix(.258,.085+2.6*arc,c);
 }
 if(pgxFlow.x==8.){
   float turn=fract((phi-pgxFlow.z)*.159154943+.5)-.5;
   scale*=mix(.30,1.-smoothstep(.07,.20,abs(turn)),c);
 }
 float om=inversesqrt(max(1.,a*a*a));
 float x=phi+pgxFlow.w-pgxMotion.x*om,y=phi+pgxFlow.w-pgxMotion.y*om;
 float wake=mix(ringPattern(y,u),ringPattern(x,u),pgxMotion.z);
 scale*=1.+c*wake*(pgxFlow.x==11.?.66:pgxFlow.x==8.?.35:.115);
 for(int j=0;j<6;j++){
   vec4 g=pgxDrivers[j];
   float offset=a-g.x;
   float radius=abs(g.y);
   if(g.w<.001||abs(offset)>radius*6.+width)continue;
   float phase=phi-g.z,bend=.19*c*sin(13.*phase+offset*55.);
   float q=abs(offset/radius-bend),aa=max(.14,.55*width/radius);
   if(g.y<0.)g.w*=c*smoothstep(.97,.999,cos(phase));
   scale*=1.-g.w*min(1.,1./aa)*(1.-smoothstep(.94-aa,.94+aa,q));
   scale*=1.+.22*g.w*c*exp(-.59*q)*sin(7.*phase+q*q)*(1.-smoothstep(.24,1.,aa));
 }
 return scale;
}

float ringA(vec2 p,vec2 eccentric){
  return (length(p)+dot(p,eccentric))/(1.-dot(eccentric,eccentric));
}
vec4 sampleRing(sampler2D field,vec2 p,vec2 eccentric){
  return texture2D(field,vec2((ringA(p,eccentric)-1.)*.2,atan(p.y,p.x+1.e-10)*.159154943+.5));
}
float ringZ(vec4 f){return (255.*f.b-128.)*(RING_WARP/127.);}
vec4 laneRow(float u,float level){
  float n=WIDTH_R*exp2(-level);
  return texture2D(pgxLanes,vec2(clamp(u*n,.5,n-.5)/WIDTH_R,(level+.5)/16.));
}
vec4 radial(vec2 p,float a,float width,vec4 f){
  float u=(a-pgxBounds.x)*pgxBounds.y;
  float level=clamp(log2(max(1.,width*pgxBounds.y*WIDTH_R*.97)),0.,log2(WIDTH_R)-.001);
  float row=floor(level);
  vec4 l=mix(laneRow(u,row),laneRow(u,row+1.),fract(level));
  if(pgxPrevious.z>0.){
    float oldU=(a-pgxPrevious.x)*pgxPrevious.y;
    vec4 old=mix(laneRow(oldU,row),laneRow(oldU,row+1.),fract(level));
    old*=step(0.,oldU)*step(oldU,1.);
    l=mix(l,old,pgxPrevious.z);
  }
  l.rgb/=max(.0001,l.a);
  l.a*=step(0.,u)*step(u,1.);
  l.r*=RING_TAU*pgxBounds.z*f.r*(255./128.);
  l.g*=1.6;
  l.r*=motionScale(p,a,u,width);
  l.r=min(RING_TAU,l.r);return l;
}
`;
// Compute intersections in units of the receiver's radius, with the
// photosphere radius used by the renderer. The same geometry drives the
// surface, the atmosphere, the rings and the view from the observer.
const shadowSlots=Math.max(2,Math.min(MOB?12:24,Math.floor((R.capabilities.maxFragmentUniforms-74)/3)));
function eclipseUniforms(){
 const vectors=()=>Array.from({length:shadowSlots},()=>new T.Vector4(0,0,0,0));
 return {shadowCount:{value:0},shadowSun:{value:vectors()},shadowBody:{value:vectors()},
   shadowShare:{value:new Float32Array(shadowSlots)}};
}
const eclipseGL=`
#define MAX_CASTERS ${shadowSlots}
uniform int shadowCount;
uniform vec4 shadowSun[MAX_CASTERS],shadowBody[MAX_CASTERS];
uniform float shadowShare[MAX_CASTERS];
// Area of the intersection of two apparent discs, normalized to the Sun.
// Explicit containment handles totality, annular transits and tiny moons.
float hiddenDisc(float d,float r){
 if(d>=1.+r)return 0.;
 if(d<=abs(1.-r))return min(1.,r*r);
 float x=(1.+(d-r)*(d+r))/(2.*d);
 float y=sqrt(max(0.,1.-x*x));
 if(r>32.)return clamp((acos(clamp(x,-1.,1.))-x*y)*.318309886,0.,1.);
 float a=acos(clamp(x,-1.,1.));
 float b=acos(clamp((d-x)/r,-1.,1.));
 return clamp((a+r*r*b-d*y)*.318309886,0.,1.);
}
float uncovered(vec3 point){
 float loss=0.,openDisc=1.;
 for(int i=0;i<MAX_CASTERS;i++){
   if(i>=shadowCount)break;
   vec3 l=shadowSun[i].xyz-point,m=shadowBody[i].xyz-point;
   float dl=length(l),dm=length(m);
   if(dm>1.e-10&&dm<dl&&dot(m,l)>0.){
     l/=max(1.e-10,dl);m/=max(1.e-10,dm);
     float sunR=shadowSun[i].w/dl,bodyR=shadowBody[i].w/dm;
     // Cross products retain precision at sub-pixel angular separations.
     float sep=length(cross(l,m));
     if(sep<sunR+bodyR){
       float scale=1./max(1.e-9,asin(min(1.,sunR)));
       openDisc*=1.-hiddenDisc(asin(min(1.,sep))*scale,asin(min(1.,bodyR))*scale);
     }
   }
   if(shadowShare[i]>0.){
     loss+=shadowShare[i]*(1.-openDisc);openDisc=1.;
   }
 }
 return clamp(1.-loss,0.,1.);
}
`;
const sunRay=V3(),shadowRay=V3(),candidatePool=[];
function buildShadows(b){
 const u=b.u,inv=1/b.vr,reach=b.vr*Math.max(1.6,b.tk||1,b.pgxRing?b.pgxRing.outer*(1+b.pgxRing.e):0);
 let count=0,total=0;
 for(const star of SR){
   if(!(star.L>0))continue;
   const l=sunRay.subVectors(star.pos,b.pos),distance=l.length();
   if(distance<=star.vr)continue;
   const flux=stellarFlux(star,distance*distance);
   total+=flux;l.multiplyScalar(1/distance);
   for(const body of B){
     if(body===b||body===star||!(body.vr>0))continue;
     const v=shadowRay.subVectors(body.pos,b.pos),along=v.dot(l);
     if(along+reach<=0||along>=distance+reach)continue;
     const beam=star.vr*(along+reach)/Math.max(star.vr,distance-reach);
     const miss=v.addScaledVector(l,-along).length();
     if(miss>reach+body.vr+beam)continue;
     const c=candidatePool[count]||(candidatePool[count]={});
     c.body=body;c.star=star;c.flux=flux;
     c.priority=flux*Math.min(1,body.vr/Math.max(1.e-20,beam))/(1+miss/Math.max(b.vr,body.vr));
     count++;
   }
 }
 u.shadowCount.value=Math.min(count,shadowSlots);
 if(!count)return;
 // Keep the most significant projections if many bodies align at once.
 const list=count>shadowSlots?candidatePool.slice(0,count):candidatePool;
 if(count>shadowSlots){list.sort((a,b)=>b.priority-a.priority);list.length=shadowSlots}
 let slot=0;
 for(const star of SR){
   let last=-1,weight=0;
   for(let j=0;j<u.shadowCount.value;j++){
     const c=list[j];if(c.star!==star)continue;
     const a=star.pos,m=c.body.pos,o=b.pos;
     u.shadowSun.value[slot].set((a.x-o.x)*inv,(a.y-o.y)*inv,(a.z-o.z)*inv,star.vr*inv);
     u.shadowBody.value[slot].set((m.x-o.x)*inv,(m.y-o.y)*inv,(m.z-o.z)*inv,c.body.vr*inv);
     u.shadowShare.value[slot]=0;last=slot++;
     weight=c.flux/total;
   }
   // Only the last member of a group carries the star's flux weight.
   if(last>=0)u.shadowShare.value[last]=weight;
 }
}
function coveredFraction(d,r){
 if(d>=1+r)return 0;
 if(d<=Math.abs(1-r))return Math.min(1,r*r);
 const x=pgClamp((1+(d-r)*(d+r))/(2*d),-1,1);
 return pgClamp((Math.acos(x)+r*r*Math.acos(pgClamp((d-x)/r,-1,1))-d*Math.sqrt(1-x*x))/Math.PI);
}
const observerL=V3(),observerM=V3(),observerCross=V3();
function visibleStar(star,point,skip=null){
 const l=observerL.subVectors(star.pos,point),distance=l.length();
 if(distance<=star.vr)return 1;
 l.divideScalar(distance);
 const radius=Math.atan(star.vr/distance);
 let visible=1;
 for(const m of B){
   if(m===star||m===skip)continue;
   const v=observerM.subVectors(m.pos,point),dot=v.dot(l);
   if(dot<=0||dot>=distance)continue;
   const dist=v.length();
   if(dist>=distance||dist<=m.vr)continue;
   const sine=observerCross.crossVectors(v,l).length()/dist,ratio=m.vr/dist;
   if(sine>=radius+ratio)continue;
   visible*=1-coveredFraction(Math.asin(Math.min(1,sine))/radius,Math.asin(ratio)/radius);
   if(visible<=0)return 0;
 }
 return visible;
}
// Evaluate after the final camera pose, including orbital flights and zoom.
// Astra 6.3. Widths are fractions of viewport height. Ghost entries are
// [distance along the centre axis, radius, brightness, ring fraction].
const GLARE={
 intensity:1.04,width:.41,dispersion:.018,rotation:.018,shimmer:.13,
 exposureSpeed:2.6,fadeSpeed:17,flash:.63,cloudOpacity:.94,sunset:.76,
 core:4.8,bloom:1.04,veil:.185,halo:.022,ringGain:1,coronaGain:2.5,
 giantWidth:1.34,dwarfWidth:.76,streak:.37,spikePower:.17,
 economy:{spikes:24,ghosts:1},balanced:{spikes:50,ghosts:4},high:{spikes:86,ghosts:7},
 artifacts:[[.74,.048,.054,.42],[1.6,.128,.038,.72],
   [1.08,.019,.052,.23],[2.12,.068,.04,.68],[.91,.013,.043,.15],
   [1.35,.032,.029,.22],[1.84,.022,.03,.45]]
};
// Pulsar optics use CSS pixels and peak RGB channel values before tone mapping.
const PULSAR={
 color:0x305fff, centerColor:0x98ceff, coreMin:.78, coreMax:1.65, limb:.8,
 // Minimum angular scale for the visible plasma, capped in AU beyond the system.
 jetScale:.00105, jetLengthAU:.0004*AU_SCENE, jetMaxAU:.0032*AU_SCENE, jetBrightness:1.32, opticalGain:5,

 pointRadiusPx:5.5, pointMinScale:.64, quietTint:.54, surfaceMinPx:.3,
 pulsePeriod:2*Math.PI/13.2, pulsePower:2, jetPulseBoost:.85, pulseSync:.64,
 threshold:.58, fullSignal:2.1, maxIntensity:.37, maxRadiusPx:58,
 bloomRadiusPx:21, spikeCount:6, spikeLengthPx:36, spikeWidthPx:.9, spikeGain:.5,
 ringStrength:0, dispersion:0, ringRadiusPx:17, ringWidthPx:.8,
 jetAttenuation:.94, jetHalfWidth:.32
};
// Cloud transmission is common to both optical paths.
const flareCloudGL=`
 ${NZ.slice(0,NZ.indexOf('float dither'))}
 ${weatherGL}
 uniform vec3 cloudPoint;
 uniform float cloud;
 float cloudTransmission(){
   if(cloud<=.001)return 1.;
   float d=deck(weatherSpace(cloudPoint))-weatherState.y;
   return 1.-cloud*smoothstep(.48-.08*cloud,.68,d);
 }
`;
function glareMesh(col){
 const g=new T.BufferGeometry(),pts=[],lens=[],idx=[];
 [[0,1,1,0],...GLARE.artifacts].forEach((a,i)=>{
   const j=i*4;
   pts.push(-1,-1,0,1,-1,0,1,1,0,-1,1,0);
   for(let k=0;k<4;k++)lens.push(...a);
   idx.push(j,j+1,j+2,j,j+2,j+3);
 });
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 g.setAttribute('lens',new T.Float32BufferAttribute(lens,4));g.setIndex(idx);
 const uniforms={field:{value:fieldTex},t:stellarTime,col:{value:col},sd:{value:0},
   climate:{value:new T.Vector4()},weatherState:{value:V3()},cloudPoint:{value:V3()},
   source:{value:new T.Vector2()},pointMix:{value:0},frontOffset:{value:0}};
 for(const k of ['aspect','gain','width','spikes','mist','sunset','sharp','cloud'])uniforms[k]={value:0};
 const mesh=new T.Mesh(g,spaceMaterial({uniforms,transparent:true,depthTest:true,
   depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`
   ${flareCloudGL}
   uniform vec2 source;
   uniform float aspect,width,gain,frontOffset,pointMix;
   attribute vec4 lens;
   varying vec2 p;
   varying vec3 optics;
   void main(){
     float tr=cloudTransmission();
     p=position.xy;
     float size=lens.w==0.?width:lens.y*min(1.,sqrt(aspect));
     optics=vec3(gain*tr*lens.z*(lens.w==0.?1.:1.-pointMix),lens.w,lens.x);
     // Preserve the emitter depth even for the displaced ghost images.
     vec4 emitter=modelViewMatrix[3];
     emitter.z+=frontOffset;
     gl_Position=projectionMatrix*emitter;
     gl_Position.xy=(source*(1.-lens.x)+p*size*2./vec2(aspect,1.))*gl_Position.w;
   }`,
   fragmentShader:`
   varying vec2 p;
   varying vec3 optics;
   uniform vec3 col;
   uniform float t,spikes,sunset,sharp,mist,pointMix;
   float hash(float x){return fract(sin(x*13.97)*4163.17);}
   float rays(float a,float count,float scale){
     float f=a*count,r=floor(f),seed=hash(r);
     float x=abs(fract(f)-.5-.54*(seed-.5));
     float pulse=1.+${GLARE.shimmer.toFixed(6)}*sin(1.7*t+31.*seed);
     return pulse*(.07+seed*seed)/(1.+x*x*scale);
   }
   void main(){
     float r=length(p);
     if(r>=1.)discard;
     vec3 glass=mix(col,vec3(.82,.91,1.),.86*smoothstep(.57,.81,col.b));
     vec3 tint=mix(glass,vec3(1.,.32,.08),sunset);
     vec3 rgb;
     if(optics.y>0.){
       vec3 edge=vec3(r-.81)+vec3(-1.,0.,1.)*${GLARE.dispersion.toFixed(6)};
       vec3 rim=1./(1.+edge*edge*(optics.z<0.?26000.:520.));
       float iris=(1.-smoothstep(.45,.84,r))*.29;
       vec3 dye=mix(vec3(.32,.87,1.),vec3(.94,.74,.34),fract(optics.z*4.7));
       rgb=${GLARE.ringGain.toFixed(6)}*mix(vec3(iris),rim,optics.y)*dye*mix(tint,vec3(1.),.6);
     }else{
       float x=r*sharp;
       float core=${GLARE.core.toFixed(6)}/pow(1.+x*21.,3.2);
       float bloom=${GLARE.bloom.toFixed(6)}/pow(1.+x*8.,2.55)+${GLARE.veil.toFixed(6)}/pow(1.+x*3.,2.1);
       float angle=fract(atan(p.y,p.x)/6.2831853+.5+t*${GLARE.rotation.toFixed(6)}*.15915);
       float fan=rays(angle,spikes,114.);
       if(spikes>30.)fan+=.44*rays(fract(angle+.37),spikes*2.,166.);
       if(spikes>70.)fan+=.21*rays(fract(angle+.73),spikes*3.,193.);
       float burst=fan*${GLARE.spikePower.toFixed(6)}*sharp/(1.+r*r*22.)*smoothstep(.055,.22,r);
       float line=abs(p.y+.029*p.x);
       vec3 y=vec3(line)+vec3(-1.,0.,1.)*p.x*${GLARE.dispersion.toFixed(6)}*.27;
       vec3 streak=${GLARE.streak.toFixed(6)}/(1.+y*y*14500.)/(1.+p.x*p.x*5.);
       vec3 fringe=vec3(r-.76)+vec3(-1.,0.,1.)*${GLARE.dispersion.toFixed(6)}*3.;
       vec3 halo=${GLARE.halo.toFixed(6)}/(1.+fringe*fringe*215.);
       vec3 lens=mix(tint,vec3(1.),.43)*core+tint*(bloom*(1.+mist)+burst+streak+halo);
       vec3 psf=3.1*exp(-r*r*455.)+.69*exp(-r*7.9)+.14*streak+.18*burst;
       rgb=mix(lens,col*psf,pointMix);
     }
     gl_FragColor=vec4(rgb*optics.x*(1.-smoothstep(.73,1.,r)),1.);
   }`}));
 mesh.frustumCulled=false;mesh.renderOrder=10000;
 return mesh;
}
const flareDirection=V3(),flareCamera=V3(),flareRotation=new T.Quaternion(),flarePoint=V3();
function pulsarOptics(b,u,px,signal,input,dist){
 const p=PULSAR;
 // Suppress pulses during the flash and bring the full beat back gradually.
 const emerge=b.rk??1;
 const phase=pulsarTime.value*2*Math.PI/p.pulsePeriod;
 const pulse=emerge*Math.pow(.5+.5*Math.cos(phase),p.pulsePower);
 b.jetMesh.material.uniforms.emerge.value=emerge;
 // Scale only the emitting ribbons. Keep the physical radius, spin and irradiation intact.
 const angular=dist*p.jetScale;
 const scaleAU=angular*(1+p.jetLengthAU/(p.jetLengthAU+angular));
 b.jetMesh.scale.setScalar(Math.max(1,Math.min(p.jetMaxAU,scaleAU)/Math.max(1.e-12,b.mesh.scale.x)));
 signal=Math.min(p.fullSignal,signal*p.opticalGain);
 u.pulse.value=pulse;
 u.core.value=emerge*(p.coreMin+(p.coreMax-p.coreMin)*pulse);
 b.mesh.material.visible=px>p.surfaceMinPx;
 // Depth testing replaces the point with the surface as the disc resolves.
 u.point.value=px<p.pointRadiusPx?input*Math.min(1,signal):0;
 const strength=sstep(p.threshold,p.fullSignal,signal*input);
 u.gain.value=emerge*p.maxIntensity*strength*(1-p.pulseSync*(1-pulse));
 u.extent.value=u.gain.value>0?p.maxRadiusPx:p.pointRadiusPx;
 b.fl.visible=u.point.value>0||(u.gain.value>0&&px<p.maxRadiusPx);
}
// Vertical gas and aerosol columns above the camera in visual scale heights.
function observerDepth(){
 if(vm!=='surf'||!sel?.am)return 0;
 const u=sel.u,h=ringSurfaceAltitude/(sel.rE*PGSC.earthKm*u.viewAir.value.x);
 return u.airR.value.y*Math.exp(-h)+u.airOpt.value.x*Math.exp(-h/u.airGeo.value.y);
}
function observerAir(){return 1-Math.exp(-27*observerDepth())}
// The analytic planet silhouette misses nearby mountains and valleys.
// Trace the source direction through the same height levels as the camera.
function terrainBlocksSource(direction){
 const {map,agl}=SurveyFlight.state;
 if(!map?.last||agl>.04*map.f.R)return false;
 const up=C.up.dot(direction);
 const {R:radius,unit}=map.f;
 const q=bq(sel).clone().invert();
 const start=C.position.clone().sub(sel.pos).divideScalar(unit).applyQuaternion(q);
 const slope=direction.clone().applyQuaternion(q);
 const dip=Math.sqrt(Math.max(0,1-(radius/start.length())**2));
 if(up< -dip-.18)return true;
 if(up>.88)return false;
 const sample=V3(),x=map.x,y=map.y;
 try{
   for(let path=Math.max(1,agl*.35);path<radius*.42;path*=1.24){
     sample.copy(start).addScaledVector(slope,path);
     const altitude=sample.length()-radius;
     if(altitude>.06*radius&&sample.dot(slope)>0)break;
     if(altitude<map.surface(sample.normalize())-.05)return true;
   }
   return false;
 }finally{map.x=x;map.y=y}
}
function starOptics(b,light,dt){
 const dir=flareDirection.subVectors(b.pos,C.position),dist=Math.max(1.e-12,dir.length());
 dir.divideScalar(dist);
 const vfov=2*Math.tan(C.fov*Math.PI/360)/C.zoom;
 const theta=2*Math.atan(b.vr/dist),px=b.px=Math.tan(theta*.5)*innerHeight/vfov;
 const u=b.fl.material.uniforms;
 const surface=vm==='surf'&&sel?.cm,up=surface?C.up.dot(dir):1;
 const depth=observerDepth(),air=1-Math.exp(-27*depth);
 const haze=air*(1-sstep(-.04,.32,up));
 u.cloud.value=0;
 if(surface&&sel.u.cloudAmount.value>.001){
   const radius=sel.vr*sel.cm.scale.x,v=flarePoint.subVectors(C.position,sel.pos);
   const dot=v.dot(dir),delta=radius*radius-v.lengthSq();
   if(delta>0){
     u.cloudPoint.value.copy(v).addScaledVector(dir,Math.sqrt(dot*dot+delta)-dot)
       .normalize().applyQuaternion(sel.cm.getWorldQuaternion(flareRotation).invert());
     u.cloud.value=GLARE.cloudOpacity*pgClamp(sel.u.cloudAmount.value*2.08);
     for(const key of ['climate','weatherState','sd'])u[key].value=sel.u[key].value;
   }
 }
 const clip=flarePoint.copy(b.pos).project(C);
 if(!Number.isFinite(clip.x+clip.y+clip.z)){
   b.fl.visible=false;return;
 }
 const edge=Math.max(Math.abs(clip.x),Math.abs(clip.y));
 const frame=C.getWorldDirection(flareCamera).dot(dir)>0?1-sstep(.96,1.21,edge):0;
 const flux=stellarFlux(b,dist*dist),signal=Math.min(2.4,Math.pow(flux,.26));
 const clearPath=frame>0&&light>0&&(!surface||!terrainBlocksSource(dir));
 const input=clearPath?frame*light*(1-.59*haze):0;
 if(isPulsar(b.star))return pulsarOptics(b,u,px,signal,input,dist);
 const q=renderTier===renderTiers.economy?GLARE.economy:renderTier.level>=2?GLARE.high:GLARE.balanced;
 // Occlusion must take effect in this frame, including paused camera motion.
 const previous=b.transmission??input;
 b.transmission=dt>0?Math.min(input,previous+(input-previous)*(1-Math.exp(-dt*GLARE.fadeSpeed))):input;
 const meter=input*Math.min(1,signal)*(1-.32*pgClamp(edge));
 b.eye=(b.eye??meter)+(meter-(b.eye??meter))*(1-Math.exp(-dt*GLARE.exposureSpeed));
 const compact=b.star[3]<.05,giant=evolved(b);
 // Apparent radius in CSS pixels, zoom included. Share one visibility
 // weight between the resolved photosphere and the unresolved PSF.
 const disc=b.dk?1:sstep(2.5,10,px);
 u.source.value.set(clip.x,clip.y);u.aspect.value=C.aspect;
 u.gain.value=GLARE.intensity*signal*b.transmission*(1+GLARE.flash*(meter-b.eye))*(1-sstep(45,235,px));
 u.width.value=GLARE.width*Math.min(1,Math.sqrt(C.aspect))*(giant?GLARE.giantWidth:compact?GLARE.dwarfWidth:1)*(.51+.49*Math.min(signal,1.35));
 u.sharp.value=compact?1.31:giant?.84:1;
 // Attenuate lens artifacts above the cloud deck as well as below it.
 u.gain.value*=(1-.86*air)*Math.exp(-depth/Math.max(.18,up));
 u.width.value*=1-.42*air;
 u.mist.value=air*.07+haze;u.sunset.value=haze*GLARE.sunset;u.spikes.value=q.spikes;
 if(!b.dk){
   const point=1-disc;
   u.pointMix.value=point;
   // Put the unresolved source just in front of its own photosphere,
   // keeping nearer occulting bodies in the depth buffer.
   u.frontOffset.value=b.vr*1.03*(1-sstep(9,24,px));
   const width=(19+17*Math.min(1.5,signal))*(giant?1.24:compact?.78:1)/innerHeight;
   u.width.value+=(width-u.width.value)*point;
   u.gain.value*=1+point*1.45;
   u.sharp.value+=point*(.82-u.sharp.value);
 }
 b.fl.geometry.setDrawRange(0,6*(1+Math.min(GLARE.artifacts.length,q.ghosts)));
 b.fl.visible=frame>0&&u.gain.value>.001;
 if(b.dk){
   // Never draw an additive point across a resolved shadow.
   // Keep the glare tied to the same eclipse, fog and off-screen gates.
   const unresolved=(1-sstep(.7,1.1,px))*(b.rk??1);
   u.gain.value*=unresolved*1.35;
   u.width.value*=1.26;
   b.fl.visible=frame>0&&light>0&&u.gain.value>.001;
   return;
 }
 b.mesh.material.visible=disc>0;b.mesh.material.uniforms.k.value=disc;
 // A horizon crossing or cloud deck is not an eclipse.
 const blocked=surface?(light<1&&up>0?1-visibleStar(b,C.position,sel):0):1-light;
 const corona=sstep(.015,.94,blocked)*disc;
 b.crn.visible=clearPath&&corona>.001;b.crn.material.uniforms.k.value=corona*GLARE.coronaGain;
}
function observerLight(dt){
 C.updateMatrixWorld();
 let illumination=0,total=0;
 for(const star of SR){
   if(!(star.L>0))continue;
   let light=visibleStar(star,C.position);
   if(vm==='surf'&&sel&&!sel.star){
     // A terrain valley may put the camera inside the nominal sphere.
     // Use the local tangent and altitude for the horizon in that case.
     const v=flarePoint.subVectors(star.pos,C.position),d=v.length();
     if(d>0&&C.position.distanceTo(sel.pos)<=sel.vr){
       const h=Math.asin(pgClamp(C.up.dot(v)/d,-1,1));
       const x=pgClamp(h/Math.atan(star.vr/d),-1,1);
       light*=.5+(Math.asin(x)+x*Math.sqrt(1-x*x))/Math.PI;
     }
   }
   const flux=stellarFlux(star,C.position.distanceToSquared(star.pos));
   illumination+=light*flux;total+=flux;
   if(star.fl)starOptics(star,light,dt);
   if(exposureMode.value&&star.fl?.material.uniforms.gain){
     const primary=star===mainStar();
     const response=primary?pgClamp(2**(.12*photoEV.value),.85,1.8):
       pgClamp(flux*2**photoEV.value*12);
     star.fl.material.uniforms.gain.value*=Photo.flare*response;
     if(!primary&&star.crn)star.mesh.material.uniforms.k.value*=response;
   }
 }
 return total>0?illumination/total:0;
}

const ringShadowGL=`
${eclipseGL}
uniform vec4 pgxRing,ringOrigin,pgxRingGeom;
uniform vec3 ringCenter;
uniform sampler2D pgxDensity;
${ringFieldGL}
vec3 pgxShade(vec3 n){
 float light=uncovered(n);
 if(pgxRing.w<.5)return vec3(light);
 vec3 origin=ringOrigin.xyz+n*ringOrigin.w;
 vec3 ref=abs(pgxRing.x)<.8?vec3(1.,0.,0.):vec3(0.,1.,0.);
 vec3 ex=normalize(cross(ref,pgxRing.xyz)),ey=cross(pgxRing.xyz,ex);
 vec3 o=vec3(dot(origin,ex),dot(origin,ey),dot(origin,pgxRing.xyz));
 vec3 sun=vec3(dot(uL,ex),dot(uL,ey),dot(uL,pgxRing.xyz));
 float den=(sun.z<0.?-1.:1.)*max(.0001,abs(sun.z));
 float t=-o.z/den;
 vec2 p=o.xy+t*sun.xy;
 t+=(ringZ(sampleRing(pgxDensity,p,pgxRingGeom.xy)))/den;
 p=o.xy+t*sun.xy;
 float a=ringA(p,pgxRingGeom.xy);
 float pen=abs(t)*pgxRingGeom.w/abs(den),pixel=fwidth(a),vertical=fwidth(o.z);
 if(t<=0.||a<pgxBounds.x-pen||a>pgxBounds.x+1./pgxBounds.y+pen)return vec3(light);
 vec3 trans=vec3(0.);
 // Quadrature across the projected stellar disc, with prefiltered sub-rays.
 const int N=${MOB?3:5};
 for(int j=0;j<N;j++){
   float offset=(float(j)+.5)/float(N)*2.-1.;
   vec2 q=p+normalize(p+vec2(.0001))*offset*pen;
   vec4 f=sampleRing(pgxDensity,q,pgxRingGeom.xy);
   vec4 lane=radial(q,ringA(q,pgxRingGeom.xy),max(pixel,2.*pen/float(N)),f);
   float path=lane.r/max(.048,abs(den));
   trans+=mix(vec3(1.),exp(-vec3(.91,1.,1.16)*path),lane.a);
 }
 // Near equinox the radial shadow can be narrower than one ground pixel.
 float support=abs(den)/pgxBounds.y;
 float footprint=max(1.e-6,vertical+abs(t)*pgxRingGeom.w);
 float coverage=smoothstep(.0004,.022,abs(sun.z))*min(1.,support/footprint);
 return light*mix(vec3(1.),.083+.917*trans/float(N),coverage);
}
`;
// Molar masses (g/mol), molecular Rayleigh cross section relative to dry
// air at 550 nm, effective RGB absorption per Earth molecular column.
// Broad-band approximations. Aerosol depth is an independent climate input.
