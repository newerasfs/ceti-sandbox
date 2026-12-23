// Neighbour exchange for free, captured and returning material. Positions use
// scene lengths, masses use solar masses. Material limits below use SI.
const streamHash={
  head:new Int32Array(16384),next:new Int32Array(MAXD+FRG.n),ids:new Int32Array(MAXD+FRG.n),
  seen:new Int32Array(MAXD+FRG.n),turn:0,
  x:V3(),y:V3(),normal:V3(),dv:V3(),impulse:V3(),spin:V3(),tmp:V3()
};
function abrade(f,i,specific,n,sign){
  const k=3*i,r=f.r[i],m=f.m[i],type=f.type[i],unit=PGSC.kmPerSec*1000;
  const scale=FRACTURE.abrasionSpeed**2+G*m/r*unit**2;
  const damage=specific/(scale*FR*MAT.strength[type]*FRACTURE.rockStrength);
  if(!(damage>.035)||r<FRACTURE.minShardRadius)return;
  f.wear[i]=Math.min(1,f.wear[i]+FRACTURE.abrasion*Math.sqrt(damage));
  if(f.wear[i]<.025||f.dust&&f.size[i]<.55||!room(1))return;
  const j=nd,u=3*j,part=Math.min(damage>1?.33:.1,f.wear[i]);
  // The split is collinear in the centre-of-mass frame. It consumes 8%
  // of dissipated energy at most. No extra orbital angular momentum.
  const dv=sign*Math.sqrt(.16*specific/(part*(1-part)))/unit;
  const p=streamHash.x.fromArray(f.p,k),v=streamHash.y.fromArray(f.v,k);
  ember(p.addScaledVector(n,sign*.55*r*(1-part)),v.addScaledVector(n,dv*(1-part)),f.T[i],m*part,0);
  p.addScaledVector(n,-sign*.55*r).toArray(f.p,k);v.addScaledVector(n,-dv).toArray(f.v,k);
  const d=pgxDust;
  inheritPacket(d,j,f,i);d.source[j]=f.source[i];d.size[j]=Math.min(.5,f.size[i]*.32);
  d.r[j]=r*Math.cbrt(part);f.r[i]=r*Math.cbrt(1-part);f.m[i]=m*(1-part);
  for(let a=0;a<3;a++){
    d.cm[u+a]=f.cm[k+a];d.L[u+a]=f.L[k+a]*part;f.L[k+a]*=1-part;
  }
  d.grace[j]=Math.min(.0001,r/Math.max(1e-8,Math.abs(dv)));
  f.wear[i]=0;pgx.stats.secondary++;
}
function streamContact(f,i,g,j,h){
  const t=streamHash,k=3*i,l=3*j,R=f.r[i]+g.r[j];
  const n=t.normal.fromArray(g.p,l).sub(t.tmp.fromArray(f.p,k)),d2=n.lengthSq();
  if(d2>=6.25*R*R||d2<1e-32)return;
  const a=f.m[i],b=g.m[j],M=a+b,d=Math.sqrt(d2);
  n.multiplyScalar(1/d);
  const v=t.dv.fromArray(g.v,l).sub(t.tmp.fromArray(f.v,k)),vn=v.dot(n);
  if(d>R){
    // Softened mutual attraction with compact support.
    const u=Math.min(.09*Math.sqrt(2*G*M/R)/M,G*h/(d2+.25*R*R))*(1-sstep(1.5,2.5,d/R));
    t.tmp.fromArray(f.v,k).addScaledVector(n,b*u).toArray(f.v,k);
    t.tmp.fromArray(g.v,l).addScaledVector(n,-a*u).toArray(g.v,l);
    if(d>1.55*R||vn>=0)return;
  }else if(vn>=0)return;
  const ti=f.type[i],tj=g.type[j],hot=f.T[i]>MAT.melt[ti]||g.T[j]>MAT.melt[tj];
  const bounce=hot?.04:Math.sqrt(MAT.bounce[ti]*MAT.bounce[tj]);
  const friction=hot?.7:.5*(MAT.friction[ti]+MAT.friction[tj]);
  const w=d<=R?1:(1-sstep(1,1.55,d/R))*(1-Math.exp(-h*v.length()/R));
  const dv=t.impulse.copy(v).multiplyScalar(-friction).addScaledVector(n,(friction-1-bounce)*vn).multiplyScalar(w);
  const loss=Math.max(0,-v.dot(dv)-.5*dv.lengthSq())*a*b/M*(PGSC.kmPerSec*1000)**2;
  t.tmp.fromArray(f.v,k).addScaledVector(dv,-b/M).toArray(f.v,k);
  t.tmp.fromArray(g.v,l).addScaledVector(dv,a/M).toArray(g.v,l);
  t.spin.crossVectors(n,dv).multiplyScalar(-.5*d*a*b/M);
  t.tmp.fromArray(f.L,k).add(t.spin).toArray(f.L,k);
  t.tmp.fromArray(g.L,l).add(t.spin).toArray(g.L,l);
  const ei=.5*loss/a,ej=.5*loss/b;
  f.T[i]=Math.min(TMAX,f.T[i]+.92*ei/MAT.cp[ti]);
  g.T[j]=Math.min(TMAX,g.T[j]+.92*ej/MAT.cp[tj]);
  pgx.stats.contactHeatJ+=pgx.kg(loss)*.92;pgx.stats.abrasions++;
  abrade(f,i,ei,n,-1);abrade(g,j,ej,n,1);
}
function streamPairs(h){
  const t=streamHash;let count=0,width=0;
  for(const f of packetPools)for(let i=0;i<f.count;i++){
    if(f.state[i]!==CELL.ACTIVE||!f.origin[i]||f.seeded[i]||f.belt[i]||f.age[i]<f.grace[i])continue;
    t.ids[count++]=i+(f.dust?0:MAXD);width=Math.max(width,3.1*f.r[i]);
  }
  if(count<2||!(width>0))return;
  t.head.fill(-1);t.seen.fill(-1);
  let budget=FRACTURE.contactBudget>>(simClock.pressure>=2?1:0);
  const offset=t.turn%count;
  t.turn+=Math.max(1,count>>3);
  for(let a=0;a<count;a++){
    const id=t.ids[(a+offset)%count],f=id<MAXD?pgxDust:FRG,i=id%MAXD,k=3*i;
    const x=Math.floor(f.p[k]/width),y=Math.floor(f.p[k+1]/width),z=Math.floor(f.p[k+2]/width);
    for(let X=x-1;X<=x+1;X++)for(let Y=y-1;Y<=y+1;Y++)for(let Z=z-1;Z<=z+1;Z++){
      const key=streamKey(X,Y,Z);
      for(let j=t.head[key];j>=0;j=t.next[j]){
        if(t.seen[j]===id)continue;t.seen[j]=id;
        streamContact(f,i,j<MAXD?pgxDust:FRG,j%MAXD,h);
        if(!--budget)return;
      }
    }
    const key=streamKey(x,y,z);t.next[id]=t.head[key];t.head[key]=id;
  }
}
function streamKey(x,y,z){
  return (Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&16383;
}

// A ring descriptor is a late optical LOD. It can only observe an existing
// population after sustained bound travel and angular phase mixing.
const orbitalSamples=new Map(),sampleR=V3(),sampleV=V3(),sampleL=V3();
function orbitRate(b,p,v){
  const x=sampleR.copy(p).sub(b.pos),d=x.length(),R=b.vr,mu=G*b.m;
  if(d<1.035*R||d>5*R)return 0;
  const u=sampleV.copy(v).sub(b.vel),inverse=2/d-u.lengthSq()/mu;
  if(inverse<=0)return 0;
  const a=1/inverse,L=sampleL.crossVectors(x,u),e=Math.sqrt(Math.max(0,1-L.lengthSq()*inverse/mu));
  if(a*(1-e)<1.02*R||a*(1+e)>5*R||e>.63)return 0;
  return L.length()/(d*d);
}
// Contiguous ranges retain the original first-matching host, even for
// intersecting supports. Refit after the final kick and ring recoil.
const hostNodes=[];
function refitHosts(){
  const n=B.length;
  for(let j=0;j<n;j+=8){
    const q=hostNodes[j>>3]??={};
    q.x=q.y=q.z=Infinity;q.X=q.Y=q.Z=-Infinity;
    for(let k=j;k<Math.min(n,j+8);k++){
      const b=B[k];if(b.star||b.pgxBreak)continue;
      const p=b.pos,r=b.vr>1e150?Infinity:Math.max(1e-150,5.00000000001*b.vr);
      q.x=Math.min(q.x,p.x-r);q.X=Math.max(q.X,p.x+r);
      q.y=Math.min(q.y,p.y-r);q.Y=Math.max(q.Y,p.y+r);
      q.z=Math.min(q.z,p.z-r);q.Z=Math.max(q.Z,p.z+r);
    }
  }
}
function sampleOrbits(h){
  const indexed=B.length>=24&&nd+FRG.used>=96;
  let fitted=false;
  orbitalSamples.clear();
  if(!B.length)return;
  for(const f of packetPools)for(let i=0;i<f.count;i++){
    if(!f.origin[i]||f.belt[i]||f.seeded[i]||f.state[i]!==CELL.ACTIVE||f.age[i]<f.grace[i])continue;
    const p=pgxPos.fromArray(f.p,3*i),v=pgxVel.fromArray(f.v,3*i);
    let b=f.owner[i],w=0;
    if(b){
      if(b.pgxRing?.preset)continue;
      if(b.pgxRing&&!b.pgxBreak&&orbitRate(b,p,v)>0)continue;
      f.owner[i]=null;f.bin[i]=-1;f.orbit[i]=f.arc[i]=0;
    }
    if(indexed&&!fitted){refitHosts();fitted=true}
    for(let j=0;j<B.length;j++){
      if(indexed&&!(j&7)){
        const q=hostNodes[j>>3];
        if(p.x<q.x||p.x>q.X||p.y<q.y||p.y>q.Y||p.z<q.z||p.z>q.Z){j+=7;continue}
      }
      b=B[j];if(b.star||b.pgxBreak||p.distanceToSquared(b.pos)>25*b.vr*b.vr)continue;
      w=orbitRate(b,p,v);if(w>0)break;
    }
    if(!w){f.orbit[i]=f.arc[i]=0;continue}
    if(f.orbit[i]!==b.shell.id){f.orbit[i]=b.shell.id;f.arc[i]=0}
    f.arc[i]+=Math.min(.2,w*h);
    if(f.arc[i]<FRACTURE.orbitArc)continue;
    if(b.pgxRing){
      if(sampleL.normalize().dot(b.pgxRing.axis)>.86){
        f.owner[i]=b;b.pgxRing.awake=true;
      }
      continue;
    }
    let q=orbitalSamples.get(b);
    if(!q){
      q=b.shell.survey??={axis:V3(),x:V3(),y:V3(),moment:V3()};
      pgxRingBasis(q,sampleL);q.moment.setScalar(0);q.mask=q.n=0;orbitalSamples.set(b,q);
    }
    if(sampleL.dot(q.axis)<.86*sampleL.length())continue;
    q.n++;q.moment.addScaledVector(sampleL,f.m[i]);
    q.mask|=1<<(Math.floor(12*(.5+Math.atan2(sampleR.dot(q.y),sampleR.dot(q.x))/pgTau))%12);
  }
  for(const [b,q] of orbitalSamples){
    if(q.n<FRACTURE.orbitCount)continue;
    let bins=0;for(let bits=q.mask;bits;bits&=bits-1)bins++;
    if(bins<FRACTURE.orbitSpan||!q.moment.lengthSq())continue;
    const r=pgxRing(b,q.moment.normalize(),'capture');
    r.awake=true;
    for(const f of packetPools)for(let i=0;i<f.count;i++){
      if(f.state[i]!==CELL.ACTIVE||f.orbit[i]!==b.shell.id||f.arc[i]<FRACTURE.orbitArc)continue;
      if(orbitRate(b,pgxPos.fromArray(f.p,3*i),pgxVel.fromArray(f.v,3*i))&&sampleL.normalize().dot(r.axis)>.86)
        f.owner[i]=b;
    }
  }
}
