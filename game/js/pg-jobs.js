/* js/pg-jobs.js — cooperative scheduler and optional embedded CPU worker.
 * Defines: pgJobs, pgStats, pgTick, pgCancel, pgWorker, pgResize and pg* helpers
 * Needs: pg-topology, pg-state, pg-sim, pg-render. B, sel, fc and dbg at call time.
 */
/*P:5H*/
const pgStats={guard:0,frame:0,ms:0,peak:0,over:0,frames:0,visits:0,workerMs:0,workerRuns:0,buildMs:0,
  names:['begin','snapshot','kernel','merge','sea','types','coast','labels','upload','LOD'],
  phase:new Float64Array(10),calls:new Uint32Array(10)};
let pgWorker=null,pgPending=null,pgCursor=0,pgBuildTask=null,pgCycle=0,pgTurn=0;
const pgSent=new Set();
function pgWorkerFail(){
  if(pgWorker)pgWorker.terminate();pgWorker=null;PGK.worker=false;pgSent.clear();
  const task=pgPending;pgPending=null;
  if(task&&task.g){
    const g=task.g;g.wait=false;g.at=0;
    if(task.label)g.ph=7;
    else{g.heat+=task.heat;g.power+=task.power;g.years+=g.dt;g.wall+=g.rd;g.request=true;g.ph=0}
    g.data=null;
  }
}
function pgStartWorker(){
  if(!PGK.worker||pgWorker)return;
  if(typeof Worker==='undefined'||typeof Blob==='undefined'||!URL.createObjectURL){PGK.worker=false;return}
  try{
    const code='const PGTopo=new Map(),cache=new Map(),PGK='+JSON.stringify(PGK)+';\n'+
      [pgClamp,pgDot,pgUnit,pgHull,pgClimb,pgNearest,pgBuild,pgRun,pgKernel,pgLabelPart,pgLabelStart].join('\n')+
      '\nonmessage=function(e){const {tier,variant,q,id,t,k,ts,label}=e.data,start=performance.now();'+
      'if(!q){const grid=pgRun(pgBuild(tier,variant));PGTopo.clear();'+
      'postMessage({grid,id,ms:performance.now()-start},Object.values(grid).filter(ArrayBuffer.isView).map(v=>v.buffer));return}'+
      'if(t)cache.set(id,t);const topo=cache.get(id);'+
      'if(label){pgLabelStart(q);pgLabelPart(q,topo,3*topo.n+2)}else pgKernel(q,topo,0,topo.n,k,ts);'+
      'postMessage({q,ms:performance.now()-start},q.transfer)}';
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    try{pgWorker=new Worker(url)}finally{URL.revokeObjectURL(url)}
    pgWorker.onerror=pgWorker.onmessageerror=pgWorkerFail;
    pgWorker.onmessage=e=>{
      const task=pgPending;pgPending=null;
      const msg=e.data;
      if(msg.grid){PGTopo.set(msg.id,Object.freeze(msg.grid));pgStats.buildMs=msg.ms;return}
      if(!task||!task.g)return;
      const g=task.g;
      g.data=msg.q;g.wait=false;g.at=0;
      pgStats.workerMs+=msg.ms;pgStats.workerRuns++;
      if(task.label){
        if(task.version===g.ccVersion){
          const old=g.labels;g.labels=g.data.labels;g.data.labels=old;
          g.data.transfer[2]=old.buffer;g.invalid.fill(0);g.ccDirty=false;
        }
        g.ph=0;
      }else g.ph=3;
    };
  }catch(e){pgWorkerFail()}
}
function pgSend(g,label){
  if(!pgWorker||pgPending||!PGK.worker||g.tier===0)return false;
  const t=g.topo,id=4*t.tier+t.variant,q=g.data;
  if(label){
    q.wetVersion=-1;q.landData=q.wet;q.wet.set(g.ty);q.labels.set(g.labels);q.invalid.set(g.invalid);
  }
  const topo=pgSent.has(id)?null:{n:t.n,off:t.off,to:t.to,centres:t.centres,
    gap:t.gap,cube:t.cube,side:t.side,border:t.border};
  pgPending={g,label,version:g.ccVersion,heat:q.heat,power:q.power};
  g.wait=true;
  try{
    pgWorker.postMessage({id,t:topo,q,k:PGK,ts:TSC,label},q.transfer);pgSent.add(id);
  }catch(e){pgWorkerFail()}
  return true;
}
function pgCancel(b){
  if(pgPending&&pgPending.g===b.pg)pgPending.g=null;
  if(pgBuildTask&&pgBuildTask.b===b)pgBuildTask=null;
}
function pgTick(b,dt,rd){
  const g=b.pg;g.m=b.m;g.rE=b.rE;g.years+=dt;if(dt>0)g.wall+=rd;
  if(b.water!==(g.ph===4?g.inventory:g.water))g.seaDirty=true;
}
function pgNext(g,ph){g.at=0;g.ph=ph}
function pgSlice(b,size){
  const g=b.pg,t=g.topo,i=g.at,end=Math.min(i+size,g.n),last=end===g.n;
  if(g.ph===0){
    if(g.seaDirty&&g.years<=0&&!g.heat){pgSeaStart(b,true);pgNext(g,4);return}
    if(!g.request&&g.years<=0&&!g.heat){
      if(g.ccDirty)pgNext(g,7);return;
    }
    pgBegin(b,g);return;
  }
  switch(g.ph){
    case 1:
      pgSnapshot(g,i,end);
      if(last){pgNext(g,2);pgSend(g,false);return}
      break;
    case 2:
      pgKernel(g.data,t,i,end,PGK,TSC);
      if(last){pgNext(g,3);return}
      break;
    case 3:
      pgMerge(b,g,i,end);
      if(last){
        if(g.seaDirty||g.dt>0&&b.water>0){
          pgSeaStart(b,g.water!==b.water&&g.dt<=0);pgNext(g,4);
        }else pgNext(g,g.ccDirty?7:0);
        return;
      }
      break;
    case 4:
      if(pgSeaPart(b,i,end)){pgNext(g,5);return}
      if(last){g.at=0;return}
      break;
    case 5:case 6:
      pgResolveTypes(b,i,end,g.ph-5);
      if(last){pgNext(g,g.ph===5?6:g.ccDirty?7:0);return}
      break;
    case 7:
      if(!i){
        if(g.data&&pgSend(g,true))return;
        pgLabelStart(g);g.ccStart=g.ccVersion;
      }
      if(pgLabelPart(g,t,size)){
        if(g.ccStart===g.ccVersion){g.invalid.fill(0);g.ccDirty=false}
        pgNext(g,0);
      }else g.at=1;
      return;
  }
  g.at=end;
}
function pgRecord(g,phase,ms){
  pgStats.phase[phase]+=ms;pgStats.calls[phase]++;if(g)g.phaseMs[phase]+=ms;
}
// Only change the datum at a simulation step boundary. Preserve deformation,
 // composition, angular momentum and all accumulated heat when a map arrives.
function syncTerrainDatum(b){
  const g=b.pg,a=b.atlas;
  if(!a?.grid?.dem||!g||g.atlasEpoch===a.epoch||g.ph||g.wait||g.previous||
     g.surge||b.pgxBreak||pgBuildTask?.b===b)return;
  const dir=V3(),p=g.topo.centres;
  for(let i=0;i<g.n;i++){
    const h=(PlanetAtlas.read(b,dir.fromArray(p,3*i)).bed-a.uniforms.chartDatum.value.x)/1000;
    g.h[i]+=h-g.base[i];g.base[i]=h;
  }
  g.atlasEpoch=a.epoch;
  if(b.name==='Earth'){
    g.sl=0;
    g.ref=pgVolume(g,0)/.71;
  }else if(!b.water)pgCalibrate(g,0);
  pgSolveSea(b);pgAll(g);
}
function pgResize(b){
  const g=b.pg,want=b.pgWanted||0,id=want*4+pgVariant(b);
  if(g.surge||b.pgxBreak||g.tier===want||g.wait||g.ph!==0||g.previous||(g.show&&g.mix<1&&PGTopo.has(id)))return false;
  if(want===2){
    let high=0;for(let i=0;i<B.length;i++)if(B[i].pg?.tier===2)high++;
    if(high>=PGK.top)return false;
  }
  if(!PGTopo.has(id)){
    if(pgWorker&&PGK.worker){
      if(!pgPending){
        pgPending={id};
        try{pgWorker.postMessage({tier:want,variant:id%4,id})}catch(e){pgWorkerFail()}
      }
      return false;
    }
    if(!pgBuildTask)pgBuildTask={b,id,hull:true,it:pgBuild(want,id%4)};
  }else if(!pgBuildTask)pgBuildTask={b,id,it:pgInit(b,PGTopo.get(id),g),serial:g.serial};
  return !!pgBuildTask&&pgBuildTask.b===b&&!pgBuildTask.hull;
}
function pgBuildSlice(){
  const job=pgBuildTask,b=job.b,g=b.pg;
  if(!g||job.id!==(b.pgWanted||0)*4+pgVariant(b)){pgBuildTask=null;return}
  const out=job.it.next();
  if(!out.done)return;
  pgBuildTask=null;
  if(job.hull||job.serial!==g.serial)return;
  const next=out.value;
  next.pgxMix=g.pgxMix;next.years=g.years;next.wall=g.wall;next.carry=g.carry;next.power=g.power;next.heat=g.heat;
  next.axis.copy(g.axis);next.force=g.force;
  // Retain the displayed buffers through the incoming grid's first complete upload.
  if(g.show&&g.packed&&g.mix===1)next.previous=g;
  else pgRelease(b);
  b.pg=next;pgMeans(b);
}
function pgUpload(g,deadline){
  if(!g.show||!g.tex)return;
  const start=performance.now();
  while(g.lo<g.hi&&performance.now()<deadline)pgPack(g,Math.min(192,PGK.chunk));
  while(g.vertexMax&&performance.now()<deadline)pgCpu(g,64);
  if(performance.now()<deadline)pgFlush(g);
  pgRecord(g,8,performance.now()-start);
}
function pgJobs(){
  // Stop early after an expensive quantum. This cannot pre-empt a GC or a GL call.
  const start=performance.now(),reserve=Math.min(PGK.budget*.55,PGK.reserve+pgStats.guard);
  const budget=frameWork.slice('grid',PGK.budget-reserve,.55);
  const deadline=start+budget;
  if(!pgWorker&&PGK.worker)pgStartWorker();
  const n=B.length;
  // Give draw data first use of the budget. Always leave time for simulation.
  if(sel&&sel.pg)pgUpload(sel.pg,start+Math.min(budget*.45,PGK.budget*.28));
  for(let i=0;i<n&&performance.now()<start+Math.min(budget*.65,PGK.budget*.4);i++){
    const b=B[i];if(b.pg&&b!==sel)pgUpload(b.pg,start+Math.min(budget*.65,PGK.budget*.4));
  }
  let misses=0;
  while(n&&performance.now()<deadline&&misses<n+3){
    if(pgBuildTask&&pgTurn++%2===0){
      const a=performance.now();pgBuildSlice();pgRecord(null,9,performance.now()-a);misses=0;continue;
    }
    const b=sel?.pg&&++pgCursor%3===0?sel:B[(pgCycle++)%n],g=b.pg;
    if(!g||g.wait||g.ph===0&&pgResize(b)||pgBuildTask?.b===b&&!pgBuildTask.hull||
      !g.ph&&!g.request&&!g.years&&!g.seaDirty&&!g.heat&&!g.ccDirty){misses++;continue}
    misses=0;
    const a=performance.now(),phase=g.ph;
    // 512-cell logical chunks. Recheck deadline within expensive stencil phases.
    const size=phase===2||phase===3?Math.min(PGK.chunk,48):phase===1||phase===5?Math.min(PGK.chunk,128):PGK.chunk;
    pgSlice(b,size);pgRecord(g,phase,performance.now()-a);pgStats.visits++;
  }
  const ms=pgStats.ms=performance.now()-start;pgStats.frames++;
  if(ms>PGK.budget){
    pgStats.over++;pgStats.guard=Math.min(.75,pgStats.guard+.22);
  }else pgStats.guard*=.97;
  pgStats.peak=Math.max(pgStats.peak,ms);
  if(PGK.auditEvery>0&&fc%PGK.auditEvery===0)for(let i=0;i<n;i++)if(B[i].pg)pgAudit(B[i]);
}
