// Run the real classic scripts without a renderer, with deterministic synthetic snapshots.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const T=require('../lib/three.min.js'),V3=(...args)=>new T.Vector3(...args);
const source=name=>fs.readFileSync(path.join(__dirname,'../js',name+'.js'),'utf8');
const test=new Function('V3','assert',`
const G=39.48,CL=new Map(),B=[],CELL={ACTIVE:1,RING:2,CLUMP:3},MOB=true,ENC=[],MAXD=6000,
  impactArm=V3(),impactAxis=V3(),impactVel=V3(),ZERO=V3(),pgx={rho:b=>b.m/3e-6/(b.rE**3)};
const log=[],events=[];
function stretchShell(b,p,d,h){
  if(!b.rail&&!b.pgxBreak&&p.m>b.m&&d>b.vr+p.vr&&d<rocheD(b,p))log.push([b.id,p.id,d]);
}
function embeddedMoon(){return false}
function pgxRoche(s,p){return p.vr*2.44*Math.cbrt(pgx.rho(p)/pgx.rho(s))}
function encOpen(a,b){return {a,b}}
function encFind(){}
function press(e,h,d,n){events.push([e.a.id,e.b.id,d,...n.toArray()])}
const pool=()=>({count:0,state:[],owner:[],belt:[],p:[],v:[],origin:[],seeded:[],age:[],grace:[],orbit:[],arc:[]});
const pgxPos=V3(),pgxVel=V3(),pgxDust=pool(),FRG=pool(),packetPools=[pgxDust,FRG],FRACTURE={orbitArc:5};
let nd=0;
${source('aggregates').slice(source('aggregates').indexOf('const packetTree='),source('aggregates').indexOf('// A sleeping annulus'))}
${source('streams').slice(source('streams').indexOf('const orbitalSamples='))}
${source('collisions').slice(source('collisions').indexOf('function stellarRoche'),source('collisions').indexOf('function stretchShell'))}
${source('collisions').slice(source('collisions').indexOf('function coll('),source('collisions').indexOf('const shellDelta='))}
${source('clock')}
const sleepP=V3(),sleepV=V3();
let seed=3401;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const vec=scale=>V3(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(scale);
function brute(){
 let limit=Infinity;
 function scan(p,v,clump){
   for(const b of B){
     const d=Math.max(b.vr,p.distanceTo(b.pos));
     limit=Math.min(limit,(clump?.08:.09)*Math.sqrt((clump?d**3:d*d*d)/(G*b.m)),.22*d/Math.max(1e-16,v.distanceTo(b.vel)));
   }
 }
 for(const c of CL.values()){
   limit=Math.min(limit,.18*Math.sqrt(c.r**3/(G*Math.max(1e-32,c.m))));scan(c.p,c.v,true);
 }
 for(const f of packetPools)for(let i=0;i<f.count;i++)if(f.state[i]===CELL.ACTIVE&&!f.belt[i])
   scan(V3().fromArray(f.p,i*3),V3().fromArray(f.v,i*3),false);
 return limit;
}
function movingMass(b){return b.m}
function comparePairs(){
 const expected=[],tides=[];
 for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){
   const a=B[i],b=B[j];
   if(a.rail?.host===b||b.rail?.host===a||a.rail&&b.rail&&a.rail.host===b.rail.host)continue;
   const p=b.pos.clone().sub(a.pos),d=p.length(),v=b.flight.drift.clone().sub(a.flight.drift);
   const r=a.vr*(a.tp===b?a.tk||1:1)+b.vr*(b.tp===a?b.tk||1:1);
   const q=p.clone().sub(v),A=v.lengthSq(),D=q.dot(v),F=q.lengthSq()-r*r,disc=D*D-A*F;
   const t=F<=0?0:A>0&&D<0&&disc>=0?F/(-D+Math.sqrt(disc)):2;
   if(d<=r||t<=1)expected.push([a.id,b.id]);
   else{
     if(!a.star)stretchShell(a,b,d,1);
     if(!b.star)stretchShell(b,a,d,1);
   }
 }
 tides.push(...log);log.length=events.length=0;coll(1);
 assert.deepEqual(events.map(x=>x.slice(0,2)),expected);assert.deepEqual(log,tides);log.length=0;
 const limit=pgxFrameLimit(true);assert.ok(limit>0);
 const span=limit*2,far=[],near=[];
 for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++)if(!B[i].rail&&!B[j].rail)
    (pairTime(B[i],B[j])>1.5*span?far:near).push(i,j);
 planBlock(span,true);
 if(B.length>256){
   const ref=B.map(b=>({...b,vel:b.vel.clone()}));
   for(const pairs of [far,near,near,far]){
     const h=1e-8;
     for(let k=0;k<pairs.length;k+=2)kickOne(ref[pairs[k]],ref[pairs[k+1]],h);
     if(pairs===far)kickPairs(farPairs,farN,h);else kickPairs(nearPairs,nearN,h);
   }
   for(let i=0;i<B.length;i++)assert.deepEqual(B[i].vel,ref[i].vel);
   return;
 }
 assert.deepEqual(Array.from(farPairs.subarray(0,farN)),far);
 assert.deepEqual(Array.from(nearPairs.subarray(0,nearN)),near);
}
for(let trial=0;trial<120;trial++){
 const N=[1,8,32,40,64,128,256,300][trial%8],scale=trial%5===0?1e14:10;
 B.length=0;CL.clear();
 for(let i=0;i<N;i++){
   const vr=10**(-1-9*rand());
   B.push({id:i,shell:{id:i+1},vr,rE:vr*100,m:10**(-12+12*rand()),pos:vec(scale),vel:vec(2),
     star:i===3,pg:i%2===0,flight:{drift:vec(i%4?1e-4:scale)}});
 }
 if(N>8){
   B[1].pos.copy(B[0].pos);B[1].vel.copy(B[0].vel);
   B[5].tp=B[6];B[5].tk=7;B[7].rail={host:B[4]};
   B[8].rail={host:B[4]};B[9].pos.copy(B[2].pos).addScalar(.01);
   B[9].flight.drift.copy(B[2].flight.drift).addScalar(.02);
   if(trial%3===0)B.at(-1).vel=vec(1e27);
   if(trial%4===0)CL.set(1,{m:1e-10,r:.001,p:vec(scale),v:vec(1)});
 }
 for(const f of packetPools){
   f.count=trial%2?124:270;
   for(let i=0;i<f.count;i++){
     const b=B[i%N],p=vec(scale),v=vec(i%8?10:0);
     if(i%5===0){p.copy(b.pos);p.x+=b.vr*2;v.copy(b.vel);v.z+=Math.sqrt(G*b.m/(2*b.vr))}
     f.state[i]=i%13?CELL.ACTIVE:i%2?CELL.CLUMP:CELL.RING;f.belt[i]=i%11===0;
     f.owner[i]=null;f.origin[i]=1;f.orbit[i]=f.arc[i]=f.grace[i]=0;f.age[i]=100;
     p.toArray(f.p,3*i);v.toArray(f.v,3*i);
   }
 }
 nd=pgxDust.count;FRG.used=FRG.count;
 assert.equal(packetTimeLimit(),brute());
 B[0].m*=200;B[0].vel.multiplyScalar(1e18);B[0].pos=vec(1);B[0].vr*=4;
 assert.equal(packetTimeLimit(),brute());sampleOrbits(1e-20);
 for(const f of packetPools)for(let i=0;i<f.count;i++){
   const p=V3().fromArray(f.p,3*i),v=V3().fromArray(f.v,3*i);
   const host=f.state[i]===CELL.ACTIVE&&!f.belt[i]&&B.find(b=>!b.star&&p.distanceToSquared(b.pos)<=25*b.vr*b.vr&&orbitRate(b,p,v)>0);
   assert.equal(f.orbit[i],host?host.shell.id:0);
 }
 if(trial<49)comparePairs();
}
console.log("120 snapshots, 240 limits, orbit ownership and 49 pair plans passed");
`);
test(V3,assert);
