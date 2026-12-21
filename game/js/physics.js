/* js/physics.js - N-body integrator, debris coalescence, thermodynamics, orbit helpers
 * Defines: step, coal, thRelax, thX, thState, thVis, thermo, orb, elems, belt, zeroP
 * Needs:   bodies.js, debris.js, collisions.js (call time)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
// Distances in km from Saturn's centre, normalized by its equatorial radius.
// Mean circular elements intentionally isolate the shepherds from the coarse
// global kick/drift and softened point mass force at extreme time scales.
const SAT_EQ=60268, SAT_J2=.01629;
const shepherdTable=[
 ['Пан',133584,14.1,4.95e15,.72],
 ['Дафнис',136505,3.8,7.7e13,2.4],
 ['Атлас',137670,15.1,6.6e15,4.1],
 ['Прометей',139380,43.1,1.595e17,1.5],
 ['Пандора',141720,40.7,1.371e17,5.7],
 ['Янус',151460,89.5,1.897e18,0,1],
 ['Эпиметей',151460,58.1,5.266e17,0,-1]
];
const wrapOrbit=x=>x-pgTau*Math.floor(x/pgTau);
function railStep(m,h){
 const j=m.rail,b=j.host;
 if(!b||m.par!==b||!(b.m>0)){m.rail=null;return}
 if(j.days){
   if(b.m!==j.mass||b.vr!==j.radius||m.pgxAim||m.pgxBreak){m.rail=null;return}
   j.lon=wrapOrbit(j.lon+j.n*h);
   const e=j.ecc,a=j.a*b.vr;
   let E=j.lon;
   for(let k=0;k<3;k++)E-=(E-e*Math.sin(E)-j.lon)/(1-e*Math.cos(E));
   const c=Math.cos(E),s=Math.sin(E),w=Math.sqrt(1-e*e),v=a*j.n/(1-e*c);
   m.pos.set(a*(c-e),0,-a*w*s).applyAxisAngle(pgxZ,b.tilt).add(b.pos);
   m.vel.set(-v*s,0,-v*w*c).applyAxisAngle(pgxZ,b.tilt).add(b.vel);
   return;
 }
 const a=j.km/SAT_EQ,mu=G*b.m;
 const freq=Math.sqrt(mu/(a*b.vr)**3)*(1+.75*SAT_J2/(a*a));
 j.lon=wrapOrbit(j.lon+freq*h);
 let phase=j.lon,Rp=a;
 if(j.pair){
   // A bounded libration approximates the horseshoe exchange. The two
   // longitudes turn around at a finite separation, never at conjunction.
   j.swap=wrapOrbit(j.swap+h*pgTau/8);
   phase+=j.pair*(Math.PI*.5+1.43*Math.sin(j.swap));
   Rp-=j.pair*25*Math.cos(j.swap)/SAT_EQ;
 }
 j.a=Rp;j.phi=wrapOrbit(phase);
 const c=Math.cos(phase),s=Math.sin(phase),radius=Rp*b.vr;
 const vx=Math.cos(b.tilt),vy=Math.sin(b.tilt);
 m.pos.set(s*vx,s*vy,c).multiplyScalar(radius).add(b.pos);
 m.vel.set(c*vx,c*vy,-s).multiplyScalar(freq*radius).add(b.vel);
}
function addShepherds(b){
 for(const [name,km,rad,kg,lon,pair] of shepherdTable){
   const m=mk({name,kind:'airless',rE:rad/6371,mE:kg/5.9722e24,water:.7,atm:0,fx:1,tilt:b.tilt});
   m.tl=true;m.tls=false;m.rail={host:b,km,lon,pair,swap:0};m.par=b;railStep(m,0);add(m);m.par=b;
 }
}
function alignShepherds(b){
 for(let j=0;j<B.length;j++)if(B[j].rail?.host===b)railStep(B[j],0);
}
function embeddedMoon(m,b){
 if(!b.pgxRing||m.par!==b||m.pgxWeak>.3||m.pgxBreak||m.vr>.018*b.vr)return false;
 return m.pos.distanceToSquared(b.pos)<(b.vr*2.7)**2;
}
function coal(){return pgxGather()}
/*P:1D*/ function thRelax(b,dt,rd){const tg=tgt(b);if(!isFinite(tg))return;if(!isFinite(b.Ti))b.Ti=tg;if(!isFinite(b.T))b.T=tg;if(!(dt>0))return;if(!(rd>0))rd=.016;
b.Ti+=(tg-b.Ti)*(1-Math.exp(-dt/Math.min(TSC.crust*Math.pow(2000/Math.max(b.Ti,1),3),TSC.interior)));// interior: relaxes to equilibrium, hot core cools fast (T^-3)
/*P:5D*/if(b.pg)return;const sv=b.sv,w=b.water>0?b.water:0,liq=w*sstep(225,272,b.T)*(1-sstep(330,650,b.T)),mg=sv&&sv.mg!=null?sv.mg:sstep(1050,1800,b.T);// mg from sv (1E); liquid still derived from T
const tau=(mg>.5||b.T>1500)?TSC.melt:TSC.surf*(1+TSC.oceanHeat*liq),m=900*rd;// surface: thT target = tg+LEAK*(Ti-tg)
let d=(tg+LEAK*(b.Ti-tg)-b.T)*(1-Math.exp(-dt/tau));d=d>m?m:d<-m?-m:d;if(d===d)b.T+=d}
// Thermal state feeds both the cell simulation and the interpolated optical properties.
function thX(sv,k,tg,rng,dt,tau,rd){let x=sv[k];if(!(x===x))x=tg;let d=(tg-x)*(1-Math.exp(-dt/Math.max(tau,1e-9)));const m=.35*rng*rd;d=d>m?m:d<-m?-m:d;if(d===d)x+=d;sv[k]=x;return x}
function thState(b,dt,rd){const sv=b.sv||(b.sv={}),T=b.T,atm=b.atm>0?b.atm:0,wF=sstep(0,.05,b.water>0?b.water:0);if(!(T===T))return;
const ev=sstep(330,650,T),wi=(1-sstep(225,272,T))*wF,gh=(b.hydrogen?greenhouse(b):33*Math.min(atm,3)+310*sstep(8,30,atm))+420*sstep(300,440,T)*wF,mg=sstep(1050,1800,T),cq=1-sstep(1500,2300,T),mh=sstep(700,2600,T);
if(sv.gh==null){if(!b.pg){sv.ev=ev;sv.wi=wi;sv.mg=mg}sv.gh=gh;sv.cq=cq;sv.mh=mh;sv.atv=atm;return}// new body: start in equilibrium
if(!(dt>0))return;if(!(rd>0))rd=.016;
if(!b.pg){thX(sv,'ev',ev,1,dt,TSC.evap,rd);thX(sv,'wi',wi,1,dt,TSC.ice,rd)}thX(sv,'gh',gh,830,dt,TSC.gh,rd);if(!b.pg)thX(sv,'mg',mg,1,dt,TSC.melt,rd);thX(sv,'cq',cq,1,dt,TSC.melt*3,rd);thX(sv,'mh',mh,1,dt,TSC.pal,rd);thX(sv,'atv',atm,Math.max(1,atm),dt,TSC.gh,rd);
if(b.water>0&&sv.ev>.5){const loss=b.water*(1-Math.exp(-dt*sstep(.5,1,sv.ev)/(TSC.evap*5)));b.water-=b.pg?Math.min(.15*rd,loss):loss;if(b.water<1e-4)b.water=0}}// water escape: slow, only in extreme heat
// Labels have hysteresis. Optical targets use overlapping physical ranges and
// stable, per-world end colours. No threshold in cls() touches a material.
const climateColors=['c1','c2','c3','ac'],climateScalars=['ice','sea','cl','at','lv','cr','nl','st','bd'];
function climateValues(){
  const u={strata:{value:new T.Vector4()}};
  for(const name of climateColors)u[name]={value:new T.Color()};
  for(const name of climateScalars)u[name]={value:0};
  return u;
}
function climateMix(b,c,w){
  if(!(w>0))return;
  const u=b.optical.goal,z=b.optical.tones[c]||(b.optical.tones[c]=climatePalette(b,c));
  for(const k of climateColors)u[k].value.lerp(z[k].value,w);
  for(const k of climateScalars)u[k].value+=(z[k].value-u[k].value)*w;
  u.strata.value.lerp(z.strata.value,w);
}
const sulphurHue=new T.Color(0xffedbf);
function thVis(b,dt,rd){
  if(b.martian)b.u.province.value.w=(1-sstep(298,324,b.T))*(1-sstep(.03,.07,b.water))*(1-sstep(1.5,1.64,b.rE));
  const init=!b.optical,sv=b.sv,u=b.u,v=b.optical||(b.optical={
    goal:climateValues(),tones:{},style:new Float32Array(7),water:b.water,temp:b.T,
    level:0,liquid:0,height:b.ahv??1.05
  }),goal=v.goal;
  // Freeze passive evolution on pause, but keep explicit edits responsive.
  if(!init&&!(dt>0)){
    if(v.lastT!==b.T||v.lastP!==b.atm||v.lastW!==b.water||v.lastMode!==b.cloudPreset||
        v.lastHeight!==b.ahv||v.lastR!==b.rE)v.edit=true;
    if(!v.edit)return;
  }else v.edit=false;
  v.lastT=b.T;v.lastP=b.atm;v.lastW=b.water;v.lastMode=b.cloudPreset;v.lastHeight=b.ahv;v.lastR=b.rE;
  // Limit visible rates even at maximum warp. Paused editor changes can settle.
  const k=init?1:1-Math.exp(-Math.min(.05,rd)/FRACTURE.climateSeconds),
    T=b.T,w=pgClamp(b.water),p=Math.max(0,b.atm),gas=b.kind==='ice'||b.kind==='gas',
    wet=sstep(.008,.07,w),steam=wet*Math.max(sv.ev||0,sstep(304,465,T)),
    magma=Math.max(sv.mg||0,sstep(1110,1840,T)),titan=+(b.kind==='cryo'),
    pressure=gas?Math.sqrt(b.av??1):Math.pow(p,.24),
    hot=sstep(323,465,T)*sstep(.012,.85,p+.55*steam),
    veil=gas?0:pgClamp(hot+steam*.28+sstep(5,38,p)*.55)*(1-sstep(1150,2010,T)),
    haze=titan?.49+.23*b.surfaceTraits.opacity:veil,humidity=wet*sstep(198,287,T);
  if(gas)climateMix(b,b.kind==='ice'?'Ice Giant':'Gas Giant',1);
  else{
    climateMix(b,'Martian World',1);
    climateMix(b,'Super-Earth',sstep(1.34,1.66,b.rE));
    climateMix(b,'Desert World',sstep(285,325,T));
    climateMix(b,'Lacustrine World',wet);
    climateMix(b,'Island World',sstep(.15,.26,w));
    climateMix(b,'Marine World',sstep(.41,.6,w));
    climateMix(b,'Oceanic World',sstep(.79,.98,w));
    climateMix(b,'Superoceanic World',sstep(.79,.98,w)*sstep(1.49,1.9,b.rE));
    climateMix(b,'Glacial World',wet*(1-sstep(248,277,T)));
    climateMix(b,'Frozen World',wet*(1-sstep(215,251,T)));
    climateMix(b,'Hothouse World',wet*sstep(306,355,T));
    climateMix(b,'Airless World',b.kind==='airless'?1-sstep(0,.29,p):0);
    climateMix(b,'Venusian World',veil);climateMix(b,'Titan-like World',titan);
    if(!titan)climateMix(b,'Lava World',magma);
    if(b.kind==='ocean')climateMix(b,'Oceanic Giant',sstep(2.36,2.85,b.rE)*wet);
    if(!titan)goal.ac.value.lerp(sulphurHue,veil*.88);
    goal.bd.value=0;
  }
  goal.at.value=Math.max(goal.at.value,.38*steam)*(1+.88*veil)*Math.min(1.45,pressure);
  goal.ice.value+=(1-goal.ice.value)*(sv.wi||0);
  goal.lv.value=Math.max(goal.lv.value,gas?0:magma);
  const traits=b.surfaceTraits,diverse=b.name!=='Earth'&&!gas&&wet>.01;
  const cold=wet*(1-sstep(223,271,T));
  if(diverse){
    goal.ac.value.lerp(b.iceSky,cold*.87);
    goal.ac.value.offsetHSL(.085*(traits.hue-.5),0,0);

  }
  if(titan){
    goal.ice.value=goal.sea.value=goal.lv.value=goal.cr.value=0;
    goal.ac.value.setRGB(.965,.556,.188);
    goal.at.value=Math.min(1.37,(.86+.44*traits.opacity)*pressure);
  }
  if(b.variant==='brine'){
    goal.at.value=Math.min(.14,p*2.2);goal.ac.value.set('#e5b397');
  }
  if(b.special)goal.ac.value.set(MOON_TYPES[b.special][6]);
  const cover=Math.max(goal.cl.value*(.7+.3*humidity),humidity*(.37+.42*steam),.99*haze);
  let clouds=b.name==='Venus'?1:b.name==='Mars'?.18:b.solution?pgClamp(.48+.19*humidity+.12*steam):b.ocean?Math.min(cover,.13+.18*traits.deck):b.variant==='brine'?.045:titan?(b.hazeProfile?.deck??(.47+.29*traits.deck)):pgClamp(diverse?Math.max(.92*veil,(cover+.14*cold)*(.37+1.23*traits.deck)):cover);
  if(b.solution)clouds*=.34+.63*traits.opacity;
  else if(titan&&b.fx)clouds=.19;
  else if(b.kind==='rock'&&b.rE>1.5&&!b.variant&&p>.08&&T<420)
    clouds=pgClamp(.68*clouds+.15+.14*traits.storms,.23,.78);
  for(const name of climateColors)u[name].value.lerp(goal[name].value,k);
  for(const name of climateScalars)u[name].value+=(goal[name].value-u[name].value)*k;
  u.strata.value.lerp(goal.strata.value,k);
  const ck=b.cm.material.uniforms.k,style=cloudStyle(b,clouds,v.style),manual=b.cloudPreset&&b.cloudPreset!=='auto';
  ck.value+=(clouds-ck.value)*k;
  u.cloudK.value+=((manual?style[6]:clouds)*Math.min(1,pressure*1.23)-u.cloudK.value)*k;
  u.haze.value+=((manual?0:haze)*Math.min(1,pressure)-u.haze.value)*k;
  for(let i=0;i<4;i++){
    const x=u.climate.value.getComponent(i);
    u.climate.value.setComponent(i,x+(style[i]-x)*k);
  }
  u.weatherState.value.y+=(style[4]-u.weatherState.value.y)*k;
  u.weatherState.value.z+=(style[5]-u.weatherState.value.z)*k;
  b.cm.scale.setScalar(1.012+.018*u.haze.value);b.mc.visible=u.haze.value>.0001;
  v.height+=((b.ahv??1.05)+.016*veil-v.height)*(init?1:Math.min(1,5*k));
  v.water+=(w-v.water)*k;v.temp+=(T-v.temp)*k;
  const level=b.pg?b.pg.sl/b.pg.scale:b.kind==='ocean'&&w>.8?.153+.144*traits.hue:u.sea.value-.5,
    liquid=(b.pg?sstep(0,.0001,b.pg.wc):sstep(0,.08,u.sea.value))*(1-sstep(348,610,T));
  v.level+=(level-v.level)*(init?1:Math.min(1,3*k));v.liquid+=(liquid-v.liquid)*k;
  if(titan){v.liquid=0;v.water=0;v.level=-1}
}
function thermo(dt,rd,orbital=dt){
  for(const b of B){
    if(b.star||!ensureU(b))continue;
    try{
      if(!isFinite(b.T))b.T=tgt(b);
      if(!isFinite(b.hx))b.hx=0;
      const years=b.pg?dt:orbital;
      if(years>0)coolScars(b,years);
      if(years>0&&(b.vapour>0||b.outgas>0)){
        const emitted=Math.min(35,b.vapour||0)*(1-Math.exp(-Math.min(2.4*rd,years*180))),
          rain=(b.outgas||0)*(1-Math.exp(-years*(1-sstep(310,650,b.T))/TSC.evap));
        b.vapour=Math.max(0,(b.vapour||0)-emitted);
        b.outgas=(b.outgas||0)+emitted-rain;
        b.atm=Math.max(0,b.atm+emitted-rain);
      }
      if(SR.some(s=>s.dk||isPulsar(s.star)))erodeAtmosphere(b,years);
      thRelax(b,years,rd);thState(b,years,rd);heatStep(b,years);
      if(b.pg)pgTick(b,dt,rd);
      if(!b.pg&&b.hx>0)b.hx*=Math.exp(-dt/.15);
      b.u.hx.value=b.hx||0;
      b.cls=cls(b);thVis(b,years,rd);
    }catch(e){thermoErr(b,e)}
  }
  pgxCool(pgxDust,dt);pgxCool(FRG,dt);
}
function orb(b,p,a,e,inc,phase){const Y=V3(0,1,0),qy=x=>new T.Quaternion().setFromAxisAngle(Y,x),q=qy(phase?.[0]??rnd(0,6.283)).multiply(new T.Quaternion().setFromAxisAngle(V3(1,0,0),inc*Math.PI/180)).multiply(qy(phase?.[1]??rnd(0,6.283))),rp=a*(1-e),vp=Math.sqrt(G*(p.m+b.m)*(1+e)/rp);
b.pos.set(rp,0,0).applyQuaternion(q).add(p.pos);b.vel.set(0,0,-vp).applyQuaternion(q).add(p.vel);
// The strongest absolute acceleration can come from the star even for a bound moon.
if(B.includes(p)){b.assignedOrbit=true;b.par=p}}
function elems(b,p=par(b)){if(!p)return null;const r=b.pos.clone().sub(p.pos),v=b.vel.clone().sub(p.vel),mu=G*(p.m+b.m),rl=r.length(),v2=v.lengthSq();if(!(rl>1e-12&&mu>0))return null;const h=r.clone().cross(v),hl=h.length(),ev=r.clone().multiplyScalar(v2-mu/rl).addScaledVector(v,-r.dot(v)).divideScalar(mu),e=ev.length(),en=v2/2-mu/rl,a=(e<1&&en<-1e-9*mu/rl)?-mu/(2*en):-1;
return{p,r,h,ev,a:isFinite(a)?a:-1,e:isFinite(e)?e:0,i:hl>1e-18?Math.acos(Math.max(-1,Math.min(1,h.y/hl)))*57.2958:0}}
function belt(a0,a1,n,s,gaps=[.28,.53,.78],random=Math.random){
 const rnd=(a,b)=>a+(b-a)*random(),pick=list=>list[random()*list.length|0];
 const width=a1-a0,p=V3(),v=V3();
 // Low-eccentricity families leave visible gaps even when the belt is viewed edge on.
 const lanes=[[.12,.10],[.39,.068],[.66,.08],[.89,.083]];
 const laneWeights=[0,0,1,1,1,2,2,3],bands=lanes.map(()=>rnd(0,pgTau));
 for(let i=0;i<n&&nd<MAXD;i++){
   const family=pick(laneWeights),[center,spread]=lanes[family],halo=random()<.14;
   const x=halo?rnd(0,1):center+spread*(rnd(-1,1)+rnd(-1,1))*.5;
   if(gaps.some(g=>Math.abs(x-g)<(.010+.008*g))&&random()<.93){i--;continue}
   const a=a0+width*x,small=width/a,phase=rnd(0,pgTau);
   const e=rnd(.004,halo?.12:.042)*Math.min(1,small*2);
   const f=phase-bands[family],slr=a*(1-e*e),r=slr/(1+e*Math.cos(f));
   const speed=Math.sqrt(G*s.m/slr),radial=speed*e*Math.sin(f),tangent=speed*(1+e*Math.cos(f));
   const c=Math.cos(phase),sn=Math.sin(phase),inc=rnd(-1,1)*(halo?.15:.024),node=bands[family]+rnd(-.8,.8);
   const axis=V3(Math.cos(node),0,Math.sin(node));
   p.set(r*c,0,r*sn).applyAxisAngle(axis,inc).add(s.pos);
   v.set(radial*c-tangent*sn,0,radial*sn+tangent*c).applyAxisAngle(axis,inc).add(s.vel);
   const size=rnd(.47,1.36)*(random()<.045?1.9:1);
   const j=nd*3,ice=sstep(.9,2.7,a/(AU_SCENE*Math.sqrt(s.L)))*rnd(.2,1);
   addD(p,v,equilibrium(stellarFlux(s,r*r)),size**3*5e-13);
   pgxDust.cm[j]=rnd(.43,.88)*(1-ice);
   pgxDust.cm[j+1]=rnd(.12,.72)*(1-ice);
   pgxDust.cm[j+2]=ice;
   pgxDust.size[nd-1]=size;pgxDust.belt[nd-1]=1;
 }
}
function zeroP(shiftPackets=false){
 let M=0;const p=V3();
 for(const b of B){M+=b.m;p.addScaledVector(b.vel,b.m)}
 if(!M)return;
 p.divideScalar(M);
 for(const b of B)b.vel.sub(p);
 if(!shiftPackets)return;
 // Editor changes must shift ring and fragment velocities by the same
 // inertial-frame offset as the planets they orbit.
 for(const pool of [pgxDust,FRG])for(let i=0;i<pool.count;i++){
   pool.v[3*i]-=p.x;pool.v[3*i+1]-=p.y;pool.v[3*i+2]-=p.z;
 }
 for(const c of CL.values())c.v.sub(p);
 for(const n of nebulae){
   n.origin.addScaledVector(p,(n.t-NOVA.collapse)*NOVA.year);
   n.velocity.sub(p);
 }
 if(NV?.velocity){
   NV.origin.addScaledVector(p,(NV.t-NOVA.collapse)*NV.year);
   NV.velocity.sub(p);
 }
}
