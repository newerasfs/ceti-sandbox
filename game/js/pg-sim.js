/* js/pg-sim.js — local heat, strain, crust, plate transport and forcing.
 * Defines: pgHeat, pgDeposit, pgSpot, pgDeform, pgSurface, pgMeans, pgPlates,
 *          pgSnapshot, pgKernel, pgMerge, pgBrush and pg* helpers
 * Needs: pg-state, pg-topology, data. loc, rotP, thT at call time.
 */
/*P:5D*/ /*P:5E*/
const pgLocal=V3();
function pgSurface(g,i){
  const before=g.ss[i];
  g.ss[i]=!g.ty[i]&&g.T[i]>PGK.boil?4:g.ty[i]&&g.mel[i]>.4?3:
    g.ice[i]>.55?2:g.ig[i]<.42?6:g.glass[i]>.25?5:g.dmg[i]>.12||g.ag[i]>1000?1:0;
  if(before!==g.ss[i])pgDirty(g,i,4);
}
function pgHeat(b,c,dT){
  const g=b.pg;if(!g||c<0||c>=g.n||!Number.isFinite(dT))return;
  const prev=g.T[c];g.T[c]=pgClamp(prev+dT,3,TMAX);
  const delta=(g.T[c]-prev)*g.topo.area[c]/(4*Math.PI);b.T+=delta;
  /*P:6A*/if(typeof pgx!=='undefined'&&delta>0)pgx.heat+=pgx.kg(b.m)*1000*delta;
  if(dT>0)g.glow[c]=Math.min(1,g.glow[c]+dT/2200);
  pgSurface(g,c);pgDirty(g,c,1);g.request=true;g.serial++;
}
function pgDeform(b,c,dDh,dDmg){
  const g=b.pg;if(!g||c<0||c>=g.n||!Number.isFinite(dDh+dDmg))return;
  g.dh[c]=pgClamp(g.dh[c]+dDh,-g.scale,g.scale);
  g.dmg[c]=pgClamp(g.dmg[c]+dDmg);g.ig[c]=Math.min(g.ig[c],1-g.dmg[c]);
  pgSurface(g,c);pgDirty(g,c,6);g.seaDirty=g.request=true;g.serial++;
}
function pgMixCell(g,c,k,f){
  for(let j=0;j<3;j++){const i=3*c+j;g.cm[i]+=((k===j?1:0)-g.cm[i])*f}
}
function pgDeposit(b,dirLocal,massKg_or_sim,speed,temp=300,compIdx=0){
  const g=b.pg;if(!g||!(massKg_or_sim>0))return;
  const c=pgSample(b,dirLocal),m=massKg_or_sim>=1?massKg_or_sim/PGSC.solarKg:massKg_or_sim,
    f=pgClamp(m/b.m*4*Math.PI/g.topo.area[c]),v=(speed||0)*PGSC.kmPerSec;
  pgHeat(b,c,f*(3000+.1*Math.max(0,temp-g.T[c])+Math.min(12000,v*v*5)));
  pgDeform(b,c,f*.03*g.scale,f*.25);pgMixCell(g,c,pgClamp(compIdx|0,0,2),f);return c;
}
function pgSpot(b,l,o){
  const g=b.pg,c=pgSample(b,l),r=Math.max(g.topo.gap,o.r||.15),power=pgClamp(o.E,0,2);
  const size=pgDisk(g.topo,c,r*1.6,pgIdx,pgDist);
  for(let j=0;j<size;j++){
    const i=pgIdx[j],u=pgDist[j]/r,w=power*Math.exp(-2*u*u);
    pgHeat(b,i,w*PGK.shockK);
    pgDeform(b,i,g.scale*(.065*power*Math.exp(-30*(u-1)**2)-.16*w),w*.95);
  }
  let wave=g.waves[0];
  for(let i=1;i<g.waves.length;i++)if(g.waves[i].power<wave.power)wave=g.waves[i];
  wave.pgxTravel=null;wave.dir.copy(l).normalize();wave.limit=wave.prev=wave.r=0;wave.power=o.sa||power;wave.rate=o.swr||o.rs||10;
}
function pgWaves(g,dt){
  for(let i=0;i<g.waves.length;i++){
    const w=g.waves[i];if(!w.power)continue;
    w.r=Math.min(Math.PI+.2,w.r+dt*w.rate);
  }
}
function pgTidal(b,p,s){
  const g=b.pg;g.force=p?pgClamp(s):0;
  if(p)loc(b,pgLocal.copy(p.pos).sub(b.pos).normalize(),g.axis);
}
function pgGlobal(b,dT){
  if(!b.pg||!Number.isFinite(dT))return;
  b.pg.heat+=dT;b.pg.request=true;b.pg.serial++;
}
function pgBrush(b,l,brushId){
  const g=b.pg,c=pgSample(b,l),n=pgDisk(g.topo,c,Math.max(.09,g.topo.gap),pgIdx,pgDist);
  g.mark.copy(l);g.marked=true;
  const heat=brushId===8?30:brushId===9?-30:brushId===6?4:brushId===3||brushId===7?1:0;
  for(let j=0;j<n;j++){
    const i=pgIdx[j];pgHeat(b,i,heat);
    if(brushId===9)g.ice[i]=pgClamp(g.ice[i]+.5);
    pgMixCell(g,i,brushId===4?1:brushId===5||brushId===6?0:2,.15);
    g.tag[i]=brushId+1;
    if(!brushId)pgDeform(b,i,-.01*g.scale,0);
    pgDirty(g,i,15);
  }
  if(!brushId)pgSolveSea(b);
}
function pgMeans(b){
  const g=b.pg;let temp=0,ice=0,melt=0,steam=0,glow=0;
  for(let i=0;i<g.n;i++){
    const a=g.topo.area[i]/(4*Math.PI);temp+=a*g.T[i];ice+=a*g.ice[i];
    melt+=a*g.mel[i];steam+=a*g.steam[i];glow+=a*g.glow[i];
  }
  b.T=temp;b.sv.mg=melt;b.sv.wi=ice;b.sv.ev=steam;b.hx=pgClamp(glow);
}
/*P:5F*/ // Seed plates by spherical Voronoi centres. Store centre and Euler vector (rad/Myr).
function pgPlateCount(b){return b.sv.mg>.7||b.T>1800?0:
  b.rE<.55||b.T<210||b.kind==='airless'?1:Math.round(pgClamp(6+b.rE*4,5,16))}
function pgPole(g,x,y,z){
  let k=0,best=-2;
  for(let i=0;i<g.plates;i++){
    const j=i*6,d=g.poles[j]*x+g.poles[j+1]*y+g.poles[j+2]*z;
    if(d>best){best=d;k=i+1}
  }
  return k;
}
function pgPlates(b,g,lazy=false){
  g.plates=pgPlateCount(b);
  for(let i=0;i<g.plates;i++){
    const j=6*i,y=1-(2*i+1)/g.plates,r=Math.sqrt(1-y*y),a=2.39996*i+g.sd,
      rate=g.plates>1?PGK.plateRate*(.55+.45*Math.sin(a*7)**2):0;
    g.poles[j]=r*Math.cos(a);g.poles[j+1]=y;g.poles[j+2]=r*Math.sin(a);
    g.poles[j+3]=Math.sin(a*3)*rate;g.poles[j+4]=Math.cos(a*2)*rate;g.poles[j+5]=Math.sin(a*5)*rate;
  }
  if(lazy)return;
  const p=g.topo.centres;
  for(let i=0;i<g.n;i++)g.pl[i]=pgPole(g,p[i*3],p[3*i+1],p[3*i+2]);
  pgAll(g);
}
function pgMovePoles(g,step){
  const v=g.poles;
  for(let j=0;j<6*g.plates;j+=6){
    const x=v[j],y=v[j+1],z=v[j+2];
    pgUnit(v,j,x+step*(v[j+4]*z-v[j+5]*y),y+step*(v[j+5]*x-v[j+3]*z),z+step*(v[j+3]*y-v[j+4]*x));
  }
}
// Snapshot and result share a transferable working buffer. The authoritative grid
// stays live. All changes to mutable physical fields return as differences.
const PGWork=['T','Tm','h','cr','ag','cx','pl','sil','metal','ins','dT','dM','dh','dc','da','dcx','ds','dm','boundary'];
function pgBuffer(n){
  const buffer=new ArrayBuffer(4*n*PGWork.length),q={buffer};
  for(let i=0;i<PGWork.length;i++)q[PGWork[i]]=new Float32Array(buffer,i*n*4,n);
  q.wet=new Uint8Array(n);q.labels=new Int32Array(n);q.invalid=new Uint8Array(n+1);q.queue=new Int32Array(n);
  q.transfer=[buffer,q.wet.buffer,q.labels.buffer,q.invalid.buffer,q.queue.buffer];
  return q;
}
function pgBegin(b,g){
  g.replate=pgPlateCount(b)!==g.plates;if(g.replate)pgPlates(b,g,true);
  if(!g.data)g.data=pgBuffer(g.n);
  const q=g.data;
  // Split a long visit before transporting. Residual time remains runnable.
  const allowed=1e6*PGK.drift*g.topo.gap/(1.74*PGK.plateRate);
  const fraction=Math.min(1,allowed/Math.max(1e-12,g.years));
  g.dt=g.years*fraction;g.rd=g.wall*fraction;g.years-=g.dt;g.wall-=g.rd;
  g.m=b.m;g.rE=b.rE;g.request=false;g.climate=0;g.at=0;
  loc(b,b.u.uL.value,g.sun);
  q.avg=!(b.tl&&b.rot==null)&&g.dt*365.25*Math.abs((b.rot==null?1:b.rot/.35)/rotP(b))>.5;
  q.dt=g.dt;q.rd=g.rd;q.target=thT(b);q.atm=Math.min(1,b.atm);
  q.heat=g.heat;g.heat=0;q.power=g.power*fraction;g.power-=q.power;
  q.ax=g.axis.x;q.ay=g.axis.y;q.az=g.axis.z;
  for(let i=0;i<g.waves.length;i++){const w=g.waves[i];w.limit=w.r}
  q.cloud=b.cm.material.uniforms.k.value;q.force=g.force;q.radius=PGSC.radius(b);
  q.poles=g.poles;q.plates=g.plates;q.geo=0;q.erosion=0;
  if(g.dt>0){
    // One CFL-limited substep per visit. Carry the remaining geological time.
    g.carry+=g.dt;
    // Do not round away centuries of sub-ULP creep at orbital speeds.
    const yr=g.carry<PGK.geoBatch?0:Math.min(g.carry,PGK.geoSlew*1e6*g.rd,allowed);
    g.carry-=yr;q.geo=yr/1e6;q.erosion=Math.min(PGK.erosionRate,yr/TSC.erosion);
  }
  if(g.plates>1&&q.geo)pgMovePoles(g,q.geo);
  g.meanW=g.meanM=g.meanE=g.meanG=0;
  g.ph=1;
}
function pgSnapshot(g,i,end){
  const q=g.data,t=g.topo,p=t.centres,s=g.sun;
  for(;i<end;i++){
    const x=p[3*i],y=p[3*i+1],z=p[3*i+2],a=t.area[i]/(4*Math.PI);
    const cos=q.avg?Math.sqrt(Math.max(0,1-y*y))/Math.PI:Math.max(0,x*s.x+y*s.y+z*s.z),
      alb=.1+.16*g.ty[i]+.48*g.ice[i]+.14*q.cloud,
      val=Math.pow(.06+cos*(1-pgClamp(alb,0,.92)),.25)*(1-.065*y*y);
    q.ins[i]=val;g.climate+=val*a;
    q.T[i]=g.T[i];q.Tm[i]=g.Tm[i];
    if(!q.baseReady)q.h[i]=g.h[i];
    if(q.wetVersion!==g.ccVersion)q.wet[i]=1-g.ty[i];
    if(g.replate)g.pl[i]=pgPole(g,x,y,z);
    q.cr[i]=g.cr[i];q.cx[i]=g.cx[i];q.ag[i]=g.ag[i];if(!q.platesReady||g.replate)q.pl[i]=g.pl[i];
    if(q.geo){q.sil[i]=g.cm[i*3];q.metal[i]=g.cm[i*3+1]}
  }
  if(end===g.n){q.baseReady=!q.geo;q.platesReady=!q.geo;q.wetVersion=g.ccVersion}
  q.norm=g.climate;
}
// Pure CPU kernel, also embedded in the optional worker.
function pgKernel(q,t,i,end,k,ts){
  const p=t.centres,w=q.poles,limit=k.maxHeat*q.rd;
  const isoRate=1-Math.exp(-q.geo*1e6/ts.tectonic);
  for(;i<end;i++){
    const x=p[3*i],y=p[3*i+1],z=p[3*i+2],a=(q.pl[i]-1)*6,
      moving=q.plates>1&&a>=0&&q.geo>0,
      vx=moving?w[a+4]*z-w[a+5]*y:0,vy=moving?w[a+5]*x-w[a+3]*z:0,vz=moving?w[a+3]*y-w[a+4]*x:0;
    let sum=0,lap=0,slope=0,shear=0,normal=0,sed=0;
    for(let j=t.off[i];j<t.off[i+1];j++){
      const l=t.to[j],b=(q.pl[l]-1)*6,len=t.border[j];
      sum+=len;lap+=len*(q.T[l]-q.T[i]);slope+=len*(q.h[l]-q.h[i]);
      if(q.wet[i]&&!q.wet[l])sed+=len*Math.max(0,q.h[l]-q.h[i]);
      if(!moving||a===b||b<0)continue;
      const dx=vx-w[b+4]*z+w[b+5]*y,dy=vy-w[b+5]*x+w[b+3]*z,dz=vz-w[b+3]*y+w[b+4]*x,
        u=(dx*(p[3*l]-x)+dy*(p[3*l+1]-y)+dz*(p[3*l+2]-z))/t.gap;
      if(Math.abs(u)>Math.abs(normal))normal=u;
      shear=Math.max(shear,Math.sqrt(Math.max(0,dx*dx+dy*dy+dz*dz-u*u)));
    }
    const kind=shear+Math.abs(normal)<1e-10?0:Math.abs(normal)<.45*shear?3:normal>0?1:2;
    q.boundary[i]=kind;
    const f=q.geo*Math.abs(normal)/k.plateRate,wet=q.wet[i],
      tau=(q.T[i]>1500?ts.melt:ts.surf)*(1+wet*ts.oceanHeat),
      tg=q.target*(1+(.75-.38*q.atm)*(q.ins[i]/q.norm-1)),
      cap=1-Math.exp(-q.dt/tau),mix=Math.min(.3,(k.conduct+.1*q.atm+.1*wet)*cap),
      relax=pgClamp(((tg-q.T[i]-q.heat)*.93+.07*(q.Tm[i]-q.T[i]))*cap,-limit,limit);
    q.dT[i]=relax+mix*lap/sum+q.heat+(kind===1?90*f:kind===2?45*f:0);
    q.dM[i]=(q.T[i]-q.Tm[i])*(1-Math.exp(-q.dt/(tau*20)))+.22*q.heat;
    const speed=Math.sqrt(vx*vx+vy*vy+vz*vz),travel=speed*q.geo,blend=pgClamp(travel/t.gap,0,k.drift);
    // Linear semi-Lagrangian reconstruction between departure cell and its
    // upwind neighbour. Pure nearest sampling would stall below half a cell.
    let j=i;
    if(moving&&travel>0){
      const d=pgNearest(t,x-vx*q.geo,y-vy*q.geo,z-vz*q.geo),r=t.gap/speed;
      j=d===i?pgNearest(t,x-vx*r,y-vy*r,z-vz*r):d;
    }
    const age=q.ag[i],crust=q.cr[i],newborn=kind===2&&f>0,
      iso=(crust-(q.cx[i]?35:7))*.16,
      sink=q.cx[i]?0:.3*(Math.sqrt(age+q.geo)-Math.sqrt(age));
    q.dh[i]=blend*(q.h[j]-q.h[i])+q.erosion*(slope+.18*sed)/sum+
      (kind===1?(q.cx[i]?1.8:-1.3)*f:newborn?1.1*f:0)-sink+
      (iso-q.h[i]*.15)*isoRate;
    q.dc[i]=blend*(q.cr[j]-crust)+(kind===1?f*1.6:newborn?(6-crust)*Math.min(.5,f*4):0);
    q.da[i]=newborn?-age*Math.min(1,f*12):q.geo+blend*(q.ag[j]-age);
    q.dcx[i]=newborn&&crust<12?0:q.cx[i];
    q.ds[i]=blend*(q.sil[j]-q.sil[i]);q.dm[i]=blend*(q.metal[j]-q.metal[i]);
  }
}
function pgMerge(b,g,i,end){
  const q=g.data,t=g.topo,p=t.centres,dt=q.dt,rd=q.rd,
    iceRate=Math.min(1-Math.exp(-dt/TSC.ice),rd*.35),
    meltRate=Math.min(1-Math.exp(-dt/TSC.melt),rd*.7),
    steamRate=Math.min(1-Math.exp(-dt/TSC.evap),rd*.5);
  for(;i<end;i++){
    const x=p[3*i],y=p[3*i+1],z=p[3*i+2],mu=x*q.ax+y*q.ay+z*q.az,
      bulge=(1.5*mu*mu-.5)*q.force,area=t.area[i]/(4*Math.PI);
    g.st[i]=Math.abs(bulge);g.strainH[i]=q.radius*PGK.tideSolid*bulge;
    g.tide[i]=q.radius*PGK.tideOcean*bulge;
    let shock=0;
    for(let j=0;j<g.waves.length;j++){
      const w=g.waves[j];if(w.power<.001)continue;
      const d=w.pgxTravel?w.pgxTravel[i]:Math.acos(pgClamp(x*w.dir.x+y*w.dir.y+z*w.dir.z,-1,1));
      if(d>w.prev&&d<=w.limit)shock+=w.power*Math.exp(-d*.8);
    }
    const tidal=Math.min(600*rd,q.power*5*bulge*bulge/Math.max(1e-12,q.force*q.force));
    const prevT=g.T[i];g.T[i]=pgClamp(prevT+q.dT[i]+tidal+shock*280,3,TMAX);
    b.T+=(g.T[i]-prevT)*area;
    g.Tm[i]=pgClamp(g.Tm[i]+q.dM[i]+tidal*.3,3,TMAX);
    const temp=g.T[i],prev=g.mel[i];
    g.ice[i]+=((b.water>0?1-sstep((b.freeze||273)-26,(b.freeze||273)+g.ice[i]*4,temp):0)-g.ice[i])*iceRate;
    g.steam[i]+=(sstep(330-10*g.steam[i],650,temp)-g.steam[i])*steamRate;
    g.mel[i]+=(sstep(PGK.solidus-100*prev,PGK.liquidus,temp)-prev)*meltRate;
    g.glass[i]=pgClamp(g.glass[i]+Math.max(0,prev-g.mel[i])*2-g.glass[i]*q.geo*.04);
    g.dmg[i]=pgClamp(g.dmg[i]*Math.exp(-dt*(.03+sstep(550,1300,temp))/PGK.anneal)+shock*.15+Math.min(rd*.08,dt*g.st[i]*.1));
    const strength=(1-g.dmg[i])*(1-g.mel[i])*(1-.55*sstep(800,PGK.solidus,temp));
    g.ig[i]=Math.min(strength,g.ig[i]+(1-Math.exp(-dt/PGK.anneal)));
    g.dh[i]*=g.mel[i]>.8?0:Math.exp(-dt/(PGK.maxwell*Math.exp(-temp/180)*Math.max(.01,1-g.mel[i])));
    g.glow[i]=pgClamp(g.glow[i]*Math.exp(-Math.min(dt/.15,rd*2))+shock);
    g.h[i]+=q.dh[i];g.cr[i]=pgClamp(g.cr[i]+q.dc[i]+Math.max(0,prev-g.mel[i])*2,1,80);
    g.ag[i]=g.mel[i]>.7?0:Math.max(0,g.ag[i]+q.da[i]);g.cx[i]=q.dcx[i];
    g.cm[3*i]=pgClamp(g.cm[3*i]+q.ds[i]);g.cm[3*i+1]=pgClamp(g.cm[3*i+1]+q.dm[i],0,1-g.cm[3*i]);
    g.cm[3*i+2]=Math.max(0,1-g.cm[3*i]-g.cm[3*i+1]);
    if(g.replate)g.flags[i]&=1;
    if(q.geo&&g.plates>1){g.pl[i]=pgPole(g,x,y,z);g.flags[i]=(g.flags[i]&1)|(q.boundary[i]<<1)}
    /*P:6D*/if(g.pgxMix)pgxDiffuse(g,t,i,dt);
    pgSurface(g,i);pgDirty(g,i,15);
    g.meanW+=g.ice[i]*area;g.meanM+=g.mel[i]*area;
    g.meanE+=g.steam[i]*area;g.meanG+=g.glow[i]*area;
  }
  if(end===g.n){
    b.sv.mg=g.meanM;b.sv.wi=g.meanW;b.sv.ev=g.meanE;b.hx=pgClamp(g.meanG);
    for(let j=0;j<g.waves.length;j++){
      const w=g.waves[j];w.prev=w.limit;if(w.limit>=Math.PI)w.power=0;
    }
  }
}
