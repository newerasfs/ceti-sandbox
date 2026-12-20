// Six seconds at the initial rate. No frame counter, presentation clock,
// or delayed callback owns an effect. All phase boundaries are absolute.
const NOVA={year:7/(3*365.25),collapse:1.6,remnant:3.3,settled:7.5,end:18};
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
uniform float age,fade;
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
 const int taps=${MOB?16:26};
 float ds=(hi-lo)/float(taps);
 float cooling=smoothstep(.0,7.8,age);
 for(int j=0;j<taps;j++){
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
 float shock=abs(impact-1.04-.077*(noise-.5));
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

function novaVolume(n){
 const u={age:{value:0},fade:{value:1},sd:{value:hs(n.s.name)%197},field:{value:fieldTex},
   col:{value:new T.Color(n.o==='bh'?0xa594ff:n.o==='ns'?0x74cfff:0xff9871)}};
 const volume=new T.Mesh(new T.PlaneGeometry(2,2),spaceMaterial({
   uniforms:u,vertexShader:ejectaVS,fragmentShader:preciseDepth?spaceDepthGL+ejectaFS:ejectaFS,
   transparent:true,blending:T.AdditiveBlending,depthWrite:false
 }));
 volume.frustumCulled=false;volume.renderOrder=5;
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
 streaks.frustumCulled=false;streaks.renderOrder=6;volume.add(streaks);
 n.sh=volume;S.add(volume);
}
function startNova(s){
 if(!s?.star||!B.includes(s))return say('Выберите звезду');
 if(s.dk||s.spin)return say('Компактный остаток уже не взорвётся');
 if(NV)return say('Сверхновая уже идёт');
 const o=starType(s.star)===5||s.m<8?'neb':s.m>=25?'bh':'ns';
 // Fix the phase duration at launch. Later time-rate edits scale the
 // whole event uniformly. Dense systems can accept much shorter steps.
 const year=Math.min(NOVA.year,speed*.033/3,pgxFrameLimit()*12);
 const framing=fol===s&&sel===s&&vm!=='surf'&&!flight&&!ringFocus?{target:cam.dg}:null;
 NV={s,o,framing,year,t:0,x:false,b:false,hit:new Set(),initial:s.mesh.material.uniforms.col.value.clone(),L:s.L};
 say('Коллапс ядра…');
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
 const range=n.r*(2.5+1.05*sstep(0,6,n.t-NOVA.collapse))/Math.min(1,C.aspect);
 if(range>cam.dg)f.target=cam.dg=cam.d=clampCameraDistance(range);
}
function endNova(){
 const n=NV;if(!n)return;
 NV=null;
 if(n.sh){
   S.remove(n.sh);
   n.sh.traverse(m=>{m.geometry.dispose();m.material.dispose()});
 }
 if(n.nb)n.nb.rk=1;
 if(B.includes(n.s)){
   n.s.mesh.visible=true;n.s.mesh.scale.setScalar(n.s.vr);
   n.s.mesh.material.uniforms.col.value.copy(n.initial);n.s.L=n.L;
 }
}
function novaStep(years){
 const n=NV;
 if(!n||!(years>0)||!Number.isFinite(years))return;
 const s=n.s;
 if((!n.b&&!B.includes(s))||(n.nb&&!B.includes(n.nb)))return endNova();
 n.t=Math.min(NOVA.end,n.t+years/n.year);
 if(NOVA.end-n.t<1e-10)n.t=NOVA.end;
 if(n.t<NOVA.collapse){
   const f=sstep(0,NOVA.collapse,n.t);
   s.mesh.scale.setScalar(s.vr*(1-.82*f));
   s.mesh.material.uniforms.col.value.copy(n.initial).lerp(new T.Color(1,.91,.84),f);
   return;
 }
 if(!n.x){
   n.x=true;n.origin=s.pos.clone();n.velocity=s.vel.clone();
   s.mesh.visible=false;s.L=0;
   novaVolume(n);say('Ударная волна');
 }
 const age=n.t-NOVA.collapse;
 // Decelerating expansion from the photosphere to 50 AU.
 n.r=s.vr+50*AU_SCENE*sstep(0,1.4,age)*Math.log1p(.23*age)/Math.log1p(.23*(NOVA.end-NOVA.collapse));
 const center=n.sh.position.copy(n.origin).addScaledVector(n.velocity,age*n.year);
 n.sh.scale.setScalar(n.r);
 const u=n.sh.material.uniforms;
 u.age.value=age;u.fade.value=1-sstep(NOVA.settled,NOVA.end,n.t);
 n.sh.children[0].material.opacity=u.fade.value*(.86-.65*sstep(.2,8,age));
 n.sh.children[0].scale.setScalar(.68+.39*sstep(0,4,age));
 for(const b of [...B]){
   if(b.star||n.hit.has(b))continue;
   const d=b.pos.clone().sub(center),r=d.length();
   if(!(r<=n.r))continue;
   n.hit.add(b);
   if(r<1.2*AU_SCENE){shatter(b,b.pos,b.vel,2);continue}
   if(b.pg)pgGlobal(b,4000*AU_SCENE/r);else b.T=Math.min(TMAX,b.T+4000*AU_SCENE/r);
   b.atm*=.35;b.water*=.6;b.vel.addScaledVector(d,1.2*(AU_SCENE/r)**2);
 }
 if(!n.b&&n.t>=NOVA.remnant){
   n.b=true;
   if(n.o==='neb'){
     rm(s);say('Осталась туманность');
   }else{
     const spec=n.o==='bh'?compactPreset(false,Math.max(3.2,s.m*.3)):{name:'Пульсар',star:ST[6]};
     n.nb=replaceBody(s,{...spec,rk:0,fromNova:true},true);
     say(n.o==='bh'?'Образовалась чёрная дыра':'Образовался пульсар');
   }
 }
 if(n.nb)n.nb.rk=sstep(NOVA.remnant,NOVA.settled,n.t);
 if(n.t>=NOVA.end)endNova();
}
