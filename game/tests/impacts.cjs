const assert=require('node:assert/strict');
const run=require('./browser.cjs');
async function scenarios(page){
 const result=await page.evaluate(()=>{
   Math.random=SurveyField.random(1024);
   const report={};
   function make(r=1,density=1,kind='rock',name='Test'){
     const b=mk({name,kind,rE:r,mE:r**3*density,water:0,atm:0,sd:4,tv:2,tilt:0,rp:1});
     b.rp=1;return add(b);
   }
   function inventory(){
     resolveAll();
     let mass=0,V=0,maxError=0,thermal=0;
     const P=V3(),L=V3(),p=V3(),v=V3(),l=V3();
     for(const b of B){
       mass+=b.m;V+=b.vr**3;
       P.addScaledVector(b.vel,b.m);L.addScaledVector(p.crossVectors(b.pos,b.vel),b.m).add(pgx.spin(b));
       if(b.shell){
         const g=b.shell.grid;
         maxError=Math.max(maxError,Math.abs(g.mass.reduce((x,y)=>x+y)/b.m-1),
          Math.abs(g.volume.reduce((x,y)=>x+y)/b.vr**3-1));
         thermal=Math.max(thermal,...g.temperature);
       }
     }
     for(const f of packetPools)for(let i=0;i<f.count;i++){
       mass+=f.m[i];V+=f.r[i]**3;
       p.fromArray(f.p,i*3);v.fromArray(f.v,i*3);P.addScaledVector(v,f.m[i]);
       L.addScaledVector(p.cross(v),f.m[i]).add(l.fromArray(f.L,i*3));
     }
     return {mass,V,maxError,thermal,P,L};
   }
   function audit(a,b,target){
     const x=inventory(),norm=a.mass*pgx.escape(b);
     target.massError=Math.abs(x.mass/a.mass-1);target.volumeError=Math.abs(x.V/a.V-1);
     target.gridError=x.maxError;target.peakK=x.thermal;
     target.momentum=x.P.distanceTo(a.P)/norm;target.angular=x.L.distanceTo(a.L)/(norm*b.vr);
   }
   function tick(h){
     step(h);coll(h);impStep(h,1/60);
     if(RNG.list.length){pgxRings(h,true)}
     fc++;
   }
   function impact(size,u,angle,count,ring=false){
     clear();
     const a=make(),b=make(size,1,'airless');
     if(ring)pgxSeedRing(a,3300,'ice');
     const R=a.vr+b.vr,speed=u*Math.sqrt(2*G*(a.m+b.m)/R);
     b.pos.x=ring?3.5*a.vr:R*.999;
     b.vel.set(-speed*Math.cos(angle),0,speed*Math.sin(angle));
     const delta=R/speed*.035,initial=inventory(),out={};
     const returned=pgx.stats.returned,hits=pgx.stats.ringHits;
     const r=a.pgxRing;
     let peak=0,mixed=0,away=0,near=0,first=0,last=0,packets=0,lost=0,maxHot=0;
     for(let j=1;j<=count;j++){
       const h=Math.min(delta,pgxFrameLimit());
       tick(h);
       if(ENC.length&&!first)first=j;
       if(B.length===1&&!last)last=j;
       if(r)peak=Math.max(peak,r.wakes);
       if(b.shell)for(const c of b.shell.cells)if(c.scar>0){
         if(c.n.x<0)near=Math.max(c.scar,near);else away=Math.max(c.scar,away);
       }
       if(a.shell){
         for(const x of a.shell.grid.temperature)maxHot=Math.max(maxHot,x);
         for(const m of a.shell.grid.foreign)mixed=Math.max(mixed,m);
       }
       packets=Math.max(packets,nd+FRG.used);
       for(let i=0;i<FRG.used;i++)if(!FRG.origin[i])lost++;
       if(!B.length)break;
       if(r&&first)break;
       if(size===1&&u<2&&last&&j>last+4)break;
     }
     Object.assign(out,{bodies:B.length,first,last,mixed,packets,lost,peak,maxHot,
       returned:pgx.stats.returned-returned,ringHits:pgx.stats.ringHits-hits,near,away,
       crater:Math.max(...a.shell.grid.damage),massRatio:a.m/3e-6,
       disk:!!a.pgxRing,diskCount:a.pgxRing?.count,remaining:r?.sleeping,
       distance:a.pos.distanceTo(b.pos)/R,age:a.shell.time,wait:a.shell.wait,core:a.shell.core/a.m});
     audit(initial,a,out);return out;
   }
   report.equal=impact(1,.95,0,500);
   report.small=impact(.055,1.35,0,650);
   report.ring=impact(.76,.93,0,220,true);
   report.graze=impact(1,1.75,1.33,180);
   report.disrupt=impact(1,4,0,1250);
   clear();
   {
     const a=make(),b=make(.09,.17,'cryo'),before=pgx.stats.peels;
     b.par=a;b.pos.x=a.vr*1.72;b.vel.z=-Math.sqrt(G*a.m/b.pos.x)*.91;
     const d=rocheD(b,a),h=b.vr/pgx.escape(b)*.04,initial=inventory();
     for(let i=0;i<140;i++)tick(Math.min(h,pgxFrameLimit()));
     report.tide={peels:pgx.stats.peels-before,d:d/a.vr,disk:!!a.pgxRing,ringMass:a.pgxRing?.mass,
       n:a.pgxRing?.count,remnant:b.m/(3e-6*.17*.09**3)};
     audit(initial,a,report.tide);
   }
   clear();
   {
     const p=V3(),v=V3(.035,0,.001);
     for(let i=0;i<12;i++){
       const t=pgTau*i/12;
       addD(p.set(Math.cos(t)*4e-6,Math.sin(t)*4e-6,0),v,201,1e-13);
     }
     const c=pgxGather();
     if(!c)throw Error('calm clump not found');
     step(1e-9);resolveAll();
     const old=DV.slice(),pos=DP.slice();
     const awake=wakeSector(c,V3(4e-6,0,0),1.1e-6);resolveAll();
     let jump=0;
     for(let i=0;i<nd*3;i++)jump=Math.max(jump,Math.abs(DV[i]-old[i]),Math.abs(DP[i]-pos[i]));
     report.clump={awake,asleep:c.n,jump};
   }
   clear();
   {
     const p=V3(),v=V3(.035,0,.001);
     for(let i=0;i<12;i++){
       const t=pgTau*i/12;
       addD(p.set(Math.cos(t)*18e-6,Math.sin(t)*18e-6,0),v,201,4e-12);
     }
     const c=pgxGather(),before=inventory();
     if(!c)throw Error('moon precursor not bound');
     const h=.12*Math.sqrt(c.r**3/(G*c.m));
     for(let i=0;i<140&&CL.size;i++)step(h);
     report.moon={bodies:B.length,n:nd,groups:CL.size};
     audit(before,B[0],report.moon);
   }
   clear();
   {
     const b=make(),g=b.shell.grid,c=b.shell.cells[0],k=topLayer(g,0);
     wakeShell(b,b.vr/pgx.escape(b));
     thermalPulse(b,c.n,pgx.kg(g.mass[k])*MAT.cp[g.type[k]]*2400,.04);
     const hot=g.temperature[k],melt=g.melt[k];
     b.shell.residual=true;b.shell.cooling=true;b.shell.active=false;
     coolScars(b,100*b.shell.tau);
     report.cooling={hot,melt,cold:g.temperature[k],solid:g.melt[k]};
   }
   clear();
   {
     const b=make(),r=pgxSeedRing(b,2300,'ice'),i=nd>>1,k=3*i;
     const a=inventory();advanceRingEpoch(1e-6);resolveMember(pgxDust,i);
     const p=V3().fromArray(DP,k),v=V3().fromArray(DV,k);
     wakeRingMember(pgxDust,i);
     const continuity=p.distanceTo(V3().fromArray(DP,k))+v.distanceTo(V3().fromArray(DV,k));
     pgxDust.age[i]=.02;pgxDust.owner[i]=b;pgxBins();
     report.ringSleep={continuity,awake:r.wakes,asleep:r.sleeping,state:pgxDust.state[i]};
     audit(a,b,report.ringSleep);
   }
   clear();
   {
     const sun=add(mk({name:'Sun',star:ST[2]})),earth=make(1,1,'rock','Earth');
     const r=AU_SCENE,mu=G*(earth.m+sun.m),period=pgTau*Math.sqrt(r**3/mu);
     earth.pos.set(r,0,0);earth.vel.set(0,0,-Math.sqrt(mu/r));earth.par=sun;
     const start=earth.pos.clone(),real=1/60;let err=0,maxError=0,last=0,monotone=true;
     let first=0,top=0;
     for(let i=0;i<=10000;i++){
       const rate=Math.min(maxTimeRate,Math.exp(i/10000*timeRangeLog)/secondsPerYear);
       const dt=advanceSimulation(real,rate,Infinity);
       if(!i)first=dt/real;
       err=Math.max(err,Math.abs(dt/(rate*real)-1));top=dt/real;
       if(top<=last)monotone=false;last=top;
       maxError=Math.max(maxError,Math.abs(earth.pos.distanceTo(sun.pos)/r-1));
     }
     earth.pos.copy(start);earth.vel.set(0,0,-Math.sqrt(mu/r));sun.pos.setScalar(0);sun.vel.setScalar(0);
     simClock.reset();for(let j=0;j<60;j++)advanceSimulation(real,1,Infinity);
     const oneYear=simClock.years;
     earth.pos.copy(start);earth.vel.set(0,0,-Math.sqrt(mu/r));sun.pos.setScalar(0);sun.vel.setScalar(0);
     simClock.reset();advanceSimulation(1,period,Infinity);
     const closure=earth.pos.clone().sub(sun.pos).distanceTo(start)/r;
     report.time={first,top,err,maxError,monotone,oneYear,period,closure,date:simCalendar(1)};
     const intruder=make(.05);
     intruder.pos.copy(earth.pos).addScaledVector(V3(1,0,0),earth.vr*2);
     intruder.vel.copy(earth.vel);intruder.pgxAim=earth;
     advanceSimulation(real,1e6,0);simulationHUD();
     report.overload={dt:simClock.dt,actual:simClock.actual,limited:simClock.limited,text:simOutput.value};
   }
   clear();
   {
     const a=make(),b=make(.27,.65),r=12*a.vr,mu=G*(a.m+b.m),u=Math.sqrt(mu/r);
     b.pos.x=r;b.vel.z=u;
     const h=pgTau*r/u/512,E=.5*u*u-mu/r,P=inventory();
     let worst=0;
     for(let j=0;j<5120;j++){
       step(h);coll(h);
       const e=.5*b.vel.distanceToSquared(a.vel)-mu/b.pos.distanceTo(a.pos);
       worst=Math.max(worst,Math.abs((e-E)/E));
     }
     report.orbit={worst};audit(P,a,report.orbit);
   }
   clear();solar();
   let complete=0,steps=0;
   for(let j=0;j<60;j++){
     const dt=advanceSimulation(1/60,1e6);
     if(!simClock.limited)complete++;
     steps+=simClock.steps;fc++;
     if(!Number.isFinite(dt))throw Error('warp failed');
   }
   report.solar={mode:simClock.mode,actual:simClock.actual,steps,complete,years:simClock.years,
     wakes:RNG.list.map(r=>r.wakes)};
   const actual=document.getElementById('sim-date');
   const oldDelta=clk.getDelta;clk.getDelta=()=>.12;paused=false;
   clear();
   const star=add(mk({name:'Sun',star:ST[2]})),earth=make(1,1,'rock','Earth');
   earth.pos.x=AU_SCENE;earth.vel.z=-Math.sqrt(G*(earth.m+star.m)/AU_SCENE);earth.par=star;
   timeRange.value=1;timeRange.dispatchEvent(new Event('input'));
   frm();const accepted=simClock.years;
   paused=true;frm();clk.getDelta=oldDelta;
   const box=actual.getBoundingClientRect();
   report.frame={accepted,paused:simClock.years,date:actual.value,visible:box.width>0&&box.y>0&&box.bottom<innerHeight};
   return report;
 });
 console.log(JSON.stringify(result,null,2));
 const {equal,small,ring,tide,clump,graze,disrupt,time,overload}=result;
 assert(equal.first&&equal.last-equal.first>15&&equal.mixed>0&&!equal.disk&&equal.returned>0);
 assert(small.crater>0&&small.packets>0&&small.returned>0&&Math.abs(small.massRatio-1)<.01);
 assert(ring.ringHits>0&&ring.peak>0&&ring.remaining>0&&ring.near>ring.away);
 assert(tide.peels>0&&!tide.disk&&tide.remnant<1);
 assert(clump.awake>0&&clump.asleep>0&&clump.jump<1e-14);
 assert(graze.bodies===2&&graze.distance>1&&disrupt.bodies===0);
 for(const item of [equal,small,ring,tide,graze,disrupt]){
   assert(item.massError<1e-9&&item.volumeError<1e-9&&item.gridError<1e-9&&!item.lost);
 }
 assert(result.moon.bodies===1&&result.moon.n===0&&result.moon.massError<1e-10);
 assert(result.cooling.melt===1&&result.cooling.solid===0);
 assert(result.ringSleep.continuity<1e-12&&result.ringSleep.state===3);
 assert(result.solar.complete===60);
 assert(result.frame.visible&&Math.abs(result.frame.accepted-120000)<1e-6&&result.frame.paused===result.frame.accepted);
 assert(result.orbit.worst<1e-6&&result.orbit.momentum<1e-10);
 assert(time.err<1e-12&&time.monotone&&time.oneYear===1&&time.closure<1e-9&&Math.abs(time.period-1)<1e-12&&time.maxError<1e-8);
 assert(overload.limited&&overload.text.includes('Фактическая')&&Math.abs(overload.dt*60-overload.actual)<1e-12);
}
if(require.main===module)run(scenarios).catch(e=>{console.error(e);process.exitCode=1});
module.exports=scenarios;
