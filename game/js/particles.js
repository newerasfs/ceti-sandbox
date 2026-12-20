// Body field, conservative return and transport for both particle bins.
const pgxSpace={head:new Int32Array(4096),next:new Int32Array(8192),body:Array(8192),
  giants:[],n:0,levels:0,small:.008,large:.08},
  pgxAcc=new Float64Array(3),pgxHit=V3(),pgxVel=V3(),pgxPos=V3(),pgxLocal=V3();
let pgxAbsorb=null;
function pgxKey(x,y,z,l){return (Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791)^l)&4095}
function pgxIndex(){
  const s=pgxSpace;s.head.fill(-1);const old=s.n;s.n=s.levels=0;s.giants.length=0;
  for(let i=0;i<B.length;i++){
    const b=B[i],p=b.pos,reach=b.vr*6;
    b.pgxVisit=0;
    if(b.star||B.length<6||reach>s.large||s.n+27>s.next.length){s.giants.push(b);continue}
    const l=reach>s.small?1:0,d=l?s.large:s.small;s.levels|=1<<l;
    b.pgxIndex=i;b.pgxVisit=0;
    for(let x=Math.floor((p.x-reach)/d);x<=Math.floor((p.x+reach)/d);x++)
      for(let y=Math.floor((p.y-reach)/d);y<=Math.floor((p.y+reach)/d);y++)
        for(let z=Math.floor((p.z-reach)/d);z<=Math.floor((p.z+reach)/d);z++){
          const k=pgxKey(x,y,z,l),j=s.n++;
          s.body[j]=b;s.next[j]=s.head[k];s.head[k]=j;
        }
  }
  if(old>s.n)s.body.fill(null,s.n,old);
}
function pgxAttract(b,x,y,z,f,i,h){
  if(b.rail&&f.seeded?.[i]&&f.owner[i]===b.rail.host)return;
  // Newly liberated clumps inside a tidal lobe are still pressure supported.
  // Fade the source coupling back in over a crossing time.
  const coupling=b===f.source[i]&&b.shell?.host&&b.shell.tidalTime>0?
    sstep(0,4*b.vr/pgx.escape(b),f.age[i]):1;
  const dx=b.pos.x-x,dy=b.pos.y-y,dz=b.pos.z-z,r2=dx*dx+dy*dy+dz*dz,
    rad=b.vr+(f.dust?0:Math.min(f.r[i]*.5,b.vr*.25));
  if(coupling>.25&&f.age[i]>=f.grace[i]&&r2<rad*rad*1.12){
    pgxHit.set(-dx,-dy,-dz).normalize();
    const ground=b.pg?pgGroundR(b,loc(b,pgxHit,pgxLocal)):b.vr;
    if(r2<(ground+rad-b.vr)**2&&!(b===f.source[i]&&(b.pgxBreak||f.age[i]<.24*b.vr/pgx.escape(b)))){
      pgxAbsorb=b;return;
    }
  }
  const q=Math.max(r2,b.vr*b.vr),a=coupling*G*b.m/(q*Math.sqrt(q));
  pgxAcc[0]+=dx*a;pgxAcc[1]+=dy*a;pgxAcc[2]+=dz*a;
  // Equal and opposite kick for material with a source or ring owner.
  if(f.source[i]||f.owner[i]||!f.dust||DE[i]||f.fromRing[i]){
    const w=a*h*f.m[i]/movingMass(b);
    b.vel.x-=dx*w;b.vel.y-=dy*w;b.vel.z-=dz*w;
  }
}
// Reduce a shower to at most one deposition per touched cell and substep.
// During ledger diagnostics execute each immediately to check every transaction.
function pgxQueueMicro(b,dir,m,v,T,c,k){
  if(pgx.dev)return pgxMicro(b,dir,m,v,T,c,k);
  const g=b.pg,i=pgSample(b,dir),j=i*6;
  if(!g.pgxDrops)g.pgxDrops={n:0,ids:new Uint16Array(g.n),a:new Float64Array(g.n*6)};
  const q=g.pgxDrops,a=q.a;
  if(!a[j])q.ids[q.n++]=i;
  a[j]+=m;a[j+1]+=m*v*v;a[j+2]+=m*T;
  for(let h=0;h<3;h++)a[j+3+h]+=m*c[k+h];
}
function pgxFlushMicro(b){
  const q=b.pg.pgxDrops,a=q.a;
  for(let j=0;j<q.n;j++){
    const i=q.ids[j],k=i*6,m=a[k];
    for(let z=3;z<6;z++)a[k+z]/=m;
    pgxMicro(b,pgDir(b,i,pgxLocal),m,Math.sqrt(a[k+1]/m),a[k+2]/m,a,k+3);
    a.fill(0,k,k+6);
  }
  q.n=0;
}
function pgxReturn(b,f,i){
  const k=3*i,m=f.m[i],M=b.m,g=b.pg,T=f.T[i],before=pgx.begin(),
    v=pgxVel.fromArray(f.v,k),p=pgxPos.fromArray(f.p,k),speed=v.distanceTo(b.vel);
  if(g){
    loc(b,pgxHit.copy(p).sub(b.pos).normalize(),pgxLocal);
    const scale=Math.cbrt(m/M)/g.topo.gap,u=speed/pgx.escape(b);
    if(scale*Math.sqrt(u)<.23)pgxQueueMicro(b,pgxLocal,m,speed,T,f.cm,k);
    else{
      const c=pgDeposit(b,pgxLocal,m,speed,T,0),w=pgClamp(m/M*g.n);
      for(let j=0;j<3;j++)g.cm[c*3+j]+=(f.cm[k+j]-g.cm[c*3+j])*w;
      _eO.r=g.topo.gap*Math.min(3,.8+scale);_eO.E=pgClamp(.08+w*u,.08,1.3);
      _eO.rs=.75*pgx.escape(b)/b.vr;pgSpot(b,pgxLocal,_eO);pgx.stats.crater++;
    }
  }else if(!b.star){
    b.T+=3000*m/(M+m);
    if(f.dust&&DE[i]&&b.hq){
      const n=pgxHit.copy(p).sub(b.pos).normalize(),key=(Math.round(n.x*2.5)+3)*49+(Math.round(n.y*2.5)+3)*7+Math.round(n.z*2.5)+3;
      let c=b.hq.get(key);if(!c)b.hq.set(key,c={x:0,y:0,z:0,e:0});
      c.x+=n.x;c.y+=n.y;c.z+=n.z;c.e+=12*m/(M+m);
    }
  }
  const volume=b.vr**3+f.r[i]**3;
  const ringImpact=f.fromRing[i]&&!b.star&&b!==f.source[i];
  if(!b.star){
    if(ringImpact){
      const axis=loc(b,pgxHit.copy(p).sub(b.pos).normalize(),pgxLocal);
      wakeShell(b,b.vr/pgx.escape(b));
      thermalPulse(b,axis,pgx.kg(m)*.38*(speed*PGSC.kmPerSec*1000)**2,.09);
      const cell=b.shell.cells[pgNearest(b.shell.t,axis)];
      cell.scar=Math.max(.12,cell.scar);b.shell.residual=true;
      pgx.stats.ringHits++;
    }
    addFallback(b,f,i,p,speed);
  }
  pgx.transfer(b,m,p,v,pgxL.fromArray(f.L,k));pgxDelete(f,i);
  if(!b.star){
    pgx.resize(b,Math.cbrt(volume)/PGSC.auPerEarth);
    if(m/M>1e-6)pgx.rotate(b);
    if(ringImpact&&speed>.24*pgx.escape(b))craterChips(b,pgxLocal,m,speed,.75,true);
  }
  pgx.stats.returned++;pgx.end('deposit',before);
}
function pgxAdvance(f,h){
  let limit=3e4*AU_SCENE**2;
  for(let i=0;i<B.length;i++)limit=Math.max(limit,9*B[i].pos.lengthSq());
  if(B.length===1){centralDrift(f,h,B[0],limit);return}
  for(let i=f.count-1;i>=0;i--)if(f.state[i]===CELL.ACTIVE)advancePacket(f,i,h,limit);
}
// Isolated systems need no neighbour hash. Split field evaluation from
// surface contact, which may change the central mass and position.
function centralDrift(f,h,b,limit){
  const pos=b.pos,vel=b.vel,states=f.state,p=f.p,v=f.v,age=f.age,m=f.m;
  const dust=f.dust,source=f.source,owner=f.owner;
  let mu=G*b.m,r=b.vr,inner=49*r*r,inv=1/movingMass(b);
  let ux=0,uy=0,uz=0;
  for(let i=f.count-1;i>=0;i--){
    if(states[i]!==CELL.ACTIVE)continue;
    const k=3*i,x=p[k],y=p[k+1],z=p[k+2],dx=pos.x-x,dy=pos.y-y,dz=pos.z-z,d2=dx*dx+dy*dy+dz*dz;
    if(d2<inner||owner[i]||d2>limit){
      vel.x+=ux;vel.y+=uy;vel.z+=uz;ux=uy=uz=0;
      advancePacket(f,i,h,limit);mu=G*b.m;r=b.vr;inner=49*r*r;inv=1/movingMass(b);continue;
    }
    const a=mu*h/(d2*Math.sqrt(d2));
    if(!dust||source[i]||DE[i]||f.fromRing[i]){
      const weight=a*m[i]*inv;
      ux-=dx*weight;uy-=dy*weight;uz-=dz*weight;
    }
    v[k]+=dx*a;v[k+1]+=dy*a;v[k+2]+=dz*a;
    p[k]+=v[k]*h;p[k+1]+=v[k+1]*h;p[k+2]+=v[k+2]*h;age[i]+=h;

  }
  vel.x+=ux;vel.y+=uy;vel.z+=uz;
}
function advancePacket(f,i,h,limit){
    const s=pgxSpace,k=3*i,p=f.p,v=f.v;
    const x=p[k],y=p[k+1],z=p[k+2],stamp=i+1+(f.dust?0:MAXD);
    pgxAcc[0]=pgxAcc[1]=pgxAcc[2]=0;pgxAbsorb=null;
    for(let j=0;j<s.giants.length&&!pgxAbsorb;j++){
      const b=s.giants[j];b.pgxVisit=stamp;pgxAttract(b,x,y,z,f,i,h);
    }
    for(let l=0;l<2&&!pgxAbsorb;l++)if(s.levels&(1<<l)){
      const d=l?s.large:s.small,key=pgxKey(Math.floor(x/d),Math.floor(y/d),Math.floor(z/d),l);
      for(let j=s.head[key];j>=0&&!pgxAbsorb;j=s.next[j]){
        const b=s.body[j];if(b.pgxVisit===stamp)continue;b.pgxVisit=stamp;
        pgxAttract(b,x,y,z,f,i,h);
      }
    }
    // A flier keeps feeling its source and orbital primary beyond the local hash.
    const host=f.owner[i]||f.source[i];
    if(host&&host.pgxVisit!==stamp&&!pgxAbsorb&&B.includes(host))pgxAttract(host,x,y,z,f,i,h);
    v[k]+=pgxAcc[0]*h;v[k+1]+=pgxAcc[1]*h;v[k+2]+=pgxAcc[2]*h;
    if(pgxAbsorb){pgxReturn(pgxAbsorb,f,i);return}
    // A shower contains mostly dust. Only unbound macroscopic packets
    // and solid fragments can open a gap. Never let a ring hit itself.
    if(!f.owner[i]&&!f.seeded[i]&&f.r[i]>=PGSC.auPerEarth*.006){
      for(let j=0;j<RNG.list.length;j++){
        const r=RNG.list[j];
        if(!r.stable||r.optical<.0001||f.r[i]<r.b.vr*.004||f.source[i]===r.b)continue;
        sweepRing(r,f.id[i],x,y,z,v[k],v[k+1],v[k+2],f.r[i],f.m[i],h);
      }
    }
    p[k]+=v[k]*h;p[k+1]+=v[k+1]*h;p[k+2]+=v[k+2]*h;f.age[i]+=h;
    if(f.dust&&f.belt[i]&&!f.owner[i]&&x*x+y*y+z*z>limit)pgxDelete(f,i);
}
function pgxParticles(h){
  if(!nd&&!FRG.used)return;
  particleVersion++;
  const start=performance.now();if(B.length!==1||pgxSpace.giants[0]!==B[0]||pgxSpace.giants.length!==1||pgxSpace.levels)pgxIndex();
  streamPairs(h);
  pgxAdvance(pgxDust,h);
  const mid=performance.now();pgxAdvance(FRG,h);
  for(let j=0;j<B.length;j++)if(B[j].pg?.pgxDrops?.n)pgxFlushMicro(B[j]);
  pgx.stats.particles+=mid-start;pgx.stats.chunks+=performance.now()-mid;
}
// Hierarchical hashes. Try compact groups first. Binding and tidal checks are
// evaluated on the actual coordinates, never inferred from hash equality.
const pgxCoal={head:new Int32Array(4096),next:new Int32Array(MAXD+FRG.n),
  ids:new Int32Array(MAXD+FRG.n),
  cm:new Float64Array(3),p:V3(),v:V3(),L:V3()};
