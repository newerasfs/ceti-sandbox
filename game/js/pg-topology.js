/* js/pg-topology.js — shared spherical convex hull and its dual.
 * Defines: PGK, PGSC, PGTopo, pgTopology, pgBuild, pgNearest, pgDisk, pgSample, pgDir
  * Needs: core.js. No THREE objects in shared geometry. */
/*P:5A*/
const PGK={
  cells:MOB?[500,1800,4500]:[1200,5000,14000],passes:2,jitter:.16,
  pixels:[12,58,185],hysteresis:.18,top:MOB?1:2,exaggeration:6,stretch:.045,
  budget:MOB?2.5:4,reserve:MOB?.64:.85,chunk:512,worker:true,debug:0,auditEvery:0,bytes:false,cpu:false,
  band:.002,landIce:.25,expansion:.00021,boil:373,solidus:1250,liquidus:1820,
  maxHeat:900,shockK:2200,conduct:.11,anneal:2e6,maxwell:8e6,plateRate:.008,
  tideSolid:.002,tideOcean:.004,erosionRate:.14,seaSlew:5,geoSlew:1,
  relief:22,geoBatch:10,drift:.35,waves:MOB?3:6
};
const PGSC={solarKg:1.98847e30,earthKm:EARTH_KM,auPerEarth:EARTH_SCENE,kmPerSec:4.74047/AU_SCENE,
  radius:b=>b.rE*PGSC.earthKm,km:au=>au*PGSC.earthKm/PGSC.auPerEarth,
  gravity:b=>b.m/3e-6/(b.rE*b.rE)};
const PGTopo=new Map(),pgTau=2*Math.PI;
function pgClamp(x,a=0,b=1){return Math.max(a,Math.min(x,b))}
function pgVariant(b){return (Math.round(b.sd*100)>>>0)%4}
function pgDot(p,i,j){return p[i]*p[j]+p[i+1]*p[j+1]+p[i+2]*p[j+2]}
function pgUnit(p,i,x,y,z){const f=1/Math.sqrt(x*x+y*y+z*z);p[i]=x*f;p[i+1]=y*f;p[i+2]=z*f}
// Gift-wrap the convex hull one vertex star at a time. In the tangent chart at i,
// supporting planes have normals i + (u,v). Each point constrains u*x+v*y <= 1-dot.
// Start on the nearest point's edge, rotate the plane until a third seed touches it.
// No polar seam. The final cap test certifies that omitted points cannot touch.
function* pgHull(p,n,last){
  const gap=Math.sqrt(4*Math.PI/n),reach=2.45*gap,limit=Math.cos(reach),
    bins=Math.ceil(2/reach),head=new Int32Array(bins).fill(-1),next=new Int32Array(n),
    xx=new Float64Array(128),yy=new Float64Array(128),zz=new Float64Array(128),id=new Int32Array(128),
    out=last?null:new Float64Array(n*3),off=new Int32Array(n+1),to=new Uint16Array(6*n-12),
    normal=new Float64Array(3*to.length),rings=last?new Uint32Array(to.length):null,
    seen=last?new Map():null,vert=last?new Float32Array(6*n-12):null;
  for(let i=0;i<n;i++){const j=Math.min(bins-1,Math.floor((1+p[3*i+1])/reach));next[i]=head[j];head[j]=i}
  // Each ring contributes one directed edge per incident face.
  for(let i=0;i<n;i++){
    if(!(i%64))yield;
    const a=3*i,x=p[a],y=p[a+1],z=p[a+2],len=Math.hypot(x,z)||1,
      ux=z/len,uz=-x/len,vx=y*uz,vy=z*ux-x*uz,vz=-y*ux,bin=Math.floor((y+1)/reach);
    let num=0,first=-1,best=2;
    for(let b=Math.max(0,bin-1);b<=Math.min(bins-1,bin+1);b++)
      for(let j=head[b];j>=0;j=next[j]){
        if(j===i)continue;
        const q=3*j,d=pgDot(p,a,q);
        if(d<limit)continue;
        xx[num]=p[q]*ux+p[q+2]*uz;yy[num]=p[q]*vx+p[q+1]*vy+p[q+2]*vz;zz[num]=1-d;id[num]=j;
        if(1-d<best){best=1-d;first=num}num++;
      }
    if(first<0||num>=128)throw Error('PG seed spacing');
    let idx=first,k=off[i];
    do{
      const ex=xx[idx],ey=yy[idx],ez=zz[idx];
      let pick=-1,top=1,bot=0;
      for(let j=0;j<num;j++){
        const det=ex*yy[j]-ey*xx[j];
        if(det<=1e-14)continue;
        const v=zz[j]*(ex*ex+ey*ey)-ez*(ex*xx[j]+ey*yy[j]);
        if(v*bot<top*det){top=v;bot=det;pick=j}
      }
      if(pick<0||k-off[i]>20)throw Error('PG open hull');
      const u=(ez*yy[pick]-ey*zz[pick])/bot,v=(ex*zz[pick]-ez*xx[pick])/bot;
      if(u*u+v*v>Math.tan(reach/2)**2)throw Error('PG unbounded cap');
      pgUnit(normal,3*k,x+ux*u+vx*v,y+vy*v,z+uz*u+vz*v);
      const j=id[idx],l=id[pick];to[k]=j;
      if(last){
        const lo=Math.min(i,j,l),hi=Math.max(i,j,l),key=(lo*n+i+j+l-lo-hi)*n+hi;
        let f=seen.get(key);
        if(f===undefined){f=seen.size;seen.set(key,f);for(let m=0;m<3;m++)vert[3*f+m]=normal[3*k+m]}
        rings[k]=f;
      }
      k++;idx=pick;
    }while(idx!==first);
    off[i+1]=k;
    if(last)continue;
    // Exact vector area integral (boundary arcs), then project centroid onto sphere.
    let sx=0,sy=0,sz=0;
    for(let j=off[i];j<k;j++){
      const m=j*3,r=(j+1===k?off[i]:j+1)*3,
        dx=normal[m+1]*normal[r+2]-normal[m+2]*normal[r+1],
        dy=normal[m+2]*normal[r]-normal[m]*normal[r+2],
        dz=normal[m]*normal[r+1]-normal[m+1]*normal[r],s=Math.hypot(dx,dy,dz),
        w=Math.atan2(s,pgDot(normal,m,r))/s;
      sx+=w*dx;sy+=w*dy;sz+=w*dz;
    }
    pgUnit(out,a,sx,sy,sz);
  }
  if(off[n]!==to.length||last&&seen.size!==2*n-4)throw Error('PG Euler characteristic');
  if(!last)return out;
  const area=new Float64Array(n),border=new Float32Array(to.length),nv=n+to.length,
    position=new Float32Array(3*nv),cellId=new Float32Array(nv),edgeDist=new Float32Array(nv),
    pair=new Float32Array(2*nv),index=nv>65535?new Uint32Array(to.length*3):new Uint16Array(to.length*3);
  for(let i=0;i<n;i++){
    if(!(i%128))yield;
    const c=3*i,start=off[i],end=off[i+1],base=i+start;
    for(let m=0;m<3;m++)position[3*base+m]=p[c+m];
    cellId[base]=pair[base*2]=pair[base*2+1]=i;edgeDist[base]=1;
    for(let j=start;j<end;j++){
      const prev=j===start?end-1:j-1,k=i+j+1,a=3*prev,b=3*j;
      const d=pgDot(normal,a,b);
      border[j]=Math.acos(pgClamp(d,-1,1));
      const det=p[c]*(normal[a+1]*normal[b+2]-normal[a+2]*normal[b+1])+
        p[c+1]*(normal[a+2]*normal[b]-normal[a]*normal[b+2])+p[c+2]*(normal[a]*normal[b+1]-normal[a+1]*normal[b]);
      area[i]+=2*Math.atan2(Math.abs(det),1+d+p[c]*(normal[a]+normal[b])+p[c+1]*(normal[a+1]+normal[b+1])+p[c+2]*(normal[a+2]+normal[b+2]));
      for(let m=0;m<3;m++)position[3*k+m]=vert[3*rings[j]+m];
      cellId[k]=i;pair[k*2]=to[j];pair[k*2+1]=to[j+1===end?start:j+1];
      index[b]=base;index[b+1]=i+prev+1;index[b+2]=k;
    }
  }
  return {n,off,to,rings,vert,area,border,position,cellId,edgeDist,pair,index,gap,centres:new Float32Array(p)};
}
function pgClimb(t,i,x,y,z){
  const p=t.centres;
  let d=p[3*i]*x+p[3*i+1]*y+p[3*i+2]*z;
  for(;;){
    let best=i;
    for(let k=t.off[i];k<t.off[i+1];k++){
      const j=t.to[k]*3,a=p[j]*x+p[j+1]*y+p[j+2]*z;
      if(a>d){best=j/3;d=a}
    }
    if(best===i)return i;i=best;
  }
}
function pgNearest(t,x,y,z){
  if(typeof x==='object'){z=x.z;y=x.y;x=x.x}
  const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z),m=Math.max(a,b,c);
  if(!m)return 0;
  const face=m===a?(x<0?1:0):m===b?(y<0?3:2):(z<0?5:4),w=t.side,
    u=Math.min(w-1,Math.floor(((face<2?y:x)/m+1)*w*.5)),
    v=Math.min(w-1,Math.floor(((face<4?z:y)/m+1)*w*.5));
  return pgClimb(t,t.cube[(face*w+v)*w+u],x,y,z);
}
function* pgBuild(tier,variant){
  const key=tier*4+variant;
  if(PGTopo.has(key))return PGTopo.get(key);
  const n=tier<0?FRACTURE.cells:PGK.cells[tier],amp=PGK.jitter*Math.sqrt(4*Math.PI/n);
  let seed=variant+31,p=new Float64Array(n*3);
  function rand01(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296-.5}
  for(let i=0;i<n;i++){
    if(!(i%512))yield;
    const y=1-(2*i+1)/n,r=Math.sqrt(1-y*y),a=2.399963229728653*i+variant*1.72;
    pgUnit(p,i*3,r*Math.cos(a)+amp*rand01(),y+amp*rand01(),r*Math.sin(a)+amp*rand01());
  }
  for(let k=0;k<PGK.passes;k++)p=yield* pgHull(p,n,false);
  const t=yield* pgHull(p,n,true),w=Math.ceil(Math.sqrt(n/3));
  t.tier=tier;t.variant=variant;t.side=w;t.cube=new Uint16Array(w*w*6);
  let idx=0;
  for(let f=0;f<6;f++)for(let j=0;j<w;j++){
    if(j%4===0)yield;
    for(let i=0;i<w;i++){
      const u=(2*i+1)/w-1,v=(2*j+1)/w-1,h=f%2?-1:1;
      t.cube[(f*w+j)*w+i]=idx=pgClimb(t,idx,f<2?h:u,f<2?u:f<4?h:v,f<4?v:h);
    }
  }
  if(!PGTopo.has(key))PGTopo.set(key,Object.freeze(t));
  return PGTopo.get(key);
}
function pgRun(it){let r;do{r=it.next()}while(!r.done);return r.value}
function pgTopology(tier,variant){return PGTopo.get(4*tier+variant)||pgRun(pgBuild(tier,variant))}
const pgSeen=new Uint32Array(PGK.cells[2]),pgIdx=new Int32Array(pgSeen.length),pgDist=new Float32Array(pgSeen.length);
let pgVisit=0;
function pgDisk(t,c,angle,idx,dist){
  if(c<0||c>=t.n||angle<0)return 0;
  if(++pgVisit===4294967296){pgSeen.fill(0);pgVisit=1}
  const p=t.centres,limit=Math.cos(Math.min(Math.PI,angle));
  idx[0]=c;dist[0]=0;pgSeen[c]=pgVisit;
  let size=1;
  for(let i=0;i<size;i++)for(let k=t.off[idx[i]];k<t.off[idx[i]+1];k++){
    const j=t.to[k];if(pgSeen[j]===pgVisit)continue;pgSeen[j]=pgVisit;
    const d=pgClamp(pgDot(p,c*3,j*3),-1,1);
    if(d>=limit||angle>=Math.PI){idx[size]=j;dist[size++]=Math.acos(d)}
  }
  return size;
}
function pgSample(b,dirLocal){return b.pg?pgNearest(b.pg.topo,dirLocal):-1}
function pgDir(b,c,out){return out.fromArray(b.pg.topo.centres,3*c)}
