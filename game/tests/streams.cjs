const assert=require('node:assert/strict');
const run=require('./browser.cjs');
async function streams(page){
  const report=await page.evaluate(()=>{
    paused=true;pgx.worker=false;Math.random=SurveyField.random(2088);
    const out={},make=(r=1,density=1)=>add(mk({name:'Impact test',kind:'airless',
      rE:r,mE:r**3*density,water:0,atm:0,sd:5,tv:2,tilt:0,rp:1}));
    const audit=()=>{
      const a=pgx.totals();
      let volume=0;
      for(const b of B)volume+=b.vr**3;
      for(const f of packetPools)for(let i=0;i<f.count;i++)volume+=f.r[i]**3;
      return {...a,volume};
    };
    function delta(a,b){
      return {mass:Math.abs(1-b.m/a.m),volume:Math.abs(1-b.volume/a.volume),
        momentum:a.p.distanceTo(b.p)/(a.sp+b.sp),angular:a.L.distanceTo(b.L)/(a.sl+b.sl)};
    }
    function runSteps(n,h,trace){
      for(let j=0;j<n;j++){
        const dt=Math.min(pgxFrameLimit(),h);
        step(dt);coll(dt);impStep(dt,1/60);
        if(RNG.list.length)pgxRings(dt,false);
        fc++;if(trace)trace(j);
      }
    }
    clear();
    {
      const a=make();select(a);syncHUD();
      for(const action of ['impactJoin','impactGraze','impactEject','impactStream']){
        const before=B.length;
        uiAction(action).click();
        const body=B.at(-1);
        if(B.length!==before+1||body.par!==a||body.pgxRing||a.pgxRing||
          !Number.isFinite(body.vel.length())||nd||FRG.used)throw Error('launch '+action);
      }
    }
    clear();
    {
      const a=make(),f=FRG,cm=[.7,.3,0],m=1e-12,r=a.vr*.002;
      const p=V3(2*a.vr,0,0),v=V3(15,9,0);
      for(let j=0;j<2;j++){
        pgxPacket(a,p,v,m,320,cm,true,null,0,ZERO,r,a.shell.grid,2);
        f.age[j]=1;p.x+=1.6*r;v.x=-15;v.y=-9;
      }
      const before=audit(),heat=pgx.stats.contactHeatJ;
      streamPairs(1e-9);
      const after=audit();
      out.abrasion={...delta(before,after),dust:nd,T:f.T[0],heat:pgx.stats.contactHeatJ-heat,
        slower:Math.abs(f.v[1]-f.v[4])<18,origin:pgxDust.origin[0]===a.shell.id};
    }
    clear();
    {
      // Initially one small cloud in a limited sector, with a distribution
      // of guiding radii. Do not construct a ring or call any seed function.
      const a=make(),R=a.vr,mu=G*a.m,h=.045*Math.sqrt(R**3/mu),f=FRG;
      const cm=[.8,.2,0];
      for(let i=0;i<80;i++){
        const angle=(i%7-3)*.039,d=R*(1.34+.012*i),speed=Math.sqrt(mu/d);
        const p=V3(Math.cos(angle)*d,0,Math.sin(angle)*d);
        const v=V3(-Math.sin(angle)*speed,0,Math.cos(angle)*speed);
        pgxPacket(a,p,v,1e-15,720,cm,true,null,0,ZERO,R*.0007,a.shell.grid,2);
      }
      let first=-1;
      const before=audit();
      runSteps(1250,h,i=>{if(first<0&&a.pgxRing)first=i});
      const r=a.pgxRing;
      out.winding={...delta(before,audit()),first,count:r?.count,formation:r?.formation.x,
        occupied:r?.hist?.filter(x=>x>0).length,profile:r?.line?.some(x=>x>0),measured:r?.measured,
        ringMass:r?.mass,active:f.used,seeded:f.seeded.slice(0,f.used).some(x=>x)};
      if(r){focusStart(a);frm();pgxDraw(0);draw()}
    }
    clear();
    {
      // Shear a physically bound, low-density satellite. There are no
      // particle initial conditions and neither body has an initial disk.
      const a=make(),b=make(.09,.17),R=a.vr,h=.07*Math.sqrt(R**3/(G*a.m));
      b.par=a;b.pos.x=1.72*R;b.vel.z=-Math.sqrt(G*a.m/b.pos.x)*.97;
      const before=audit(),start=pgx.stats.abrasions;
      let first=-1;
      runSteps(720,h,i=>{if(first===-1&&a.pgxRing)first=i});
      out.tide={...delta(before,audit()),first,n:FRG.used+nd,count:a.pgxRing?.count,
        hits:pgx.stats.abrasions-start,age:b.shell.time,formation:a.pgxRing?.formation.x};
    }
    return out;
  });
  console.log(JSON.stringify(report,null,2));
  for(const item of Object.values(report)){
    assert(item.mass<1e-9&&item.volume<1e-9);
    assert(item.momentum<1e-6&&item.angular<1e-6);
  }
  const {winding,abrasion,tide}=report;
  assert(abrasion.dust>0&&abrasion.origin&&abrasion.slower&&abrasion.T>320&&abrasion.heat>0);
  assert(winding.first>100&&winding.measured&&!winding.seeded&&winding.count>=70);
  assert(winding.formation>.4&&winding.occupied>=10&&winding.profile);
  assert(tide.hits>0&&tide.n>0&&tide.first>0&&tide.count>0&&tide.formation>0);
}
if(require.main===module)run(streams).catch(e=>{console.error(e);process.exitCode=1});
module.exports=streams;
