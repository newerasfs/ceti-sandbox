// Years, solar masses, scene lengths. The wall clock is sampled once per frame.
// All consumers use the interval actually completed by the orbital solver.
const WARP={budget:MOB?6:9,phase:.045,contact:.055,fastPhase:.14,tidal:.025,blocks:8};
const simClock={years:0,carry:0,dt:0,target:0,actual:0,limited:false,steps:0,mode:'',pressure:0,
  reset(){stellarTime.value=pulsarTime.value=0;this.years=this.carry=this.dt=this.target=this.actual=this.steps=this.pressure=0;this.limited=false},
  record(dt,wall,want){
    stellarTime.value+=dt*365.25/7;
    const y=dt-this.carry,t=this.years+y;
    this.carry=(t-this.years)-y;this.years=t;
    this.dt=dt;this.target=want;this.actual=wall>0?dt/wall:0;
    this.limited=wall>0&&dt<want*wall*(1-1e-12);
  }};
const orbitP=V3(),orbitV=V3(),orbitX=V3(),orbitU=V3(),orbitCentre=V3(),orbitMomentum=V3();
// Elliptic f,g propagation from the current Cartesian state. No element switch
// at zero eccentricity or inclination. No persistent osculating-element cache.
function keplerDrift(p,v,mu,h){
  const r=p.length(),a=mu/(2*mu/r-v.lengthSq());
  if(!(a>0&&Number.isFinite(a)))return false;
  const n=Math.sqrt(mu/(a*a*a)),s=p.dot(v)/Math.sqrt(mu*a),c=1-r/a;
  let mean=(n*h)%pgTau;
  if(mean>Math.PI)mean-=pgTau;
  if(mean< -Math.PI)mean+=pgTau;
  let lo=mean-3,hi=mean+3,x=mean;
  for(let i=0;i<18;i++){
    const sn=Math.sin(x),cs=Math.cos(x),err=x-c*sn+s*(1-cs)-mean;
    if(Math.abs(err)<1e-14)break;
    if(err>0)hi=x;else lo=x;
    const next=x-err/(1-c*cs+s*sn);
    x=next>lo&&next<hi?next:(lo+hi)*.5;
  }
  const u=1-Math.cos(x),sn=Math.sin(x),f=1-a*u/r,g=(mean+sn-x)/n;
  const px=p.x,py=p.y,pz=p.z;
  p.multiplyScalar(f).addScaledVector(v,g);
  const R=p.length(),df=-n*a*a*sn/(r*R),dg=1-a*u/R;
  v.set(px*df+v.x*dg,py*df+v.y*dg,pz*df+v.z*dg);
  return true;
}
function orbitCache(b){
  if(!b.flight)b.flight={p:V3(),v:V3(),drift:V3(),min:0,max:0,period:0};
  return b.flight;
}
// Only disjoint, bound orbital families can skip the kick/drift solver.
// A user impulse, orbit edit or intruder is re-evaluated at the next frame.
function fastSystem(h){
  if(ENC.length||CL.size||NV||!B.length)return false;
  for(let i=0;i<FRG.used;i++)if(FRG.state[i]!==CELL.RING)return false;
  const root=B[0];
  for(let i=0;i<B.length;i++)orbitCache(B[i]).index=i;
  let shortest=Infinity;
  for(let i=0;i<B.length;i++){
    const b=B[i],q=orbitCache(b);
    if(b.pgxAim||b.pgxBreak||b.shell?.active||b.pgxRing?.strip>0)return false;
    if(!i||b.rail)continue;
    const host=b.par;
    if(!host||B[host.flight?.index]!==host||host.flight.index>=i||b.star)return false;
    const p=q.p.subVectors(b.pos,host.pos),v=q.v.subVectors(b.vel,host.vel);
    const d=p.length(),mu=G*(host.m+b.m),a=mu/(2*mu/d-v.lengthSq());
    if(!(a>0))return false;
    const e=Math.sqrt(Math.max(0,1-orbitX.crossVectors(p,v).lengthSq()/(mu*a)));
    q.min=a*(1-e);q.max=a*(1+e);
    shortest=Math.min(shortest,Math.sqrt(a*a*a/mu));
    if(q.min<=Math.max(host.vr+b.vr,rocheD(b,host))||e>.85)return false;
    if(host.pgxRing&&q.min<=host.vr*host.pgxRing.outer*(1+host.pgxRing.e)+b.vr)return false;
    if(host!==root&&q.max>host.flight.min*Math.cbrt(host.m/(3*host.par.m))*.65)return false;
    for(let j=0;j<B.length;j++){
      const pert=B[j];if(pert===b||pert===host||pert.rail||pert.par===b||pert.par?.par===b)continue;
      // Distant perturbations share the host's acceleration (tidal, 1/r³).
      // At a conjunction use the direct force ratio (1/r²). The tidal
      // expansion is invalid once the separation is shorter than the orbit.
      const ratio=d/b.pos.distanceTo(pert.pos);
      if(pert.m/host.m*ratio*ratio*Math.min(1,ratio)>WARP.tidal)return false;
    }
    for(let j=1;j<i;j++){
      const other=B[j];if(other.par!==host||other.rail)continue;
      const z=other.flight,gap=Math.max(q.min-z.max,z.min-q.max);
      const hill=.5*(q.min+z.min)*Math.cbrt((b.m+other.m)/(3*host.m));
      if(gap<=Math.max(b.vr+other.vr,2*hill)){
        // Catalogue Pluto and Neptune have overlapping radial ranges but
        // a 3:2 resonance. Recheck separation and detuning after each jump.
        const resonance=Math.pow((q.min+q.max)/(z.min+z.max),1.5);
        if(!b.fx||!other.fx||Math.abs(resonance-1.5)>.012||
          b.pos.distanceToSquared(other.pos)<16*hill*hill)return false;
      }
    }
  }
  if(B.length>2&&h<shortest*WARP.fastPhase)return false;
  for(let i=0;i<nd;i++){
    if(pgxDust.state[i]===CELL.RING)continue;
    if(!pgxDust.belt[i]||!root.star)return false;
    const k=3*i;
    if(orbitV.fromArray(DV,k).sub(root.vel).lengthSq()*orbitP.fromArray(DP,k).distanceTo(root.pos)>=2*G*root.m)return false;
  }
  if(ringThreats(0))return false;
  // Advance relative orbits before translating the whole hierarchy to the new barycentre.
  orbitCentre.setScalar(0);orbitMomentum.setScalar(0);
  let M=0;
  for(let i=0;i<B.length;i++){
    const b=B[i];M+=b.m;
    orbitCentre.addScaledVector(b.pos,b.m);orbitMomentum.addScaledVector(b.vel,b.m);
  }
  orbitCentre.addScaledVector(orbitMomentum,h);
  for(let i=1;i<B.length;i++){
    const b=B[i],q=b.flight;
    if(b.rail){railStep(b,h);continue}
    keplerDrift(q.p,q.v,G*(b.m+b.par.m),h);
    b.pos.addVectors(b.par.pos,q.p);b.vel.addVectors(b.par.vel,q.v);
  }
  for(let i=0;i<B.length;i++){
    const b=B[i];orbitCentre.addScaledVector(b.pos,-b.m);orbitMomentum.addScaledVector(b.vel,-b.m);
  }
  orbitCentre.divideScalar(M);orbitMomentum.divideScalar(M);
  for(let i=0;i<nd;i++)if(pgxDust.belt[i]){
    const k=i*3;
    orbitP.fromArray(DP,k).sub(root.pos);orbitV.fromArray(DV,k).sub(root.vel);
    keplerDrift(orbitP,orbitV,G*root.m,h);
    orbitP.add(root.pos).add(orbitCentre).toArray(DP,k);
    orbitV.add(root.vel).add(orbitMomentum).toArray(DV,k);pgxDust.age[i]+=h;
  }
  for(let i=0;i<B.length;i++){
    B[i].pos.add(orbitCentre);B[i].vel.add(orbitMomentum);
  }
  advanceRingEpoch(h);
  return true;
}
function pairTime(a,b){
  const p=orbitX.subVectors(b.pos,a.pos),v=orbitU.subVectors(b.vel,a.vel),
    R=a.vr+b.vr,d=Math.max(R,p.length()),mu=G*(a.m+b.m),
    dyn=Math.sqrt(d*d*d/mu),vv=v.lengthSq(),inward=-p.dot(v);
  let lim=WARP.phase*dyn*(d>8*R?1+simClock.pressure*.22:1);
  if(d<=R*1.25)lim=Math.min(lim,WARP.contact*R/Math.max(1e-20,Math.sqrt(vv)));
  else if(inward>0){
    // Crossing time also guards unbound, fast, grazing flybys.
    const impact2=p.lengthSq()-inward*inward/vv;
    if(impact2<4*R*R)lim=Math.min(lim,(d-R*.97)/Math.sqrt(vv));
    else lim=Math.min(lim,.24*d/Math.sqrt(vv));
  }
  return lim;
}
// This scratchpad is valid only between limit selection and planning in
// the same synchronous iteration. Larger systems recompute instead of growing it.
const planningTimes=new Float64Array(256*255/2);
function pgxFrameLimit(cache=false){
  let lim=Infinity;
  for(let i=0;i<B.length;i++){
    const b=B[i];orbitCache(b);
    if(b.rail)continue;
    if(b.pgxAim&&(!B.includes(b.pgxAim)||b.pos.distanceTo(b.pgxAim)>6*(b.vr+b.pgxAim.vr)))b.pgxAim=null;
    for(let j=0;j<i;j++)if(!B[j].rail){
      const dt=pairTime(B[j],b);
      if(cache&&B.length<=256)planningTimes[i*(i-1)/2+j]=dt;
      lim=Math.min(lim,dt);
    }
    if(b.shell?.active)lim=Math.min(lim,.09*b.shell.tau);
    if(b.pgxRing&&b.pgxRing.awake)lim=Math.min(lim,.08*b.vr/pgx.escape(b));
  }
  for(let i=0;i<ENC.length;i++)lim=Math.min(lim,WARP.contact*ENC[i].t0);
  if(nd||FRG.used||CL.size)lim=Math.min(lim,packetTimeLimit());
  return Math.max(1e-16,lim);
}
// Reversible block kicks. Far pairs enter once on either side of a block,
// close pairs on either side of every drift. Replan before any topology change.
let farPairs=new Int32Array(4096),nearPairs=new Int32Array(4096),farN=0,nearN=0;
const kickSnapshot=[];
let streamedSpan=0;
function planBlock(span,cached=false){
  const n=B.length;
  farN=nearN=0;
  if(n>256){
    // Reclassify from frozen inputs on each pass. Do not retain O(n²)
    // indices or reclassify using velocities changed by an earlier kick.
    streamedSpan=span;
    for(let i=0;i<n;i++){
      const b=B[i],q=kickSnapshot[i]??={pos:V3(),vel:V3()};
      q.pos.copy(b.pos);q.vel.copy(b.vel);q.m=b.m;q.vr=b.vr;q.rail=!!b.rail;
    }
    kickSnapshot.length=n;
    nearN=-1;if(span>0)farN=-1;
    return;
  }
  if(n*n>farPairs.length){farPairs=new Int32Array(n*n);nearPairs=new Int32Array(n*n)}
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const a=B[i],b=B[j];if(a.rail||b.rail)continue;
    if(span>0&&(cached?planningTimes[j*(j-1)/2+i]:pairTime(a,b))>span*1.5){farPairs[farN++]=i;farPairs[farN++]=j}
    else{nearPairs[nearN++]=i;nearPairs[nearN++]=j}
  }
}
function kickOne(a,b,h){
  const p=a.pos,q=b.pos,x=q.x-p.x,y=q.y-p.y,z=q.z-p.z;
  // Linear restoring force inside overlapping spheres, exact inverse square outside.
  const d2=Math.max(x*x+y*y+z*z,(a.vr+b.vr)**2),f=h*G/(d2*Math.sqrt(d2));
  const u=f*movingMass(b),w=f*movingMass(a);
  a.vel.x+=x*u;a.vel.y+=y*u;a.vel.z+=z*u;
  b.vel.x-=x*w;b.vel.y-=y*w;b.vel.z-=z*w;
}
function kickPairs(pairs,n,h){
  if(n<0){
    const far=pairs===farPairs;
    for(let i=0;i<kickSnapshot.length;i++)for(let j=i+1;j<kickSnapshot.length;j++){
      const a=kickSnapshot[i],b=kickSnapshot[j];if(a.rail||b.rail)continue;
      if(far===(streamedSpan>0&&pairTime(a,b)>streamedSpan*1.5))kickOne(B[i],B[j],h);
    }
    return;
  }
  for(let k=0;k<n;k+=2)kickOne(B[pairs[k]],B[pairs[k+1]],h);
}
function step(h,planned=false){
  if(!planned)planBlock(0);
  kickPairs(nearPairs,nearN,h*.5);
  if(CL.size)advanceClumps(h);
  if(RNG.list.length){ringThreats(h);sweepBodies(h)}
  pgxParticles(h);
  advanceRingEpoch(h);
  for(let i=0;i<B.length;i++){
    const b=B[i];if(b.rail)continue;
    const shift=orbitCache(b).drift.copy(b.vel).multiplyScalar(h);
    b.pos.add(shift);
  }
  for(let i=0;i<B.length;i++)if(B[i].rail){
    const b=B[i],shift=orbitCache(b).drift.copy(b.pos);
    railStep(b,h);shift.subVectors(b.pos,shift);
  }
  for(let i=0;i<RNG.list.length;i++)ringRecoil(RNG.list[i],h);
  kickPairs(nearPairs,nearN,h*.5);
  if(nd||FRG.used)sampleOrbits(h);
}
function advanceSimulation(wall,rate,budget=WARP.budget){
  const clock=simClock,want=wall*rate,start=performance.now();
  const event=NV;
  let elapsed=0;
  clock.steps=0;clock.mode='pause';
  if(want>0){
    const requested=pgx.slow&&pgx.slowLeft>0?Math.max(.12*want,want-pgx.slowLeft*(1/.12-1)):want;
    if(fastSystem(requested)){
      elapsed=requested;clock.mode='Kepler';clock.steps=1;
    }else{
      clock.mode='KDK';
      while(elapsed<requested){
        const blockStart=performance.now();
        const left=requested-elapsed,limit=pgxFrameLimit(true);
        const lim=NV?Math.min(limit,.125*NV.year):limit;
        const count=Math.max(1,Math.ceil(left/lim)),h=left/count;
        let size=Math.min(count,WARP.blocks);
        // Keep contact and packet work in small blocks even at high warp.
        // Star accretion, disruption and moon formation can retire indices.
        if(NV||B.length<3||CL.size||budget===0)size=1;
        if(nd||FRG.used||ENC.length||clock.pressure)size=Math.min(size,2);
        // Decide before either far kick. Never truncate a committed block.
        const cost=frameWork.stepMs;
        if(size>1&&cost>0&&Number.isFinite(budget)){
          const leftMs=Math.min(frameWork.end,start+budget)-performance.now();
          size=Math.min(size,Math.max(1,Math.floor(leftMs/cost)));
        }
        if(size>1){
          for(let k=0;k<ENC.length;k++){
            const e=ENC[k];
            if(e.feed||e.big.star||e.disrupted||e.age>.65){size=1;break}
          }
          for(let i=0;i<B.length&&size>1;i++){
            const a=B[i];
            if(a.pgxBreak){size=1;break}
            for(let j=i+1;j<B.length;j++){
              const b=B[j],R=a.vr+b.vr;
              if(a.pos.distanceTo(b.pos)<2*R+size*h*(a.vel.distanceTo(b.vel)+Math.sqrt(2*G*(a.m+b.m)/R))){
                if(a.star||b.star||!encFind(a,b)){size=1;break}
              }
            }
          }
        }
        const span=size*h;
        planBlock(size>1?span:0,true);
        kickPairs(farPairs,farN,span*.5);
        for(let j=0;j<size;j++){
          step(h,true);
          // Keep the body indices valid until the outer kick is complete.
          if(j+1===size)kickPairs(farPairs,farN,span*.5);
          const t=performance.now();
          coll(h);impStep(h,h/rate);
          pgx.stats.impacts+=performance.now()-t;
          // A shock may change body indices after the final kick.
          if(NV)novaStep(h);
          clock.steps++;
        }
        elapsed=size===count?requested:elapsed+span;
        const end=performance.now(),sample=(end-blockStart)/size;
        frameWork.stepMs=cost?cost*.8+sample*.2:sample;
        if(end-start>=budget||end>=frameWork.end)break;
      }
    }
    pgxRings(elapsed,true);pgx.slowLeft=Math.max(0,pgx.slowLeft-elapsed);
    const ms=performance.now()-start;
    clock.pressure=ms>=budget?Math.min(4,clock.pressure+1):Math.max(0,clock.pressure-1);
    if(!NV&&((fc%48===0&&ms<budget)||clock.pressure&&fc%8===0))coal();
    particleVersion++;
  }
  // Pulsars keep a readable beat at every playback speed, even at 1:1
  // on the ground. During a collapse use only accepted simulation time.
  if(elapsed>0)pulsarTime.value+=event?elapsed/(3*event.year):wall;
  clock.record(elapsed,wall,rate);
  return elapsed;
}
