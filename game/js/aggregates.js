// Sleeping packets keep their original slots and provenance. The source of
// truth during sleep is the aggregate frame plus the member's local state.
// Resolve world coordinates only when drawing, measuring or waking a sector.
const SLEEP={min:4,calm:.36,collapse:14,moonMass:3e-11,tidal:.08,
  settle:2.4,ringKick:.29,maxGroups:MOB?48:128};
const packetPools=[pgxDust,FRG],sleepP=V3(),sleepV=V3(),sleepN=V3(),sleepJ=V3(),sleepD=V3();
function mkCl(p,v,r){
  const c={id:++cid,p:p.clone(),v:v.clone(),r,n:0,m:0,I:0,volume:0,spin:V3(),age:0,
    turn:new T.Quaternion(),origin:null,fit:false,collapse:0,colour:new Float64Array(3),mix:new Float64Array(3)};
  CL.set(c.id,c);return c;
}
function bindClump(c,f,i){
  const k=3*i;
  f.state[i]=CELL.CLUMP;f.group[i]=c.id;c.n++;f.owner[i]=null;f.bin[i]=-1;
  sleepP.fromArray(f.p,k).sub(c.p).toArray(f.local,k);
  sleepV.fromArray(f.v,k).sub(c.v).toArray(f.relative,k);
  c.m+=f.m[i];c.fit=true;particleVersion++;
}
function resolveMember(f,i){
  const k=3*i;
  if(f.state[i]===CELL.CLUMP){
    const c=CL.get(f.group[i]);if(!c)return;
    sleepP.fromArray(f.local,k).applyQuaternion(c.turn).multiplyScalar(1-c.collapse).add(c.p).toArray(f.p,k);
    sleepV.fromArray(f.relative,k).applyQuaternion(c.turn).divideScalar(1-c.collapse).add(c.v).toArray(f.v,k);
  }else if(f.state[i]===CELL.RING){
    const b=f.owner[i],r=b?.pgxRing;if(!r)return;
    const h=r.epoch-f.epoch[i];
    sleepP.fromArray(f.local,k);sleepV.fromArray(f.relative,k);
    if(h!==0)keplerDrift(sleepP,sleepV,G*b.m,h);
    sleepP.add(b.pos).toArray(f.p,k);sleepV.add(b.vel).toArray(f.v,k);
  }
}
function resolveAll(){
  for(let t=0;t<2;t++){
    const f=packetPools[t];
    for(let i=0;i<f.count;i++)if(f.state[i]!==CELL.ACTIVE)resolveMember(f,i);
  }
}
function refitClump(c){
  let m=0,V=0;
  sleepD.setScalar(0);sleepJ.setScalar(0);
  for(let t=0;t<2;t++){
    const f=packetPools[t];
    for(let i=0;i<f.count;i++)if(f.group[i]===c.id){
      resolveMember(f,i);const k=i*3;
      m+=f.m[i];V+=f.r[i]**3;
      sleepD.addScaledVector(sleepP.fromArray(f.p,k),f.m[i]);
      sleepJ.addScaledVector(sleepV.fromArray(f.v,k),f.m[i]);
    }
  }
  if(!m){CL.delete(c.id);return}
  c.m=m;c.volume=V;c.p.copy(sleepD).divideScalar(m);c.v.copy(sleepJ).divideScalar(m);
  c.spin.setScalar(0);c.I=c.r=c.collapse=0;c.turn.identity();c.fit=false;
  for(let t=0;t<2;t++){
    const f=packetPools[t];
    for(let i=0;i<f.count;i++)if(f.group[i]===c.id){
      const k=i*3;
      sleepP.fromArray(f.p,k).sub(c.p).toArray(f.local,k);
      sleepV.fromArray(f.v,k).sub(c.v).toArray(f.relative,k);
      c.r=Math.max(c.r,sleepP.length()+f.r[i]);
      c.I+=f.m[i]*(sleepP.lengthSq()+.4*f.r[i]**2);
      c.spin.addScaledVector(sleepN.crossVectors(sleepP,sleepV),f.m[i]);
    }
  }
}
function wakeClumpMember(f,i){
  const c=CL.get(f.group[i]);if(!c)return;
  resolveMember(f,i);c.n--;c.fit=true;
  f.group[i]=-1;f.state[i]=CELL.ACTIVE;f.age[i]=0;particleVersion++;
  if(!c.n)CL.delete(c.id);
}
function wakeSector(c,point,radius){
  let awake=0;
  for(let t=0;t<2;t++){
    const f=packetPools[t];
    for(let i=0;i<f.count;i++)if(f.group[i]===c.id){
      resolveMember(f,i);
      if(sleepP.fromArray(f.p,i*3).distanceToSquared(point)<(radius+f.r[i])**2){
        wakeClumpMember(f,i);awake++;
      }
    }
  }
  if(c.fit)refitClump(c);
  return awake;
}
function formMoon(c,host){
  const radius=Math.cbrt(c.volume),before=pgx.begin(),L=c.spin.clone(),mass=c.m;
  let heat=0;c.mix.fill(0);c.colour.fill(0);
  for(let t=0;t<2;t++){
    const f=packetPools[t];
    for(let i=f.count-1;i>=0;i--)if(f.group[i]===c.id){
      const k=i*3,w=f.m[i]/mass;
      L.add(sleepP.fromArray(f.L,k));heat+=f.T[i]*w;
      for(let d=0;d<3;d++){
        c.mix[d]+=w*f.cm[k+d];c.colour[d]+=w*(f.origin[i]?f.rgb[k+d]:.42);
      }
      f.group[i]=-1;pgxDelete(f,i);
    }
  }
  CL.delete(c.id);
  const b=mk({name:'Спутник '+(++cn),kind:'airless',mE:mass/3e-6,rE:radius/PGSC.auPerEarth,atm:0,sd:0,tv:0});
  b.pos.copy(c.p);b.vel.copy(c.v);b.pgxL=L;
  if(host){b.par=host;b.assignedOrbit=true}
  add(b);pgx.rotate(b);b.T=b.Ti=heat;
  const g=b.shell.grid;
  for(let i=0;i<g.mass.length;i++){
    g.mix.set(c.mix,3*i);g.rgb.set(c.colour,3*i);g.temperature[i]=heat;phaseCell(g,i);
  }
  if(b.pg){
    for(let i=0;i<b.pg.n;i++){
      b.pg.cm.set(c.mix,3*i);b.pg.T[i]=b.pg.Tm[i]=heat;pgSurface(b.pg,i);
    }
    pgMeans(b);pgSolveSea(b);
  }
  pgx.stats.accreted++;pgx.end('moon',before);return b;
}
function advanceClumps(h){
  for(const c of CL.values()){
    if(c.fit)refitClump(c);
    if(!c.m)continue;
    let host=null,best=0,safe=true;
    for(let j=0;j<B.length;j++){
      const b=B[j],d=c.p.distanceTo(b.pos),tide=b.m/Math.max(1e-36,d**3);
      if(tide>best){best=tide;host=b}
      const roche=2.44*Math.cbrt(c.volume*b.m/c.m),hill=d*Math.cbrt(c.m/(3*b.m));
      if(d<roche||hill<c.r)safe=false;
      if(d<=b.vr+c.r||hill<c.r||d<roche){
        const edge=sleepN.subVectors(b.pos,c.p).normalize().multiplyScalar(c.r).add(c.p);
        wakeSector(c,edge,Math.max(.63*c.r,b.vr+c.r-d));
        if(!c.n)break;
      }
      const q=Math.max(b.vr,c.p.distanceTo(b.pos));
      sleepP.subVectors(b.pos,c.p).multiplyScalar(h*G/(q*q*q));
      c.v.addScaledVector(sleepP,b.m);b.vel.addScaledVector(sleepP,-c.m);
    }
    if(!c.n)continue;
    for(let i=0;i<FRG.used;i++)if(FRG.state[i]===CELL.ACTIVE){
      const point=sleepD.fromArray(FRG.p,i*3);
      if(point.distanceToSquared(c.p)<(c.r+FRG.r[i])**2){
        wakeSector(c,point,Math.max(.28*c.r,2*FRG.r[i]));safe=false;break;
      }
    }
    if(!c.n)continue;
    c.p.addScaledVector(c.v,h);
    if(c.spin.lengthSq()>0)c.turn.premultiply(TQ.setFromAxisAngle(sleepN.copy(c.spin).normalize(),c.spin.length()*h/(c.I*(1-c.collapse)**2))).normalize();
    c.age+=h*Math.sqrt(G*c.m/(c.r**3));
    if(safe&&c.n>=SLEEP.min&&c.m>SLEEP.moonMass){
      const R=Math.cbrt(c.volume),limit=.4*c.m*Math.sqrt(G*c.m*R);
      if(c.spin.length()<limit&&(!host||c.v.distanceToSquared(host.vel)*c.p.distanceTo(host.pos)<2*G*host.m)){
        c.collapse=(1-Math.min(1,R/c.r))*sstep(.3,1,c.age/SLEEP.collapse);
        if(c.age>SLEEP.collapse)formMoon(c,host);
      }
    }
  }
}
// Candidate buckets only. Check actual distance, relative speed, mutual
// binding and external tidal gradient before assigning an aggregate.
function pgxGather(){
  const start=performance.now(),a=pgxCoal,N=nd+FRG.used;
  if(N<SLEEP.min||CL.size>=SLEEP.maxGroups)return;
  for(let level=0;level<5;level++){
    const width=PGSC.auPerEarth*.012*4**level;
    a.head.fill(-1);
    for(let j=0;j<N;j++){
      const f=j<nd?pgxDust:FRG,i=j<nd?j:j-nd,k=3*i;
      if(f.state[i]!==CELL.ACTIVE||f.belt[i]||f.seeded[i]||f.age[i]<f.grace[i])continue;
      const key=pgxKey(Math.round(f.p[k]/width),Math.round(f.p[k+1]/width),Math.round(f.p[k+2]/width),level);
      a.next[j]=a.head[key];a.head[key]=j;
    }
    for(let key=0;key<a.head.length;key++){
      const seed=a.head[key];if(seed<0||a.next[seed]<0)continue;
      const sf=seed<nd?pgxDust:FRG,si=seed<nd?seed:seed-nd;
      const p=a.p,v=a.v;pgxPos.fromArray(sf.p,3*si);pgxVel.fromArray(sf.v,3*si);
      p.setScalar(0);v.setScalar(0);
      let count=0,m=0;
      for(let j=seed;j>=0;j=a.next[j]){
        const f=j<nd?pgxDust:FRG,i=j<nd?j:j-nd,k=i*3;
        const d=pgxP.fromArray(f.p,k).distanceTo(pgxPos);
        if(d>width||pgxV.fromArray(f.v,k).distanceToSquared(pgxVel)*d>8*G*(f.m[i]+sf.m[si]))continue;
        p.addScaledVector(pgxP,f.m[i]);v.addScaledVector(pgxV,f.m[i]);m+=f.m[i];a.ids[count++]=j;
      }
      if(count<SLEEP.min)continue;
      p.divideScalar(m);v.divideScalar(m);
      let r=0,K=0,msq=0;
      for(let z=0;z<count;z++){
        const j=a.ids[z],f=j<nd?pgxDust:FRG,i=j<nd?j:j-nd,k=i*3;
        r=Math.max(r,pgxP.fromArray(f.p,k).distanceTo(p)+f.r[i]);
        K+=.5*f.m[i]*pgxV.fromArray(f.v,k).distanceToSquared(v);msq+=f.m[i]**2;
      }
      // All separations are <=2r. This is a conservative lower bound on |U|.
      if(K>=SLEEP.calm*G*(m*m-msq)/(4*r))continue;
      let safe=true;
      for(let j=0;j<B.length;j++){
        const b=B[j];
        if(p.distanceTo(b.pos)*Math.cbrt(m/(3*b.m))<r){safe=false;break}
      }
      if(!safe)continue;
      const c=mkCl(p,v,r);
      for(let z=0;z<count;z++){
        const j=a.ids[z];bindClump(c,j<nd?pgxDust:FRG,j<nd?j:j-nd);
      }
      refitClump(c);pgx.stats.hash+=performance.now()-start;return c;
    }
  }
}
function sleepRingMember(f,i,b){
  const k=i*3,r=b.pgxRing;
  sleepP.fromArray(f.p,k).sub(b.pos).toArray(f.local,k);
  sleepV.fromArray(f.v,k).sub(b.vel).toArray(f.relative,k);
  f.owner[i]=b;f.state[i]=CELL.RING;f.epoch[i]=r.epoch;r.sleeping++;r.boundMass+=f.m[i];
}
function wakeRingMember(f,i){
  const r=f.owner[i]?.pgxRing;
  if(f.state[i]===CELL.RING){
    resolveMember(f,i);
    if(r){r.sleeping--;r.boundMass-=f.m[i];r.wakes++;r.awake=true}
  }
  f.fromRing[i]=1;f.state[i]=CELL.ACTIVE;f.seeded[i]=0;f.owner[i]=null;f.bin[i]=-1;f.age[i]=0;f.orbit[i]=f.arc[i]=0;
  particleVersion++;
}
function advanceRingEpoch(h){
  for(let j=0;j<RNG.list.length;j++){
    const r=RNG.list[j];r.sweepTime+=h;r.epoch+=h;
  }
}
function ringThreats(h){
  let threat=false;
  for(let z=0;z<RNG.list.length;z++){
    const r=RNG.list[z],b=r.b,outer=r.outer*b.vr;
    for(let j=0;j<B.length;j++){
      const o=B[j];if(o===b||o.rail)continue;
      const d=o.pos.distanceTo(b.pos),gap=Math.max(o.vr,d-outer-h*o.vel.distanceTo(b.vel));
      if(gap>o.vr&&o.m/b.m*(outer/gap)**3<SLEEP.tidal)continue;
      threat=true;if(!h)continue;
      for(let t=0;t<2;t++){
        const f=packetPools[t];
        for(let i=0;i<f.count;i++)if(f.owner[i]===b&&f.state[i]===CELL.RING){
          resolveMember(f,i);
          const k=3*i,p=sleepP.fromArray(f.p,k),v=sleepV.fromArray(f.v,k).sub(o.vel);
          const rel=sleepD.subVectors(p,o.pos),u=pgClamp(-rel.dot(v)/(v.lengthSq()||1),0,h);
          const miss=rel.addScaledVector(v,u).length(),a=p.distanceTo(b.pos);
          if(miss>o.vr+f.r[i]&&o.m/b.m*(a/miss)**3<SLEEP.tidal)continue;
          wakeRingMember(f,i);
        }
      }
    }
  }
  return threat;
}
function ringStress(r){
  if(!r.sleeping||r.maxKick<SLEEP.ringKick&&!r.nRes)return;
  for(let t=0;t<2;t++){
    const f=packetPools[t];
    for(let i=0;i<f.count;i++)if(f.owner[i]===r.b&&f.state[i]===CELL.RING){
      const k=i*3,a=sleepP.fromArray(f.local,k).length()/r.b.vr;
      let resonant=false;
      for(let j=0;j<r.nRes;j++){
        const z=6*j;
        if(r.res[z+2]>.93&&Math.abs(a-r.res[z])<.12*r.res[z+1]){resonant=true;break}
      }
      if(!resonant&&r.maxKick<SLEEP.ringKick)continue;
      resolveMember(f,i);sleepP.fromArray(f.p,k).sub(r.b.pos);
      const az=Math.atan2(sleepP.dot(r.y),sleepP.dot(r.x)),
        row=pgClamp(Math.floor((a-1)*RING.radial/RING.span),0,RING.radial-1),
        col=Math.floor((az/pgTau+.5)*RING.sectors)%RING.sectors;
      if(r.field[(row*RING.sectors+col)*3+1]>SLEEP.ringKick||resonant&&Math.cos(az-r.phase)>.98)wakeRingMember(f,i);
    }
  }
}
// Stackless tree over a single snapshot. Never retain body references or
// bounds across a drift, transfer, velocity edit or change of topology.
const packetTree={nodes:[],order:[],count:0,tests:0,buildMs:0,epoch:0};
function packetNode(lo,hi,sort){
  const tree=packetTree,index=tree.count++,order=tree.order;
  const q=tree.nodes[index]??={};
  let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity,m=0,v=0;
  for(let i=lo;i<hi;i++){
    const b=B[order[i]],p=b.pos;
    x=Math.min(x,p.x);y=Math.min(y,p.y);z=Math.min(z,p.z);
    X=Math.max(X,p.x);Y=Math.max(Y,p.y);Z=Math.max(Z,p.z);
    v=Math.max(v,b.vel.lengthSq());m=Math.max(m,b.m);
  }
  q.x=x;q.y=y;q.z=z;q.X=X;q.Y=Y;q.Z=Z;q.mu=G*m;q.v=v;q.lo=lo;q.hi=hi;
  if(hi-lo>4){
    if(sort){
      const axis=X-x>=Y-y&&X-x>=Z-z?'x':Y-y>=Z-z?'y':'z';
      const sorted=order.slice(lo,hi).sort((a,b)=>B[a].pos[axis]-B[b].pos[axis]||a-b);
      for(let i=lo;i<hi;i++)order[i]=sorted[i-lo];
    }
    const mid=(lo+hi)>>1;
    packetNode(lo,mid,sort);packetNode(mid,hi,sort);
  }
  q.end=tree.count;
}
function packetBound(p,v,limit,clump){
  const tree=packetTree,factor=clump?.08:.09,v2=v.lengthSq();
  // The slot permutation is only a locality hint. Always refit all
  // bounds on the first eligible query, even when reusing the order.
  if(!tree.count){
    const t=performance.now(),sort=!(tree.epoch++%32)||tree.order.length!==B.length;
    if(sort){
      tree.order.length=B.length;
      for(let i=0;i<B.length;i++)tree.order[i]=i;
    }
    packetNode(0,B.length,sort);tree.buildMs=performance.now()-t;
  }
  for(let i=0;i<tree.count;){
    const q=tree.nodes[i++];
    // Largest axial gap <= distance, ignoring radius can only shorten it.
    // |v-u|² <= 2(|v|²+|u|²). Inflate both time thresholds. At numerical
    // extremes fall through to the original Float64 operations.
    const d=Math.max(q.x-p.x,p.x-q.X,q.y-p.y,p.y-q.Y,q.z-p.z,p.z-q.Z);
    if(d>1e-90&&d<1e90&&limit>1e-90&&limit<1e90){
      const l2=limit*limit*1.000000000001;
      if(d*d*d>l2/(factor*factor)*q.mu&&d*d>l2/(.22*.22)*(2*(v2+q.v)+1e-32)){
        i=q.end;continue;
      }
    }
    if(i!==q.end)continue;
    tree.tests+=q.hi-q.lo;
    for(let k=q.lo;k<q.hi;k++){
      const b=B[tree.order[k]],r=Math.max(b.vr,p.distanceTo(b.pos));
      limit=Math.min(limit,factor*Math.sqrt((clump?r**3:r*r*r)/(G*b.m)),.22*r/Math.max(1e-16,v.distanceTo(b.vel)));
    }
  }
  return limit;
}
function packetTimeLimit(){
  const tree=packetTree,indexed=B.length>=24&&(nd+FRG.used+CL.size)>=96;
  tree.count=tree.tests=tree.buildMs=0;

  let limit=Infinity;
  if(CL.size)for(const c of CL.values()){
    const m=Math.max(1e-32,c.m);
    limit=Math.min(limit,.18*Math.sqrt(c.r**3/(G*m)));
    if(indexed){limit=packetBound(c.p,c.v,limit,true);continue}
    for(let i=0;i<B.length;i++){
      const b=B[i],d=Math.max(b.vr,c.p.distanceTo(b.pos));
      limit=Math.min(limit,.08*Math.sqrt(d**3/(G*b.m)),.22*d/Math.max(1e-16,c.v.distanceTo(b.vel)));
    }
  }
  for(let t=0;t<2;t++){
    const f=packetPools[t];
    for(let i=0;i<f.count;i++){
      if(f.state[i]!==CELL.ACTIVE||f.belt[i])continue;
      const k=i*3,p=sleepP.fromArray(f.p,k),v=sleepV.fromArray(f.v,k);
      if(indexed){limit=packetBound(p,v,limit,false);continue}
      for(let j=0;j<B.length;j++){
        const b=B[j],d=Math.max(b.vr,p.distanceTo(b.pos)),speed=v.distanceTo(b.vel);
        limit=Math.min(limit,.09*Math.sqrt(d*d*d/(G*b.m)),.22*d/Math.max(1e-16,speed));
      }
    }
  }
  return limit;
}

// A sleeping annulus travels with its host. Include it in external kicks.
// During a perturbation its finite set of samples is no longer axisymmetric.
// Account for the change of their first moment in the host recoil.
function movingMass(b){return b.m+(b.pgxRing?.boundMass||0)}
const ringX0=V3(),ringX1=V3(),ringU0=V3(),ringU1=V3(),ringMoment=V3();
function ringRecoil(r,h){
  const b=r.b;
  if(!r.sleeping||r.preset&&!r.awake&&!b.shell.active&&!r.breach&&!r.wakes)return;
  ringX0.setScalar(0);ringX1.setScalar(0);ringU0.setScalar(0);ringU1.setScalar(0);
  for(let t=0;t<2;t++){
    const f=packetPools[t];
    for(let i=0;i<f.count;i++){
      if(f.state[i]!==CELL.RING||f.owner[i]!==b)continue;
      const k=i*3,dt=r.epoch-h-f.epoch[i];
      sleepP.fromArray(f.local,k);sleepV.fromArray(f.relative,k);
      if(dt>0)keplerDrift(sleepP,sleepV,G*b.m,dt);
      ringX0.addScaledVector(sleepP,f.m[i]);ringU0.addScaledVector(sleepV,f.m[i]);
      keplerDrift(sleepP,sleepV,G*b.m,h);
      ringX1.addScaledVector(sleepP,f.m[i]);ringU1.addScaledVector(sleepV,f.m[i]);
      sleepP.toArray(f.local,k);sleepV.toArray(f.relative,k);f.epoch[i]=r.epoch;
    }
  }
  const inv=1/movingMass(b),L=pgx.spin(b);
  L.addScaledVector(ringMoment.crossVectors(ringX1,ringU1),inv);
  L.addScaledVector(ringMoment.crossVectors(ringX0,ringU0),-inv);
  b.pos.addScaledVector(ringX0.addScaledVector(ringU0,h).sub(ringX1),inv);
  b.vel.addScaledVector(ringU0.sub(ringU1),inv);
}
