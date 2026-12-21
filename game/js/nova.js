// One presentation phase is a fixed interval of accepted simulation time.
// Changing warp never changes the expansion law or the phase boundaries.
const NOVA={year:7/(3*365.25),collapse:1.6,remnant:3.3,settled:7.5,end:18,
  kmSec:365.25*86400*EARTH_SCENE/EARTH_KM,ejecta:10000,light:299792.458};
const nebulae=[];
function novaRadii(n){
 const years=Math.max(0,(n.t-NOVA.collapse)*NOVA.year);
 const travel=years*NOVA.kmSec;
 // Free expansion, then gradual braking by swept-up gas. The derivative
 // is positive and bounded above by v0 even for very large time steps.
 n.r=n.surface+travel*NOVA.ejecta/Math.sqrt(1+years/20);
 n.lightR=n.surface+travel*NOVA.light;
 return years;
}
const stellarTime={value:0},pulsarTime={value:0};

// Reconstruct a world-space view ray and intersect a finite volume in
// shock radii. The camera can pass inside without swapping sphere faces.
const ejectaVS=`
varying vec3 ray,origin;
varying float radius;
void main(){
 vec3 p=vec3((position.xy+vec2(projectionMatrix[2].xy))/
             vec2(projectionMatrix[0].x,projectionMatrix[1].y),-1.);
 ray=p*mat3(viewMatrix);
 radius=max(1.e-10,length(modelViewMatrix[0].xyz));
 origin=(-modelViewMatrix[3].xyz/radius)*mat3(viewMatrix);
 gl_Position=vec4(position.xy,0.,1.);
}`;
const ejectaFS=NZ+`
varying vec3 ray,origin;
varying float radius;
uniform float age,fade,taps;
uniform vec3 col;
void main(){
 vec3 d=normalize(ray);
 float mid=-dot(origin,d);
 vec3 foot=origin+mid*d;
 float r2=dot(foot,foot);
 if(r2>=2.56)discard;
 float chord=sqrt(max(0.,2.56-r2));
 float lo=max(0.,mid-chord),hi=mid+chord;
 if(hi<=lo)discard;
 ${preciseDepth?'gl_FragDepthEXT=spaceDepth(max(1.e-10,(lo>0.?lo:hi)*radius/length(ray)));':''}
 float impact=sqrt(max(0.,r2)),flash=exp(-1.5*age);
 vec3 axis=normalize(vec3(.4,1.,-.24));
 vec3 hot=vec3(1.,.28,.046),ion=vec3(.11,.42,1.);
 vec3 light=vec3(0.);
 // Homologous expansion: the same knots travel outwards as the shell grows.
 // Ridge noise on direction stretches the folds into radial fingers.
 float ds=(hi-lo)/taps;
 float cooling=smoothstep(.0,7.8,age);
 for(int j=0;j<26;j++){
   if(float(j)>=taps)break;
   vec3 p=origin+d*(lo+(float(j)+.5)*ds);
   float r=length(p);
   vec3 dir=p/max(.025,r);
   float pole=abs(dot(dir,axis));
   vec2 warp=noisePair(dir*3.1+sd);
   vec3 cell=dir*6.8+vec3(warp,warp.x-warp.y)*2.8+sd+age*.033;
   vec2 f=noisePair(cell+p*1.6);
   vec2 fine=noisePair(cell*3.3+f.y*2.+r*2.);
   float ridge=abs(f.x-.52+.27*(fine.x-.5)+.095*(n(9.*cell)-.5));
   float vein=exp(-ridge*49.)+.32*exp(-ridge*10.);
   float front=.47+.42*warp.y+.49*pow(pole,8.)+.22*(f.y-.5)+.09*(fine.y-.5);
   float z=(r-front)*5.8;
   float sheet=exp(-z*z)+.27*exp(-abs(z+1.35));
   float fuel=.14+3.1*warp.x*warp.x;
   float lit=sheet*fuel*(.07+vein*(3.6+fine.y*6.));
   vec3 gas=mix(ion,hot,smoothstep(.23,.71,warp.y+.29*z+.28-.47*cooling));
   gas+=vec3(.68,.35,.08)*vein*fuel*.38;
   light+=ds*(lit*gas+.31*col*exp(-3.8*r*r)*(.3+f.y));
 }
 // A rippled forward shock and a slower reverse shock.
 vec3 norm=foot/max(.01,impact);
 float noise=fb(norm*4.+sd+age*.04);
 float shock=abs(impact-1.-.048*(noise-.5));
 float reverseWave=abs(impact-.84-.24*(noise-.5));
 float frontView=smoothstep(0.,.26,mid);
 vec3 rim=(mix(col,vec3(.63,.86,1.),.65)*(1.8*exp(-shock*310.)+.38*exp(-shock*40.))+
   hot*.8*exp(-reverseWave*85.))*noise*frontView;
 // Closest approach to both polar outflows. Narrow spine, knots and cocoon.
 float ad=dot(d,axis),h=dot(foot,axis)/max(.001,1.-ad*ad),a=abs(h);
 float off=length(foot+h*(ad*d-axis));
 float jet=off/(.012+.036*a);
 float knots=.36+1.6*n(axis*(h*14.-sign(h)*age*.65)+sd);
 float beam=(1.-smoothstep(.85,1.52,a))*smoothstep(0.,.2,mid+h*ad)*knots;
 light+=beam*(vec3(.56,.85,1.)*3.7*exp(-jet*2.)+ion*.48*exp(-jet*.45));
 // Single breakout pulse, fading diffraction streak and radial streamers.
 vec2 film=(mat3(viewMatrix)*foot).xy;
 float spokes=pow(max(0.,n(norm*47.+sd)),6.);
 float core=exp(-impact*10.)*9.+exp(-impact*3.6)*1.8;
 float streak=exp(-abs(film.y)*155.-impact*2.7);
 vec3 spark=mix(vec3(1.,.53,.2),vec3(.69,.86,1.),flash);
 float flare=frontView*(core+6.*streak+spokes*4.*exp(-impact*3.))*(2.5*flash+.52*exp(-age*.31));
 vec3 rgb=(light+rim)*(1.13-.56*cooling)+spark*flare;
 gl_FragColor=vec4((1.-smoothstep(1.48,1.6,impact))*fade*rgb/(1.+.11*rgb),1.);
}`;

// Analytic, separate wavefront. It has no mass, never triggers impacts
// and is not included in the radius used to frame the ejecta.
const lightFrontFS=`
varying vec3 ray,origin;
varying float radius;
uniform float gain;
void main(){
 vec3 d=normalize(ray);
 float mid=-dot(origin,d);
 float r=length(origin+mid*d);
 if(r>=1.)discard;
 float chord=sqrt(max(0.,1.-r*r));
 if(mid+chord<=0.)discard;
 float hit=mid>chord?mid-chord:mid+chord;
 ${preciseDepth?'gl_FragDepthEXT=spaceDepth(max(1.e-10,hit*radius/length(ray)));':''}
 float rim=exp(-92.*(1.-r));
 gl_FragColor=vec4(vec3(.74,.87,1.)*gain*(.07+rim*2.),1.);
}`;
function lightFront(n){
 const flash=new T.Mesh(new T.PlaneGeometry(2,2),spaceMaterial({
   uniforms:{gain:{value:0}},vertexShader:ejectaVS,
   fragmentShader:preciseDepth?spaceDepthGL+lightFrontFS:lightFrontFS,
   transparent:true,blending:T.AdditiveBlending,depthWrite:false
 }));
 flash.geometry.boundingSphere=new T.Sphere(V3(),1);
 flash.renderOrder=7;S.add(flash);n.flash=flash;
}
function novaVolume(n){
 const u={age:{value:0},fade:{value:1},taps:{value:12},sd:{value:n.seed},field:{value:fieldTex},
   col:{value:new T.Color(n.o==='bh'?0xa594ff:n.o==='ns'?0x74cfff:0xff9871)}};
 const volume=new T.Mesh(new T.PlaneGeometry(2,2),spaceMaterial({
   uniforms:u,vertexShader:ejectaVS,fragmentShader:preciseDepth?spaceDepthGL+ejectaFS:ejectaFS,
   transparent:true,blending:T.AdditiveBlending,depthWrite:false
 }));
 // The plane draws a ray per pixel, but the emitting gas is bounded.
 volume.geometry.boundingSphere=new T.Sphere(V3(),1.6);
 volume.renderOrder=5;
 // Deterministic ballistic tracers share the expanding local space.
 const axis=V3(.4,1,-.24).normalize();
 const vertices=[],colors=[],random=SurveyField.random(2751+u.sd.value);
 for(let i=0;i<(MOB?680:1560);i++){
   const h=2*random()-1,a=random()*2*Math.PI,l=Math.sqrt(1-h*h);
   const v=V3(l*Math.cos(a),h,l*Math.sin(a)),r=.4+.75*random()+.21*Math.pow(Math.abs(v.dot(axis)),6);
   const c=new T.Color().copy(u.col.value).lerp(new T.Color(1,.41,.13),random());
   vertices.push(...v.clone().multiplyScalar(r-.012-.16*random()**3).toArray(),...v.multiplyScalar(r).toArray());
   c.multiplyScalar(.45+2.7*random()**3);
   colors.push(0,0,0,c.r,c.g,c.b);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const streaks=new T.LineSegments(geometry,new T.LineBasicMaterial({
   vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false
 }));
 streaks.renderOrder=6;volume.add(streaks);
 n.sh=volume;S.add(volume);
}
function startNova(s){
 if(!s?.star||!B.includes(s))return say('Выберите звезду');
 if(s.dk||s.spin)return say('Компактный остаток уже не взорвётся');
 if(NV)return say('Сверхновая уже идёт');
 const o=starType(s.star)===5?'Ia':s.m<8?'neb':s.m>=25?'bh':'ns';
 const year=NOVA.year;
 const framing=fol===s&&sel===s&&vm!=='surf'&&!flight&&!ringFocus?{target:cam.dg}:null;
 NV={s,o,framing,year,seed:hs(s.name)%197,surface:s.vr,t:0,x:false,b:false,hit:new Set(),initial:s.mesh.material.uniforms.col.value.clone(),L:s.L};
 say(o==='Ia'?'Термоядерная сверхновая Ia':'Коллапс ядра…');
}
// Follow only an already selected source. Zoom or change target to disengage.
function frameNova(){
 const n=NV,f=n?.framing;
 if(!f)return;
 const target=n.b?n.nb||null:n.s;
 if(cam.dg!==f.target||flight||ringFocus||vm==='surf'||sel!==target||fol!==target){
   n.framing=null;return;
 }
 if(!n.sh)return;
 if(!target)cam.t.copy(n.sh.position);
 const range=n.r*(2.5+1.05*sstep(0,6,n.t-NOVA.collapse))/Math.min(1,C.aspect);
 if(range>cam.dg)f.target=cam.dg=cam.d=clampCameraDistance(range);
}
function disposeNovaMesh(mesh){
 if(!mesh)return;
 S.remove(mesh);
 mesh.traverse(m=>{m.geometry.dispose();m.material.dispose()});
}
function endNova(keep=false){
 const n=NV;if(!n)return;
 NV=null;
 disposeNovaMesh(n.flash);
 if(n.sh&&keep){
   nebulae.push({t:n.t,seed:n.seed,o:n.o,surface:n.surface,velocity:n.velocity,origin:n.origin,
     sh:n.sh,r:n.r,nb:n.nb});
   saveNebulae();
 }else disposeNovaMesh(n.sh);
 if(n.nb)n.nb.rk=1;
 if(B.includes(n.s)){
   n.s.mesh.visible=true;n.s.mesh.scale.setScalar(n.s.vr);
   n.s.mesh.material.uniforms.col.value.copy(n.initial);n.s.L=n.L;
 }
}
function updateNebula(n){
 const years=novaRadii(n),age=n.t-NOVA.collapse;
 n.sh.position.copy(n.origin).addScaledVector(n.velocity,years);
 n.sh.scale.setScalar(n.r);
 const u=n.sh.material.uniforms;
 u.taps.value=[9,13,18,26][renderTier.level];
 // Slow the evolution of fine structure without resetting the random field.
 u.age.value=age<6?age:6+Math.log1p(age-6);
 u.fade.value=(.94-.49*sstep(NOVA.settled,NOVA.end,n.t))/(1+Math.log1p(years/45));
 n.sh.children[0].material.opacity=u.fade.value*(.86-.65*sstep(.2,8,age));
 if(n.flash){
   n.flash.position.copy(n.sh.position);
   n.flash.scale.setScalar(n.lightR);
   n.flash.material.uniforms.gain.value=2.8*Math.exp(-age*3.1);
   n.flash.visible=age<2.8;
 }
}
function advanceNebulae(years){
 if(!(years>0))return;
 for(const n of nebulae){
   n.t+=years/NOVA.year;updateNebula(n);
 }
}
function clearNebulae(){
 if(nebulae.length||NV?.b)saveNebulae();
 for(const n of nebulae)disposeNovaMesh(n.sh);
 nebulae.length=0;
}
function novaStep(years){
 const n=NV;
 if(!n||!(years>0)||!Number.isFinite(years))return;
 const s=n.s;
 if(!n.b&&!B.includes(s))return endNova();
 if(n.nb&&!B.includes(n.nb))n.nb=null;
 n.t+=years/n.year;

 if(n.t<NOVA.collapse){
   const f=sstep(0,NOVA.collapse,n.t);
   s.mesh.scale.setScalar(s.vr*(1-.82*f));
   s.mesh.material.uniforms.col.value.copy(n.initial).lerp(new T.Color(1,.91,.84),f);
   return;
 }
 if(!n.x){
   n.x=true;n.velocity=s.vel.clone();
   n.origin=s.pos.clone().addScaledVector(n.velocity,-(n.t-NOVA.collapse)*n.year);
   s.mesh.visible=false;s.L=0;
   novaVolume(n);lightFront(n);say('Световая вспышка');
 }
 const age=n.t-NOVA.collapse;
 updateNebula(n);
 if(!n.shock&&age>=.32){n.shock=true;say('Ударная волна')}
 const center=n.sh.position;
 for(const b of [...B]){
   if(b.star||n.hit.has(b))continue;
   const d=b.pos.clone().sub(center),r=d.length();
   if(!(r<=n.r)||r>50*AU_SCENE+n.surface)continue;
   n.hit.add(b);
   if(r<1.2*AU_SCENE){shatter(b,b.pos,b.vel,2);continue}
   if(b.pg)pgGlobal(b,4000*AU_SCENE/r);else b.T=Math.min(TMAX,b.T+4000*AU_SCENE/r);
   b.atm*=.35;b.water*=.6;b.vel.addScaledVector(d,1.2*(AU_SCENE/r)**2);
 }
 if(!n.b&&n.t>=NOVA.remnant){
   n.b=true;
   if(n.o==='neb'||n.o==='Ia'){
     rm(s);say(n.o==='Ia'?'Сверхновая Ia · осталась туманность':'Осталась туманность');
   }else{
     const spec=n.o==='bh'?compactPreset(false,Math.max(3.2,s.m*.3)):{name:'Пульсар',star:ST[6]};
     n.nb=replaceBody(s,{...spec,rk:0,fromNova:true},true);
     say(n.o==='bh'?'Образовалась чёрная дыра':'Образовался пульсар');
   }
   saveNebulae();
 }
 if(n.nb)n.nb.rk=sstep(NOVA.remnant,NOVA.settled,n.t);
 if(n.t>=NOVA.end)endNova(true);
}

// v1 has no general scene serializer. Save a separate remnant scene. Never
// repopulate the Solar System or a new random system with a previous shock.
const nebulaKey='ceti.remnants.v1';
function saveNebulae(){
 const list=NV?.b?[...nebulae,NV]:nebulae;
 if(!list.length)return;
 const records=list.map(n=>{
   const b=n.nb;
   const core=b&&B.includes(b)&&(b.dk||b.spin)?
     {mass:b.m,tilt:b.tilt,pos:b.pos.toArray(),vel:b.vel.toArray()}:null;
   return {type:n.o,age:n.t,seed:n.seed,surface:n.surface,
      origin:n.origin.toArray(),velocity:n.velocity.toArray(),core};
 });
 try{
   localStorage.setItem(nebulaKey,JSON.stringify({version:1,records}));
   $('remnant-scene').hidden=false;
 }catch(e){console.warn('Не удалось записать остатки сверхновых',e)}
}
function readNebulae(){
 const vector=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<1e16);
 try{
   const data=JSON.parse(localStorage.getItem(nebulaKey));
   if(data?.version!==1||!Array.isArray(data.records))return [];
   return data.records.filter(r=>r&&['bh','ns','neb','Ia'].includes(r.type)&&
     Number.isFinite(r.age)&&r.age>=NOVA.remnant&&r.age<1e16&&Number.isFinite(r.seed)&&
     Number.isFinite(r.surface)&&r.surface>0&&r.surface<1e9&&vector(r.origin)&&vector(r.velocity)&&
     (!r.core||(['bh','ns'].includes(r.type)&&vector(r.core.pos)&&vector(r.core.vel)&&
     Number.isFinite(r.core.mass)&&r.core.mass>0&&r.core.mass<1e9&&Number.isFinite(r.core.tilt))));
 }catch{return []}
}
function restoreNebulae(){
 if(nebulae.length||NV?.b)saveNebulae();
 const records=readNebulae();
 if(!records.length)return say('Нет сохранённых туманностей');
 if(vm==='surf')exitSurf();
 clear();select(null);
 for(const r of records){
   const n={o:r.type,t:r.age,seed:r.seed,surface:r.surface,
     origin:V3().fromArray(r.origin),velocity:V3().fromArray(r.velocity)};
   if(r.core){
     const spec=n.o==='bh'?compactPreset(false,r.core.mass):{name:'Пульсар',star:ST[6]};
     n.nb=add(mk({...spec,tilt:r.core.tilt,fromNova:true,rk:1,
       pos:V3().fromArray(r.core.pos),vel:V3().fromArray(r.core.vel)}));
   }
   novaVolume(n);updateNebula(n);nebulae.push(n);
 }
 const n=nebulae[nebulae.length-1];
 view(clampCameraDistance(3.9*n.r/Math.min(1,C.aspect)));
 cam.t.copy(n.sh.position);cam.f=null;setCam();
}
$('remnant-scene').hidden=!readNebulae().length;
addEventListener('pagehide',saveNebulae);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveNebulae()});
