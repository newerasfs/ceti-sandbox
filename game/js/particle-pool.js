/*P:6C*/ // Companion fields use exactly the swap-delete indices of debris.js.
let particleVersion=0;
function pgxPool(n,dust){
  return {n,dust,used:0,
    fromRing:new Uint8Array(n),state:new Uint8Array(n),type:new Uint8Array(n),origin:new Uint32Array(n),parcel:new Int32Array(n),
    rgb:new Float32Array(n*3),belt:new Uint8Array(n),group:dust?DK:new Int32Array(n).fill(-1),
    local:dust?DQ:new Float64Array(3*n),relative:new Float64Array(3*n),epoch:new Float64Array(n),
    grace:new Float64Array(n),orbit:new Uint32Array(n),arc:new Float32Array(n),wear:new Float32Array(n),get count(){return dust?nd:this.used},
    p:dust?DP:new Float64Array(3*n),v:dust?DV:new Float64Array(3*n),
    m:dust?DM:new Float64Array(n),T:dust?DT:new Float64Array(n),
    L:new Float64Array(3*n),r:new Float64Array(n),
    cm:new Float64Array(3*n),age:new Float64Array(n),id:new Float64Array(n),
    owner:Array(n).fill(null),source:Array(n).fill(null),bin:new Int32Array(n),size:new Float32Array(n),seeded:new Uint8Array(n)};
}
const pgxDust=pgxPool(MAXD,true),FRG=pgxPool(Math.max(1,FRACTURE.maxFragments|0),false),
  pgxP=V3(),pgxV=V3(),pgxL=V3(),pgxN=V3(),pgxD=V3(),pgxU=V3(),pgxW=V3();
let pgxId=0;
const pgxFusePos=V3(),pgxFuseVel=V3();
function resetPacket(f,i){
  f.orbit[i]=f.arc[i]=f.wear[i]=0;f.fromRing[i]=f.type[i]=f.origin[i]=f.belt[i]=f.epoch[i]=0;f.parcel[i]=-1;f.state[i]=CELL.ACTIVE;f.group[i]=-1;
  particleVersion++;
}
function inheritPacket(f,i,src,j){
  f.fromRing[i]=src.fromRing[j];f.type[i]=src.type[j];f.origin[i]=src.origin[j];f.parcel[i]=src.parcel[j];
  for(let d=0;d<3;d++)f.rgb[3*i+d]=src.rgb[3*j+d];
}
function pgxInitDust(i){
  const f=pgxDust,k=3*i;
  resetPacket(f,i);f.grace[i]=0;f.owner[i]=f.source[i]=null;f.seeded[i]=0;f.age[i]=0;f.id[i]=++pgxId;f.size[i]=rnd(.4,1.6);
  f.cm[k]=.68;f.cm[k+1]=.3;f.cm[k+2]=.02;f.L.fill(0,k,k+3);
  f.r[i]=PGSC.auPerEarth*Math.cbrt(DM[i]/3e-6);f.bin[i]=-1;
}
function pgxSwap(f,i,l){
  particleVersion++;
  if(i!==l){
    const a=3*i,z=3*l;
    inheritPacket(f,i,f,l);
    f.state[i]=f.state[l];f.group[i]=f.group[l];f.epoch[i]=f.epoch[l];f.belt[i]=f.belt[l];
    f.relative.copyWithin(a,z,z+3);f.local.copyWithin(a,z,z+3);
    f.L.copyWithin(a,z,z+3);f.cm.copyWithin(a,z,z+3);
    f.grace[i]=f.grace[l];f.orbit[i]=f.orbit[l];f.arc[i]=f.arc[l];f.wear[i]=f.wear[l];
    f.age[i]=f.age[l];f.id[i]=f.id[l];f.owner[i]=f.owner[l];f.source[i]=f.source[l];
    f.seeded[i]=f.seeded[l];f.bin[i]=f.bin[l];f.r[i]=f.r[l];f.size[i]=f.size[l];
    if(!f.dust){
      f.p.copyWithin(a,z,z+3);f.v.copyWithin(a,z,z+3);f.T[i]=f.T[l];f.m[i]=f.m[l];
    }
  }
  f.source[l]=f.owner[l]=null;
}
function pgxDelete(f,i){
  if(f.dust)delD(i);
  else{
    const j=--f.used;
    for(let s=0;s<NTR;s++)if(TX[s]===i+MAXD)TX[s]=-1;else if(TX[s]===j+MAXD)TX[s]=i+MAXD;
    pgxSwap(f,i,j);
  }
}
// At capacity aggregate a packet into a nearby existing one. Preserve internal L.
function pgxFuse(f,p,v,m,t,c,l,owner,target=-1,r=PGSC.auPerEarth*Math.cbrt(m/3e-6),src=null,index=0){
  if(p===pgxD)p=pgxFusePos.copy(p);
  if(v===pgxU)v=pgxFuseVel.copy(v);
  let j=target,best=Infinity;
  if(j<0)for(let i=0;i<f.count;i++){
    if(f.state[i]!==CELL.ACTIVE)continue;
    const d=pgxD.fromArray(f.p,i*3).distanceToSquared(p)+(owner===f.owner[i]?0:1);
    if(d<best){j=i;best=d}
  }
  if(j<0){
    j=0;
    if(f.state[j]===CELL.CLUMP)wakeClumpMember(f,j);
    if(f.state[j]===CELL.RING)wakeRingMember(f,j);
  }
  const a=3*j,W=f.m[j]+m,k=m/W;
  pgxD.fromArray(f.p,a);pgxU.fromArray(f.v,a);
  pgxW.fromArray(f.L,a).addScaledVector(pgxCross.crossVectors(pgxDr.copy(p).sub(pgxD),pgxDv.copy(v).sub(pgxU)),f.m[j]*k);
  if(l)pgxW.add(l);
  pgxW.toArray(f.L,a);pgxD.lerp(p,k).toArray(f.p,a);pgxU.lerp(v,k).toArray(f.v,a);
  if(src){
    for(let d=0;d<3;d++)f.rgb[a+d]+=(src.rgb[index*3+d]-f.rgb[a+d])*k;
    if(k>.5||!f.origin[j]){
      f.origin[j]=src.provenance?src.provenance[index]:src.origin[index];
      f.type[j]=src.type[index];f.parcel[j]=src.parcel?src.parcel[index]:index;
    }
  }
  f.T[j]+=(t-f.T[j])*k;f.m[j]=W;
  for(let h=0;h<3;h++)f.cm[a+h]+=(c[h]-f.cm[a+h])*k;
  f.r[j]=Math.cbrt(f.r[j]**3+r**3);
  if(target<0){
    f.id[j]=++pgxId;f.arc[j]=f.orbit[j]=0;f.owner[j]=null;f.bin[j]=-1;
    f.age[j]=0;particleVersion++;
  }
  if(p===pgxFusePos)pgxD.copy(p);
  if(v===pgxFuseVel)pgxU.copy(v);
}
function pgxPacket(b,p,v,m,t,c,rock,owner,per,L,r=b.vr*Math.cbrt(m/b.m),grid=null,cell=0){
  const f=rock&&FRG.used<FRG.n?FRG:pgxDust;
  const i=f.count,k=i*3;
  if(i>=f.n||f.dust&&nde>=EVN){
    if(FRG.used<FRG.n)return pgxPacket(b,p,v,m,t,c,true,owner,per,L,r,grid,cell);
    return pgxFuse(FRG,p,v,m,t,c,L,owner,-1,r,grid,cell);
  }
  if(f.dust)ember(p,v,t,m,per);
  else{
    resetPacket(f,i);f.used++;f.seeded[i]=0;p.toArray(f.p,k);v.toArray(f.v,k);f.m[i]=m;f.T[i]=t;f.age[i]=0;f.id[i]=++pgxId;
    f.r[i]=r;f.size[i]=2.4;f.bin[i]=-1;
    if(per&&i%3===0)tracer(i+MAXD,per);
  }
  f.r[i]=r;
  if(grid){
    f.origin[i]=grid.provenance[cell];f.parcel[i]=cell;f.type[i]=grid.type[cell];
    for(let d=0;d<3;d++)f.rgb[k+d]=grid.rgb[cell*3+d];
  }
  if(L)L.toArray(f.L,k);else f.L.fill(0,k,k+3);
  f.owner[i]=owner;f.source[i]=b;f.cm.set(c,k);
  f.grace[i]=.36*(b?.shell?.tau||b.vr/pgx.escape(b));
  if(owner?.pgxRing)owner.pgxRing.awake=true;
  return i;
}
