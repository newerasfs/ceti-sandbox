/* js/pg-state.js — cell storage, terrain, water budget, land labels, transfer API.
 * Defines: pgElev, pgAttach, pgDetach, pgSolveSea, pgResolveTypes, pgComp,
 *          pgAudit, pgCutRegion, pgResample and pg* helpers
 * Needs: pg-topology, data, core. pg-sim and pg-render at call time.
 */
/*P:5B*/ /*P:5B2*/
// The same periodic lattice feeds pgElev and the fragment shader. Each RG/BA
// pair holds consecutive z slices, so trilinear noise costs one filtered read.
const fieldTex=(()=>{
  let seed=127317;
  const data=new Uint8Array(256*256*4);
  for(let i=0;i<data.length;i+=2){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed>>>24;
  }
  for(let i=0;i<65536;i++){
    const j=4*(((i+37)&255)+256*(((i>>8)+17)&255));
    data[i*4+1]=data[j];data[i*4+3]=data[j+2];
  }
  const tex=new T.DataTexture(data,256,256,T.RGBAFormat);
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.needsUpdate=true;
  return tex;
})();
const terrainKernel=makeTerrainKernel(fieldTex.image.data);
const {pgNoise,pgElev,worldRelief}=terrainKernel;
const PGFields=['ty','h','dh','cr','cx','T','Tm','ig','dmg','wd','ice','mel','ss','pl','ag','cm','glow','st','tide','flags','base','steam','glass','res','tag','strainH'];
const PGKeep=['dh','cr','cx','T','Tm','ig','dmg','ice','mel','pl','ag','glow','st','tide','steam','glass','res','tag','strainH'];
function pgEligible(b){return !b.star&&(b.kind==='rock'||b.kind==='airless'||b.kind==='cryo'||(b.kind==='ocean'&&(b.rE<=2.6||!!b.pg)))}
function pgNew(t,b){
  const n=t.n,g={topo:t,n,tier:t.tier,sl:0,wc:0,F:0,sd:b.sd,tv:b.tv,rE:b.rE,m:b.m,
    scale:Math.min(PGSC.radius(b)*.035,PGK.relief/Math.pow(Math.max(.04,PGSC.gravity(b)),.42)),
    ref:0,land:0,plates:0,poles:new Float32Array(16*6),labels:new Int32Array(n),
    invalid:new Uint8Array(n+1),queue:new Int32Array(n),ccDirty:true,ccVersion:1,
    dirty:new Uint8Array(n).fill(15),lo:0,hi:n,serial:0,ph:0,at:0,years:0,wall:0,
    dt:0,rd:0,power:0,force:0,axis:V3(),sun:V3(),heat:0,wx:0,
    waves:Array.from({length:PGK.waves},()=>({dir:V3(),power:0,r:0,prev:0,rate:0})),
    data:null,geo:null,mat:null,tex:null,legacy:null,ready:false,request:true,
    carry:0,seaDirty:true,mark:V3(),marked:false,climate:0,phaseMs:new Float64Array(10)};
  for(const k of PGFields)g[k]=k==='pl'?new Uint16Array(n):
    /^(ty|ss|flags|cx|tag)$/.test(k)?new Uint8Array(n):new Float32Array(k==='cm'?3*n:n);
  return g;
}
function pgDirty(g,i,bits=15){
  g.dirty[i]|=bits;g.lo=Math.min(i,g.lo);g.hi=Math.max(i+1,g.hi);
}
function pgAll(g,bits=15){g.dirty.fill(bits);g.lo=0;g.hi=g.n}
function pgVolume(g,s){
  let v=0;for(let i=0;i<g.n;i++)v+=Math.max(0,s-g.h[i]-g.dh[i]-g.strainH[i]+g.tide[i])*g.topo.area[i];
  return v/(4*Math.PI);
}
function pgCalibrate(g,w){
  const a=g.h.slice().sort(),q=pgClamp(w||.7);
  let lo=0,hi=g.n-1;
  while(lo<hi){
    const mid=(lo+hi)>>1;let f=0;
    for(let i=0;i<g.n;i++)if(g.h[i]<=a[mid])f+=g.topo.area[i];
    if(f<4*Math.PI*q)lo=mid+1;else hi=mid;
  }
  const sea=lo===g.n-1?a[lo]+.1:(a[lo]+a[lo+1])*.5;
  g.ref=Math.max(.00001,pgVolume(g,sea)/q);
  g.sl=w?sea:a[0]-.1;
}
// All volumes are global equivalent depths in km. Same reducer for synchronous
// edits and sliced jobs. Stop at <1/10 of the coastal hysteresis band.
function pgSeaStart(b,instant){
  const g=b.pg;
  g.sMin=Infinity;g.sMax=-Infinity;g.lock=g.remapLock||0;g.remapLock=0;g.sum=0;g.iter=-1;g.instant=instant;
  g.inventory=b.kind==='cryo'?0:pgClamp(b.water||0);g.seaDirty=false;
}
function pgSeaPart(b,i,end){
  const g=b.pg,a=g.topo.area;
  if(g.iter<0){
    for(;i<end;i++){
      const h=g.h[i]+g.dh[i]+g.strainH[i]-g.tide[i];
      g.sMin=Math.min(g.sMin,h);g.sMax=Math.max(g.sMax,h);
      if(!g.inventory&&g.ice[i]){g.ice[i]=0;pgDirty(g,i,1)}
      if(g.ready&&g.ty[i])g.lock+=a[i]*g.ice[i];
    }
    if(end<g.n)return false;
    const temp=g.ready||g.remap?pgClamp(1+PGK.expansion*(b.T-288),.94,1.08):1;
    g.wc=Math.max(0,g.ref*g.inventory*temp*(1-(g.ready||g.remap?pgClamp(b.sv.ev||0):0))-g.lock*PGK.landIce/(4*Math.PI));
    g.sMax+=g.wc;g.sMin-=.01;g.iter=0;
    if(g.wc>0){g.mid=pgClamp(g.sl,g.sMin,g.sMax);return false}
    g.mid=g.sMin;
  }else{
    const s=g.mid;
    for(;i<end;i++)g.sum+=a[i]*Math.max(0,s-g.h[i]-g.dh[i]-g.strainH[i]+g.tide[i]);
    if(end<g.n)return false;
    if(Math.abs(g.sum/(4*Math.PI)-g.wc)<PGK.band*.005)g.sMin=g.sMax=s;
    else if(g.sum<g.wc*4*Math.PI)g.sMin=s;else g.sMax=s;
    g.mid=(g.sMax+g.sMin)*.5;g.sum=0;g.iter++;
    if(g.iter<26&&g.sMax-g.sMin>PGK.band*.1)return false;
  }
  const diff=g.mid-g.sl;
  if(g.instant||!g.ready||!g.wc)g.sl=g.mid;
  else g.sl+=pgClamp(diff*(1-Math.exp(-g.dt/TSC.sea)),-PGK.seaSlew*g.rd,PGK.seaSlew*g.rd);
  g.water=g.inventory;g.landSum=0;
  return true;
}
/*P:5G*/ // Sole writer of ty, including creation, LOD, cuts and brush edits.
function pgResolveTypes(b,start=0,end=b.pg.n,pass=-1){
  const g=b.pg,t=g.topo;
  if(pass!==1){
    if(start===0)g.landSum=0;
    for(let i=start;i<end;i++){
      /*P:6B*/const d=g.sl+g.tide[i]+(g.runup?g.runup[i]:0)-g.h[i]-g.dh[i]-g.strainH[i],old=g.ty[i],
        land=!g.wc||d<(g.ready?(old?PGK.band:-PGK.band):0)?1:0,depth=land?0:Math.max(0,d);
      if(old!==land||!g.ready){
        g.invalid[g.labels[i]]=1;
        for(let k=t.off[i];k<t.off[i+1];k++)g.invalid[g.labels[t.to[k]]]=1;
        g.ty[i]=land;g.ccDirty=true;g.ccVersion++;
        pgDirty(g,i,6);
      }
      if(Math.abs(depth-g.wd[i])>1e-6)pgDirty(g,i,2);
      g.wd[i]=depth;g.landSum+=land*t.area[i];pgSurface(g,i);
    }
    if(end===g.n){g.land=pgClamp(g.landSum/(4*Math.PI));if(g.land>1-1e-10)g.land=1;g.F=1-g.land}
  }
  if(pass!==0){
    for(let i=start;i<end;i++){
      let f=g.flags[i]&254;
      for(let k=t.off[i];k<t.off[i+1];k++)if(g.ty[t.to[k]]!==g.ty[i]){f|=1;break}
      if(f!==g.flags[i]){g.flags[i]=f;pgDirty(g,i,4)}
    }
  }
  return g.F;
}
function pgSolveSea(b){
  if(!b.pg)return;
  const g=b.pg;
  pgSeaStart(b,true);while(!pgSeaPart(b,0,g.n)){}
  pgResolveTypes(b);if(g.ph>=4&&g.ph<=7&&!g.wait){g.ph=0;g.at=0}
  g.request=true;return g.sl;
}
// Label = first cell in component + 1. Only invalidate components incident to flips.
function pgLabelPart(q,t,limit){
  const n=t.n,l=q.labels,land=q.landData||q.ty;
  while(limit-->0){
    if(q.reset<n){const i=q.reset++;if(q.invalid[l[i]]||!land[i])l[i]=0;continue}
    if(q.front===q.tail){
      if(q.scan>=n)return true;
      const i=q.scan++;if(!land[i]||l[i])continue;
      q.queue[q.tail++]=i;l[i]=i+1;
    }else{
      const i=q.queue[q.front++];
      for(let k=t.off[i];k<t.off[i+1];k++){
        const j=t.to[k];if(land[j]&&!l[j]){l[j]=l[i];q.queue[q.tail++]=j}
      }
    }
  }
  return false;
}
function pgLabelStart(q){q.reset=q.scan=q.front=q.tail=0}
function pgComp(b,c){
  const g=b.pg;if(!g)return null;
  if(g.ccDirty){
    pgLabelStart(g);pgLabelPart(g,g.topo,3*g.n+2);g.invalid.fill(0);g.ccDirty=false;
  }
  return c==null?g.labels:g.labels[c];
}
function pgCopy(g,i,src,j){
  for(let k=0;k<PGKeep.length;k++){const field=PGKeep[k];g[field][i]=src[field][j]}
  for(let a=0;a<3;a++)g.cm[3*i+a]=src.cm[3*j+a];
}
function* pgInit(b,t,old){
  const g=pgNew(t,b),p=t.centres;
  const terrain=b.atlas?.grid?.dem&&old?.atlasEpoch===b.atlas.epoch;
  const sample=terrain?V3():null;
  if(terrain)g.atlasEpoch=b.atlas.epoch;
  const polar=sstep(.008,.07,b.water)*(.12+.43*(1-sstep(247,276,b.T))+
    .45*(1-sstep(218,244,b.T)))*(1-sstep(315,370,b.T));
  for(let i=0;i<g.n;i++){
    if(i%128===0)yield;
    g.base[i]=g.h[i]=terrain?
      (PlanetAtlas.read(b,sample.fromArray(p,3*i)).bed-b.atlas.uniforms.chartDatum.value.x)/1000:
      (pgElev(p,b.sd,b.tv,i*3)-.5+worldRelief(b,p[i*3],p[i*3+1],p[i*3+2]))*g.scale;
    g.T[i]=g.Tm[i]=pgClamp(b.T,3,TMAX);g.ig[i]=1;
    const cap=polar>0?sstep(1-polar,1.1-polar,Math.abs(p[i*3+1])+.35*(.5+g.h[i]/g.scale)):0;
    const freeze=b.freeze||273;
    g.ice[i]=b.water>0?(freeze<273?1-sstep(freeze-12,freeze,b.T):Math.max(cap,1-sstep(225,272,b.T))):0;g.mel[i]=sstep(PGK.solidus,PGK.liquidus,b.T);
  }
  if(old){
    g.remap=true;g.sl=old.sl;g.mark.copy(old.mark);g.marked=old.marked;g.ref=old.ref;
    g.poles.set(old.poles);g.plates=old.plates;
    for(let k=0;k<old.waves.length;k++){
      const w=old.waves[k],v=g.waves[k];v.dir.copy(w.dir);v.r=w.r;v.rate=w.rate;v.prev=w.prev;v.power=w.power;
    }
    for(let i=0;i<g.n;i++){
      if(i%256===0)yield;
      const j=pgNearest(old.topo,p[i*3],p[i*3+1],p[i*3+2]);
      pgCopy(g,i,old,j);g.h[i]+=old.h[j]-old.base[j];
      if(old.ty[j])g.remapLock=(g.remapLock||0)+t.area[i]*g.ice[i];
    }
    // Preserve narrow scars on demotion. Area-average heat on the coarse grid.
    if(old.n>g.n){
      const temp=new Float64Array(g.n),weight=new Float64Array(g.n),d=old.topo.centres;
      for(let j=0;j<old.n;j++){
        if(j%192===0)yield;
        const i=pgNearest(t,d[3*j],d[3*j+1],d[3*j+2]),a=old.topo.area[j];
        temp[i]+=old.T[j]*a;weight[i]+=a;
        if(Math.abs(old.dh[j])>Math.abs(g.dh[i]))g.dh[i]=old.dh[j];
        g.dmg[i]=Math.max(g.dmg[i],old.dmg[j]);g.ig[i]=Math.min(g.ig[i],old.ig[j]);
        g.glow[i]=Math.max(g.glow[i],old.glow[j]);
      }
      for(let i=0;i<g.n;i++)if(weight[i])g.T[i]=temp[i]/weight[i];
    }
    let mean=0;
    for(let i=0;i<g.n;i++)mean+=t.area[i]*g.T[i]/(4*Math.PI);
    for(let i=0;i<g.n;i++)g.T[i]=pgClamp(g.T[i]+b.T-mean,3,TMAX);
  }else pgCalibrate(g,b.water);
  if(terrain&&b.name==='Earth')g.ref=pgVolume(g,0)/.71;
  const proxy={pg:g,T:b.T,kind:b.kind,water:b.water,sv:b.sv};
  pgSeaStart(proxy,true);
  for(let i=0;;){
    const end=Math.min(i+PGK.chunk,g.n);
    if(pgSeaPart(proxy,i,end))break;
    i=end===g.n?0:end;yield;
  }
  for(let pass=0;pass<2;pass++)for(let i=0;i<g.n;i+=PGK.chunk){
    pgResolveTypes(proxy,i,Math.min(i+PGK.chunk,g.n),pass);yield;
  }
  if(!old){
    for(let i=0;i<g.n;i++){
      g.cx[i]=g.ty[i];g.cr[i]=g.cx[i]?35:7;g.ag[i]=g.cx[i]?500:40;
      g.cm[3*i]=.68;g.cm[3*i+1]=g.cx[i]?.30:.23;g.cm[3*i+2]=g.cx[i]?.02:.09;
    }
    pgPlates(b,g);
  }
  g.remap=false;g.ready=true;g.seaDirty=false;return g;
}
function pgAttach(b){
  if(!pgEligible(b))return;
  if(b.pg){
    b.sd=b.u.sd.value=b.pg.sd;b.tv=b.u.tv.value=b.pg.tv;
    pgMeans(b);return b.pg;
  }
  b.sd=b.u.sd.value;b.tv=b.u.tv.value;
  b.pg=pgRun(pgInit(b,pgTopology(0,pgVariant(b)),null));
  pgMeans(b);return b.pg;
}
function pgDetach(b){
  if(!b.pg)return;
  pgRelease(b);pgCancel(b);b.pg=null;b.pgWanted=0;
}
function pgWeight(g,i){return g.topo.area[i]*g.cr[i]*(2700*g.cm[i*3]+7800*g.cm[i*3+1]+1000*g.cm[i*3+2])}
function pgCutRegion(b,cellList){
  const g=b.pg,ids=Int32Array.from(cellList),n=ids.length,used=new Uint8Array(g.n),masses=new Float64Array(n),
    state={n,rE:b.rE,sd:b.sd,tv:b.tv,ref:g.ref,sl:g.sl,water:b.water,kind:b.kind,atm:b.atm,
      centres:new Float32Array(3*n),poles:g.poles.slice(),plates:g.plates,indices:ids};
  let sum=0,m=0;
  for(let i=0;i<g.n;i++)sum+=pgWeight(g,i);
  for(let i=0;i<n;i++){
    const j=ids[i];if(j<0||j>=g.n||used[j])throw RangeError('PG cut indices');
    used[j]=1;m+=masses[i]=b.m*pgWeight(g,j)/sum;
    for(let k=0;k<3;k++)state.centres[i*3+k]=g.topo.centres[j*3+k];
  }
  for(const k of PGFields){
    const stride=k==='cm'?3:1,dst=state[k]=new g[k].constructor(n*stride);
    for(let i=0;i<n;i++)for(let j=0;j<stride;j++)dst[stride*i+j]=g[k][stride*ids[i]+j];
  }
  state.parentMass=b.m;state.m=m;state.masses=masses;
  return {indices:ids,masses,m,state};
}
// Deterministic area transport by mass quantiles. Cells in each cut get a share
// of the new sphere proportional to column mass. The source remains untouched.
function pgResample(srcState,cellList,tier=0){
  let src=srcState.state||srcState;
  if(src.topo){
    const parent={pg:src,m:src.m,rE:src.rE,sd:src.sd,tv:src.tv,water:src.water};
    src=pgCutRegion(parent,cellList||src.h.keys()).state;cellList=null;
  }
  const map=new Map();for(let j=0;j<src.n;j++)map.set(src.indices[j],j);
  const ids=cellList?Array.from(cellList,i=>map.get(i)):Array.from(src.h.keys());
  if(!ids.length||ids.includes(undefined))throw RangeError('PG empty or unknown region');
  const mass=ids.reduce((s,j)=>s+src.masses[j],0);
  const proxy={m:mass,rE:src.rE*Math.cbrt(mass/(src.parentMass||src.m)),sd:src.sd,tv:src.tv,
    water:src.water,sv:{},T:288,atm:src.atm,kind:src.kind};
  const g=proxy.pg=pgNew(pgTopology(tier,pgVariant(proxy)),proxy);
  // Detached fragments retain the source grid's physical heights.
  // Cache their new procedural datum separately for visual displacement.
  g.renderBase=new Float32Array(g.n);
  let a=0,target=0,edge=src.masses[ids[0]]/mass;
  for(let i=0;i<g.n;i++){
    const f=g.topo.area[i]/(4*Math.PI);
    while(target+.5*f>edge&&a<ids.length-1)edge+=src.masses[ids[++a]]/mass;
    const j=ids[a];target+=f;pgCopy(g,i,src,j);g.h[i]=src.h[j];g.base[i]=src.base[j];
    g.renderBase[i]=(pgElev(g.topo.centres,g.sd,g.tv,i*3)-.5)*g.scale;
  }
  g.poles.set(src.poles);g.plates=src.plates;g.ref=src.ref;
  pgSolveSea(proxy);g.ready=true;pgMeans(proxy);pgComp(proxy);return g;
}
function pgAudit(b){
  const g=b.pg;if(!g)return {ok:false,reason:'no grid'};
  const t=g.topo,errors=[];let area=0,weight=0,m=0,temp=0,land=0;
  for(let i=0;i<g.n;i++){
    area+=t.area[i];weight+=pgWeight(g,i);temp+=t.area[i]*g.T[i];land+=t.area[i]*g.ty[i];
    if(!(t.area[i]>0)||g.ty[i]>1||g.wd[i]<0||g.ty[i]&&g.wd[i]!==0)errors.push('type/depth '+i);
    for(let k=t.off[i];k<t.off[i+1];k++){
      const j=t.to[k];let found=false;
      for(let r=t.off[j];r<t.off[j+1];r++)if(t.to[r]===i&&Math.abs(t.border[k]-t.border[r])<1e-6)found=true;
      if(!found)errors.push('edge '+i+'/'+j);
    }
  }
  for(let i=0;i<g.n;i++)m+=b.m*pgWeight(g,i)/weight;
  for(const k of PGFields)if(!g[k].every(Number.isFinite))errors.push(k);
  for(const k of ['centres','area','border','vert','position'])if(!t[k].every(Number.isFinite))errors.push(k);
  if(!g.poles.every(Number.isFinite))errors.push('poles');
  if(!(g.ty instanceof Uint8Array)||!Number.isFinite(g.sl+g.wc+g.F+b.T+m)||Math.abs(area-4*Math.PI)>1e-6||Math.abs(m-b.m)>1e-8*b.m)errors.push('area, type or mass');
  const report={ok:!errors.length,n:g.n,tier:g.tier,area,mass:m,land:land/area,T:temp/area,sea:g.sl,errors};
  console.assert(report.ok,'pgAudit',report);return report;
}
