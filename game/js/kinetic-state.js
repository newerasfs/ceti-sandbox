/*P:6A*/ // All velocities in the integrator are scene units/yr. Only dimensionless speeds cross into geology.
const pgx={
  dev:false,slow:false,slowLeft:0,worker:true,heat:0,last:null,events:0,failures:0,
  stats:{abrasions:0,secondary:0,contactHeatJ:0,ringHits:0,micro:0,crater:0,basin:0,catastrophic:0,peels:0,accreted:0,returned:0,
    particles:0,rings:0,chunks:0,hash:0,tides:0,impacts:0,draw:0,worker:0,workerFrames:0},
  toAU:km=>km*PGSC.auPerEarth/PGSC.earthKm,
  kg:m=>m*PGSC.solarKg,
  rho:b=>b.m/3e-6/(b.rE**3),
  escape:b=>Math.sqrt(2*G*b.m/b.vr),
  physicalV:b=>Math.sqrt(.0196133*PGSC.gravity(b)*PGSC.radius(b)),
  strength: (g,i)=>g.ig[i]*(1-g.mel[i])*(1-g.dmg[i]),
  inertia:b=>b.shell?.inertia||.4*b.m*b.vr*b.vr,
  // Convert physical rotation frequencies to sandbox frequencies by preserving breakup fraction.
  clock:b=>pgx.escape(b)/pgx.physicalV(b)*PGSC.kmPerSec*PGSC.radius(b)/(AU_KM*b.vr/AU_SCENE),
  spin(b){
    if(!b.pgxL){
      const w=b.star?0:pgTau*365.25/rotP(b)*pgx.clock(b)*(b.rot==null?1:b.rot/.35);
      b.pgxL=V3(-Math.sin(b.tilt),Math.cos(b.tilt),0).multiplyScalar(w*pgx.inertia(b));
    }
    return b.pgxL;
  },
  rotate(b){
    if(b.star)return;
    const L=pgx.spin(b),w=L.length()/pgx.inertia(b);
    b.rp=pgTau*365.25*pgx.clock(b)/Math.max(w,1e-14);
    b.rot=null;b.tl=false;b.pgxAxis=true;
  },
  resize(b,r){
    b.mE=b.m/3e-6;if(b.star)return;
    b.rE=r;b.vr=r*PGSC.auPerEarth;b.mesh.scale.setScalar(b.vr);
    b.u.rr.value=b.vr;
    if(b.pg){b.pg.m=b.m;b.pg.rE=r}
  },
  // Signed mass transfer at its actual position. Translation of origin contributes
  // mu * dr cross dv, even if the primary itself has an orbital velocity.
  transfer(b,m,p,v,L){
    const W=b.m+m,inertial=movingMass(b),k=m/(inertial+m);
    if(!(W>0))throw Error('PG transfer exhausted primary');
    const spin=pgx.spin(b),r=pgxDr.copy(p).sub(b.pos),u=pgxDv.copy(v).sub(b.vel);
    spin.addScaledVector(pgxCross.crossVectors(r,u),k*inertial);
    if(L)spin.addScaledVector(L,m>0?1:-1);
    b.pos.addScaledVector(r,k);b.vel.addScaledVector(u,k);b.m=W;
    if(b.dk)bhSize(b,W);
  },
  totals(){
    resolveAll();
    const a={m:0,p:V3(),x:V3(),L:V3(),kinetic:0,thermal:0,heat:pgx.heat,sp:0,sl:0,sx:0};
    const take=(m,p,v,l,T,I)=>{
      a.m+=m;a.x.addScaledVector(p,m);a.p.addScaledVector(v,m);
      a.kinetic+=.5*m*v.lengthSq()+(I ? .5*l.lengthSq()/I : 0);
      a.thermal+=pgx.kg(m)*1000*T;
      a.L.addScaledVector(pgxCross.crossVectors(p,v),m).add(l);
      a.sp+=m*v.length();a.sl+=m*pgxCross.length()+l.length();a.sx+=m*p.length();
    };
    for(const b of B)take(b.m,b.pos,b.vel,pgx.spin(b),b.T||0,pgx.inertia(b));
    const p=V3(),v=V3(),l=V3();
    for(const f of [pgxDust,FRG])for(let i=0;i<f.count;i++){
      const k=i*3;
      take(f.m[i],p.fromArray(f.p,k),v.fromArray(f.v,k),l.fromArray(f.L,k),f.T[i],.4*f.m[i]*f.r[i]**2);
    }
    return a;
  },
  begin(){return pgx.dev?pgx.totals():null},
  end(name,a){
    pgx.events++;
    if(!a)return;
    const b=pgx.totals(),err=(x,y,n)=>x.distanceTo(y)/Math.max(1e-22,n),
      d=pgx.last={name,mass:Math.abs(b.m-a.m)/a.m,P:err(a.p,b.p,a.sp+b.sp),
        L:err(a.L,b.L,a.sl+b.sl),center:err(a.x,b.x,a.sx+b.sx),
        dK:b.kinetic-a.kinetic,dThermalJ:b.thermal-a.thermal,heatJ:b.heat-a.heat};
    let ok=Math.max(d.mass,d.P,d.L,d.center)<2e-8&&Number.isFinite(d.dK+d.dThermalJ+d.heatJ);
    for(const x of B)if(x.pg)ok=pgAudit(x).ok&&Math.abs(x.pg.m-x.m)<1e-9*x.m&&ok;
    if(!ok){pgx.failures++;throw Error('PG ledger '+JSON.stringify(d))}
  }
};
const pgxDr=V3(),pgxDv=V3(),pgxCross=V3();
function pgxRemove(b,to){
  if(sel===b)select(to||null);
  if(fol===b)fol=to||null;
  for(const a of B)if(a!==b){
    if(a.par===b){a.par=a===to?null:to||null;a.rail=null}
    if(a.tp===b)a.tp=null;
  }
  rm(b);
}
function pgxForget(b){
  if(b.shell?.map)b.shell.map.dispose();
  for(const q of impactLights)if(q.b===b){q.b=null;q.sprite.visible=false}
  for(const x of B)if(x.shell?.host===b)x.shell.host=null;
  const i=GS.indexOf(b);if(i>=0)GS.splice(i,1);
  for(let j=ENC.length-1;j>=0;j--)if(ENC[j].a===b||ENC[j].b===b)ENC.splice(j,1);
  for(const o of B){if(o.tp===b)o.tp=null;if(o.pgxAim===b)o.pgxAim=null}
  pgxUnring(b,false);
  for(const f of [pgxDust,FRG])for(let j=0;j<f.count;j++)if(f.source[j]===b)f.source[j]=null;
  for(let s=0;s<NTR;s++)if(pgxTraceCenter[s]===b){
    if(TX[s]>=0&&TX[s]<MAXD)DI[TX[s]]=-1;
    pgxTraceCenter[s]=null;TX[s]=-1;
  }
  pgxDropCloud(b);
}
