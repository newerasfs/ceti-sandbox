/* js/collisions.js - contact, propagation, deformation and conservative release */
const NHS=MOB?3:6,_bq=new T.Quaternion(),RG={gas:1,ice:1,ocean:.85,rock:.6,cryo:.6,airless:.4};
function bq(b){return _bq.copy(b.grp.quaternion).multiply(b.mesh.quaternion)}
const _hV=V3(),_hL=V3();
function loc(b,v,o){return(o?o.copy(v):v.clone()).applyQuaternion(bq(b).invert())}
function wld(b,v,o){return(o?o.copy(v):v.clone()).applyQuaternion(bq(b))}
function rball(o){const d=o||V3();do d.set(rnd(-1,1),rnd(-1,1),rnd(-1,1));while(d.lengthSq()>1);return d}
// surface hot spots: heat core that spreads + shock ring that crosses the globe (object-space, rotates with the planet)
function addSpot(b,l,o){/*P:5D*/if(b.pg)return pgSpot(b,l,o);let s=null,bd=.4;for(const x of b.hs){const a=Math.acos(Math.min(1,Math.max(-1,x.c.dot(l))));if(a<bd){bd=a;s=x}}
if(!s){if(b.hs.length<NHS)b.hs.push(s={c:l.clone(),E:0,r:o.r,rm:o.rm,rs:0,tau:o.tau,sw:-1,sa:0,swr:0});else{s=b.hs.reduce((x,y)=>x.E<y.E?x:y);s.c.copy(l);s.E=0;s.r=o.r;s.rm=o.rm;s.sw=-1;s.sa=0}}
else s.c.lerp(l,o.E/(s.E+o.E+1e-6)*.6).normalize();
s.E=Math.min(1.6,s.E+o.E);s.r=Math.max(s.r,o.r);s.rm=Math.max(s.rm,o.rm);s.rs=Math.max(s.rs,o.rs||0);s.tau=Math.max(s.tau,o.tau);if(o.sa){s.sw=0;s.sa=o.sa;s.swr=o.swr}}
function heatStep(b,dt){if(!ensureU(b))return;
 /*P:5D*/if(b.pg){
   if(b.hq.size){for(const c of b.hq.values())pgDeposit(b,loc(b,_hV.set(c.x,c.y,c.z).normalize(),_hL),b.m*c.e/12,0,300,0);b.hq.clear()}
   if(b.Tq>1){const x=b.Tq*(1-Math.exp(-dt/((b.t0||.002)*6)));pgGlobal(b,x);b.Tq-=x}
   pgWaves(b.pg,dt);return
 }
if(b.hq.size){const t0=b.t0||(b.vr/Math.sqrt(2*G*Math.max(b.m,1e-12)/Math.max(b.vr,1e-9))||.002);for(const c of b.hq.values())addSpot(b,loc(b,_hV.set(c.x,c.y,c.z).normalize(),_hL),{E:Math.min(.5,c.e),r:.1,rm:.4,rs:.5/t0,tau:25*t0});b.hq.clear()}
if(b.Tq>1){const x=b.Tq*(1-Math.exp(-dt/((b.t0||.002)*6)));b.T+=x;b.Tq-=x}
for(let i=b.hs.length-1;i>=0;i--){const s=b.hs[i];s.E*=Math.exp(-dt/(s.tau||1));if(!(s.E>=0)||!isFinite(s.r)){b.hs.splice(i,1);continue}if(s.r<s.rm)s.r=Math.min(s.rm,s.r+s.rs*dt);if(s.sw>=0){s.sw+=s.swr*dt;s.sa*=Math.exp(-dt*s.swr/2.2);if(s.sw>6.2832||s.sa<.02){s.sw=-1;s.sa=0}}if(s.E<.01&&s.sw<0)b.hs.splice(i,1)}
const A=b.u.hsA.value,Q=b.u.hsB.value;for(let i=0;i<6;i++){const s=i<NHS&&b.hs[i];if(s){A[i].set(s.c.x,s.c.y,s.c.z,Math.min(1.2,s.E/(.08+s.r*s.r)));Q[i].set(s.r,s.sw,s.sa,0)}else{A[i].set(0,0,0,0);Q[i].set(1,-1,0,0)}}}
// One mechanical grid per body, independent of the camera-dependent geology LOD.
// Coordinates are co-rotating radii, velocities are radii per crossing time.
// Core + attached columns account for exactly the mass already in B.
const ENC=[],_eO={E:0,r:.2,rm:.5,rs:0,tau:.06},impactAxis=V3(),impactVel=V3(),impactArm=V3();
function makeShell(b){
  const t=pgTopology(-1,0),cells=[],bonds=[];
  for(let i=0;i<t.n;i++){
    const n=V3().fromArray(t.centres,3*i);
    cells.push({n,pos:n.clone(),vel:V3(),force:V3(),drift:V3(),mass:0,links:[],load:0,
      peak:0,tide:0,heat:0,scar:0,lift:0,broken:0,free:false,kick:0});
  }
  for(let i=0;i<t.n;i++)for(let k=t.off[i];k<t.off[i+1];k++){
    const j=t.to[k];if(j<i)continue;
    const a=cells[i],z=cells[j],bond={a,z,rest:a.n.distanceTo(z.n),stress:0,broken:false,
      strength:FRACTURE.strength*(.85+.29*(.5+.5*Math.sin(i*42.13+j*3.93+b.u.sd.value)))};
    a.links.push(bond);z.links.push(bond);bonds.push(bond);
  }
  b.shell={t,cells,bonds,fronts:[],focus:-1,axis:V3(),active:false,
    tide:0,core:0,total:0,time:0,energy:0,broken:0};
  makeMaterial(b);initContinuum(b);rebuildShell(b);
}
function rebuildShell(b){
  const s=b.shell;
  s.broken=0;s.energy=0;
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i];
    const k=topLayer(s.grid,i);c.mass=k%4||b.pgxBreak?s.grid.mass[k]:0;
    c.pos.copy(c.n);c.vel.setScalar(0);c.drift.setScalar(0);c.free=false;
    c.load=c.peak=c.tide=c.heat=c.lift=c.broken=c.kick=0;
    c.scar=s.grid.damage[i]*.32;c.extracted=false;c.cursor=0;c.lift=0;c.slice=null;
  }
  for(const e of s.bonds){e.stress=0;e.broken=false}
}
function wakeShell(b,tau){
  const s=b.shell;s.tau=Math.max(1e-7,s.active?Math.min(s.tau,tau):tau);
  if(!s.active){
    s.time=0;
    for(const c of s.cells)c.cohesion=b.pg ? .8+.2*pgx.strength(b.pg,pgSample(b,c.n)) : 1;
  }
  s.active=true;s.wait=0;syncMaterial(b);
}
// Energy is specific to the struck body, in units of surface binding energy.
// Distance of first arrival is measured from the nearest patch, so even a
// sub-cell projectile immediately loads the contact column and no other one.
function shock(b,n,tangent,speed,cos,otherMass,radius,tau,forced=false){
  const s=b.shell,esc=pgx.escape(b),q=otherMass/b.m,r=radius/b.vr,
    u=speed/esc,work=u*u*q/(1+q),normal=cos*cos,incidence=.065+.935*normal,
    bulk=forced?10:Math.min(10,2.52*work*incidence),
    local=forced?3:Math.min(5,2.7*work/(.001+.15*Math.min(1,r*r))*(.32+.68*cos)),
    reach=pgClamp(.08+Math.min(1,r)*(.56+.36*cos)+.09*Math.sqrt(work),.1,1.28),
    l=loc(b,n).normalize(),side=loc(b,tangent),seed=pgNearest(s.t,l);
  // Fractional loss tracks coupled energy per unit binding energy.
  if(b.atm>0&&bulk>.0001){
    b.atm*=Math.exp(-bulk);
    if(b.atm<1.e-6)b.atm=0;
    heatK(b,Math.min(1500,bulk*esc*esc*PGSC.kmPerSec**2*1e6*.008/1000));
  }
  wakeShell(b,tau);
  const energy=.5*b.m*esc*esc*work*incidence;
  if(!forced&&r<.28&&u>.12){
    thermalPulse(b,l,energy*pgx.kg(1)*(PGSC.kmPerSec*1000)**2*.34,Math.max(.05,r*1.6));

    if(b.pg)pgDeform(b,pgSample(b,l),-b.pg.scale*Math.min(.55,.02+u*r),Math.min(.92,.08+u*r));
  }
  const gap=Math.acos(pgClamp(s.cells[seed].n.dot(l),-1,1)),travel=new Float32Array(s.t.n);
  for(let i=0;i<travel.length;i++){
    const d=Math.acos(pgClamp(s.cells[i].n.dot(l),-1,1));
    travel[i]=i===seed?0:Math.max(s.t.gap*.42,d-gap*.65);
  }
  const front={age:0,l,side,speed,cos,bulk,local,reach,travel};
  if(s.fronts.length>=4)s.fronts.sort((a,b)=>a.age-b.age).pop();
  s.fronts.push(front);
  s.cells[seed].heat=Math.max(s.cells[seed].heat,pgClamp(.32*(bulk+local)));
  s.energy+=energy*.26;
  if(!forced&&u>.12){
    if(r>=.28)thermalPulse(b,l,pgx.kg(energy)*(PGSC.kmPerSec*1000)**2*.09,reach*.31);
    craterChips(b,l,otherMass,speed,cos,false,side);
  }
  const amplitude=pgClamp(.3*(bulk+local)),a=pgClamp(.75*r+.06,.055,.56);
  if(amplitude>.001){
    addSpot(b,l,{E:.35*amplitude,r:a,rm:1.55*a,rs:.15/tau,tau:5*tau,sa:.24*amplitude,swr:FRACTURE.waveSpeed/tau});
    if(b.pg){
      const c=pgSample(b,l);
      if(b.water&&amplitude>.18)pgxWave(b,c,Math.min(14,amplitude*11));
      b.pg.mark.copy(l);b.pg.marked=true;
    }
  }
  return bulk;
}
function shatter(b,p,v,speed){
  if(!b||b.star||b.pgxBreak)return;
  const n=C.position.clone().sub(b.pos).normalize();if(!n.lengthSq())n.set(1,0,0);
  const t=b.vr/pgx.escape(b);
  b.pgxBreak={mass:b.m};b.t0=t;
  shock(b,n,ZERO,Math.max(3*pgx.escape(b),speed),1,b.m,b.vr,t,true);
  impactLight(b,n,b.vr,t,1);pgx.slowLeft=5*t;
}
// Stars and planets now share the same radius scale.
function stellarRoche(radius,mass,star){
  return 2.44*radius*Math.cbrt(star.m/mass);
}
function rocheD(s,big){
  if(embeddedMoon(s,big))return 0;
  if(s.pg&&!big.star)return pgxRoche(s,big);
  return big.star?stellarRoche(s.vr,s.m,big):2*s.vr*Math.cbrt(big.m/s.m);
}
function stretchShell(b,p,d,h){
  if(b.rail||b.pgxBreak||p.m<=b.m||d<=0)return;
  const lim=rocheD(b,p);if(d>=lim||d<=b.vr+p.vr)return;
  const s=b.shell,depth=1-d/lim,tau=b.vr/pgx.escape(b);
  wakeShell(b,tau);
  if(depth>s.tide){
    s.tide=depth;s.host=p;
    loc(b,impactAxis.copy(p.pos).sub(b.pos).normalize(),s.axis);
  }
  s.tidalTime=(s.tidalTime||0)+h;
}
function encFind(a,b){
  for(const e of ENC)if(e.a===a&&e.b===b||e.a===b&&e.b===a)return e;
}
function encOpen(a,b,n){
  const v=b.vel.clone().sub(a.vel),speed=v.length(),vn=v.dot(n),
    cos=pgClamp(-vn/(speed||1)),side=v.addScaledVector(n,-vn).normalize(),
    R=a.vr+b.vr,ves=Math.sqrt(2*G*(a.m+b.m)/R),
    tau=R/Math.max(ves,speed),sm=(!!a.star===!!b.star?a.m>=b.m:!!a.star)?b:a,big=sm===b?a:b,
    e={a,b,big,sm,t0:tau,age:0,away:0,radius:sm.vr,feed:false,
      boundSteps:0,stable:0,ratio:sm.m/big.m,dissipated:0,cos,incidence:speed/ves};
  ENC.push(e);
  if(a.rail)a.rail=null;if(b.rail)b.rail=null;
  if(a.star||b.star)return e;
  const Q=.5*a.m*b.m/(a.m+b.m)*speed*speed*(.05+.95*cos*cos);
  const binding=.6*G*(a.m*a.m/a.vr+b.m*b.m/b.vr);
  if(Q>binding*2.7){
    a.pgxBreak={mass:a.m};b.pgxBreak={mass:b.m};e.disrupted=true;
  }
  a.t0=b.t0=tau;pgx.slowLeft=Math.max(pgx.slowLeft,6*tau);
  const x=shock(a,n,side,speed,cos,b.m,b.vr,tau),
    y=shock(b,n.clone().negate(),side.negate(),speed,cos,a.m,a.vr,tau);
  const dir=big===a?n:n.clone().negate(),power=pgClamp(speed/ves*(.25+.75*cos));
  pgx.stats[Math.min(x,y)>1.5?'catastrophic':sm.vr<big.vr*.22?'crater':'basin']++;
  pgxRingShock(big,dir,Math.min(x,y));
  pgxRingShock(sm,impactArm.copy(dir).negate(),Math.min(x,y));
  if(power>.02){
    impactLight(big,dir,sm.vr,tau,power);
    pgxPlume(big,loc(big,dir),pgClamp(sm.vr/big.vr,.025,.7)*power,big.water>.25);
  }
  return e;
}
// Transfer only the material advected into the larger body during this step.
// The shrinking last core is retired only below the surface.
function accrete(e,h,d){
  const b=e.big,s=e.sm,R=b.vr;
  if(b.star&&s.star){
    pgx.transfer(b,s.m,s.pos,s.vel,pgx.spin(s));pgxRemove(s,b);return;
  }
  const f=pgClamp(h/e.t0,0,.09),r=s.vr,
    depth=pgClamp((R+r-d)/Math.max(r,1e-14)),
    next=Math.max(0,r-e.radius*f*(.12+.55*depth)),
    end=next<.008*e.radius&&d+r<R,
    part=end?1:Math.min(.24,1-(next/r)**3),m=s.m*part;
  if(!(m>0))return;
  const before=pgx.begin(),k=m/(b.m+m),spin=materialSpin.copy(pgx.spin(s)).multiplyScalar(part);
  const volume=flowMaterial(e,part);
  pgx.transfer(b,m,s.pos,s.vel,spin);
  if(!b.star){
    if(b.kind!=='cryo')b.water+=(s.water-b.water)*k;
    b.atm+=(s.atm-b.atm)*k;b.Ti+=(s.Ti-b.Ti)*k;
    pgx.resize(b,Math.cbrt(b.vr**3+volume)/PGSC.auPerEarth);
    updateColumns(b);pgx.rotate(b);
    if(b.pg)b.pg.pgxMix=1;
  }
  if(end){
    pgxRemove(s,b);

  }else{
    s.m-=m;pgx.spin(s).sub(spin);updateColumns(s);
    pgx.resize(s,Math.cbrt(s.shell.volume)/PGSC.auPerEarth);
  }
  pgx.end('accrete core',before);
}
function press(e,h,d,n){
  const {a,b,t0}=e,M=a.m+b.m,mu=a.m*b.m/M,
    v=impactVel.copy(b.vel).sub(a.vel),vn=v.dot(n),v2=v.lengthSq(),
    depth=pgClamp((a.vr+b.vr-d)/(2*Math.min(a.vr,b.vr))),
    speed=Math.sqrt(2*G*M/(a.vr+b.vr)),dt=Math.min(.18,h/t0);
  e.age+=dt;e.away=0;
  if(!a.star&&!b.star){
    contactStrain(a,b,n,1,depth,v,vn);
    contactStrain(b,a,n,-1,depth,v,vn);
  }
  // Specific two-body energy with the same linear interior force as KDK.
  const R=a.vr+b.vr,U=d>R?-G*M/d:-.5*G*M/R*(3-(d/R)**2);
  e.energy=mu*(.5*v2+U);
  if(e.energy<0&&v2<.68*speed*speed&&depth>.025&&!e.disrupted){
    e.boundSteps++;e.stable+=dt;
  }else{e.boundSteps=0;e.stable=0;e.feed=false}
  if(e.boundSteps>=5&&e.stable>.38&&e.age>.65)e.feed=true;
  const graze=e.cos<.46&&e.incidence>1,weak=e.disrupted||graze;
  const target=e.feed?-Math.min(.46*speed,d/(1.2*t0)):.24*speed*depth,
    en=1-Math.exp(-dt*(weak?.14:3.4+3*depth)),et=1-Math.exp(-dt*(e.feed?3:weak?.022:.1+1.5*depth)),
    dv=v.multiplyScalar(-et).addScaledVector(n,et*vn+en*(target-vn));
  a.vel.addScaledVector(dv,-b.m/M);b.vel.addScaledVector(dv,a.m/M);
  impactArm.crossVectors(shellDelta.subVectors(b.pos,a.pos),dv).multiplyScalar(-.5*mu);
  const lost=.5*mu*Math.max(0,v2-a.vel.distanceToSquared(b.vel));
  e.dissipated+=lost;
  pgx.spin(a).add(impactArm);pgx.spin(b).add(impactArm);
  if(lost>0)for(let j=0;j<2;j++){
    const x=j?b:a;
    if(x.star)continue;
    const work=lost/(M*phiE(x));
    const axis=loc(x,n,materialDir);if(j)axis.negate();
    thermalPulse(x,axis,pgx.kg(lost)*(PGSC.kmPerSec*1000)**2*.42*x.m/M,
      pgClamp(e.radius/x.vr*(.31+.64*depth),.06,.92));
    x.vapour=(x.vapour||0)+work*(1.9+6*x.water);
  }
  if(e.feed&&e.age>1.05+.85*(1-e.cos))accrete(e,h,d);
}
function coll(h){
  // Conservative receiver bounds independent of sweep contacts. For a
  // gridded planet pgxRoche uses density and softness <= 1, for stars
  // and simple shells rocheD uses the mass ratio. Refit after a contact.
  let bounds=B.length>=16,largest=0,dense=0;
  if(bounds){
    for(const b of B){
      largest=Math.max(largest,b.m);
      if(!b.star&&b.rE>0)dense=Math.max(dense,b.vr*Math.cbrt(pgx.rho(b)));
      else if(!b.star&&b.pg){bounds=false;break}
    }
    for(const b of B)if(!b.star){
      b.tidalReach=2.45*Math.max(b.vr*Math.cbrt(largest/b.m),b.pg?dense/Math.cbrt(pgx.rho(b)):0);
    }
  }
  for(let k=ENC.length-1;k>=0;k--){
    const e=ENC[k];e.away+=h;
    if(e.away>1.4*e.t0)ENC.splice(k,1);
  }
  const old=impactArm,n=impactAxis,delta=impactVel;
  for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){
    const a=B[i],b=B[j];
    if(a.rail?.host===b||b.rail?.host===a||a.rail&&b.rail&&a.rail.host===b.rail.host)continue;
    const R=a.vr*(a.tp===b?a.tk||1:1)+b.vr*(b.tp===a?b.tk||1:1);
    // Sweep the actual drift segment, including high warp and small projectiles.
    delta.subVectors(b.flight?.drift||ZERO,a.flight?.drift||ZERO);
    n.copy(b.pos).sub(a.pos);
    if(bounds){
      const tide=Math.max(a.star?0:a.tidalReach,b.star?0:b.tidalReach);
      // The segment cannot reach R if even one component remains outside.
      // Independently require that the final separation excludes all tides.
      if(Math.abs(n.x)>Math.max(tide,R+Math.abs(delta.x))*1.000000000001||
         Math.abs(n.y)>Math.max(tide,R+Math.abs(delta.y))*1.000000000001||
         Math.abs(n.z)>Math.max(tide,R+Math.abs(delta.z))*1.000000000001)continue;
    }
    const d=n.length();
    old.copy(n).sub(delta);
    const A=delta.lengthSq(),D=old.dot(delta),F=old.lengthSq()-R*R,disc=D*D-A*F,
      t=F<=0?0:A>0&&D<0&&disc>=0?F/(-D+Math.sqrt(disc)):2;
    if(d>R&&t>1){
      if(!a.star)stretchShell(a,b,d,h);
      if(!b.star)stretchShell(b,a,d,h);
      continue;
    }
    let e=encFind(a,b);
    if(!e&&t<=1)n.copy(old).addScaledVector(delta,t);
    if(n.lengthSq()<1e-24)n.copy(a.vel).sub(b.vel);
    if(n.lengthSq()<1e-24)n.set(1,0,0);n.normalize();
    if(!e)e=encOpen(a,b,n);
    const count=B.length;
    bounds=false; // press can transfer mass and resize both bodies
    press(e,h,d,n);
    if(count!==B.length)return;
  }
}
const shellDelta=V3(),shellDir=V3(),shellComp=new Float32Array(3);
function advanceShell(b,h,rd){
  const s=b.shell;
  if(!s.active)return;
  syncMaterial(b);
  const dt=Math.min(.115,h/s.tau),esc=pgx.escape(b);
  if(!(dt>0))return;
  s.time+=dt;advanceContinuum(b,dt);
  const tide=s.tide,tick=s.tidalTime||0;
  if(tide>0)s.energy+=b.m*esc*esc*tide*Math.min(.12,tick/s.tau);
  for(const w of s.fronts)w.age+=dt;
  for(let i=0;i<s.cells.length;i++){
    const c=s.cells[i];c.heat*=Math.exp(-dt*.47);c.scar*=Math.exp(-dt*.62);
    c.load*=Math.exp(-dt*2.7);c.tide=0;
    if(!c.mass){
      // The new mantle floor subsides behind the lifting column.
      c.pos.lerp(shellDelta.copy(c.n).multiplyScalar(1-.15*c.scar),1-Math.exp(-7*dt));
      continue;
    }
    for(const w of s.fronts){
      const d=w.travel[i],age=w.age-d/FRACTURE.waveSpeed;
      if(age<=0||age>1.36)continue;
      const focus=Math.exp(-1.6*(d/w.reach)**2),
        power=w.bulk*Math.exp(-d*.34)+w.local*focus,
        load=power*sstep(0,.27,age)*(1-sstep(.29,1.36,age));
      c.load=Math.max(c.load,load);
      c.heat=Math.max(c.heat,pgClamp((.12+.42*focus)*load));
      if(load>c.peak){
        c.peak=load;
        c.kick=w.speed*(.16+.48*focus+.21*w.cos)*Math.sqrt(load/(.7+load));
        c.drift.copy(w.side).multiplyScalar(w.speed*.36*Math.sqrt(1-w.cos*w.cos)*focus);
      }
    }
    const axial=c.n.dot(s.axis);
    c.tide=tide*(2.45+5*tide)*Math.max(0,1.6*axial*axial-.6)*FRACTURE.tidal;
    if(c.tide>c.load)c.kick=Math.max(c.kick,esc*(.44+.56*tide));
    if(c.free){c.lift+=dt;c.scar=sstep(0,.34,c.lift)}
    const strain=pgClamp(c.load*.48),push=c.free?.09*sstep(0,.38,c.lift):
      -.13*strain+.086*pgClamp(c.tide)+.05*pgClamp(c.peak)*Math.exp(-c.load*3);
    c.force.copy(c.n).multiplyScalar(1+push+c.strain).sub(c.pos).multiplyScalar(54)
      .addScaledVector(c.vel,-9).addScaledVector(c.drift,.9/Math.max(esc,c.drift.length()));
    c.peak*=Math.exp(-dt*.32);
  }
  relaxMaterial(b,dt);
  // One undirected spring per shared Voronoi edge. Compression, shear and the
  // differential tide load it. Damage cannot advance ahead of first arrival.
  for(const e of s.bonds){
    if(e.broken)continue;
    const a=e.a,z=e.z,v=shellDelta.copy(z.pos).sub(a.pos),
      strain=(v.length()-e.rest)/e.rest;
    v.normalize().multiplyScalar(FRACTURE.stiffness*strain*e.rest);
    a.force.add(v);z.force.sub(v);
    const x=a.load+a.tide,y=z.load+z.tide,
      demand=.74*Math.max(x,y)+.26*Math.min(x,y)+1.55*Math.abs(strain)+.4*a.vel.distanceTo(z.vel);
    // Even a very short, energetic impulse takes finite time to open a crack.
    const build=(demand-e.stress)*(1-Math.exp(-dt*(demand>e.stress?5.8:1.75)));
    e.stress+=Math.min(build,dt*4.8*e.strength*FR);
    const material=Math.min(s.grid.strength[topLayer(s.grid,a.id)],s.grid.strength[topLayer(s.grid,z.id)]);
    const limit=e.strength*FR*(.64+.36*material)*Math.min(a.cohesion,z.cohesion)*(1-.25*Math.max(a.heat,z.heat)-.19*(b.sv.mg||0));
    if(e.stress>limit&&s.time>.16){
      e.broken=true;a.broken++;z.broken++;s.broken++;
    }
  }
  let pending=false;

  for(const c of s.cells){
    if(b.pgxBreak&&b.m<=b.pgxBreak.mass*.015)break;
    if(!c.mass)continue;
    c.vel.addScaledVector(c.force,dt).clampLength(0,1.1);c.pos.addScaledVector(c.vel,dt);
    const shear=c.broken/c.links.length;
    const strip=(shear>.48&&c.peak+c.tide>.48||c.tide>1.05||shear>=1);
    if(strip&&!c.free&&(!c.extracted||b.pgxBreak||c.tide>1.2)){
      beginErosion(b,c,shear);
    }
    if(c.free){
      pending=true;
      erodeColumn(b,c);
    }
    c.drift.multiplyScalar(Math.exp(-dt*1.6));
  }
  if(s.dirty){updateColumns(b);pgx.rotate(b)}
  for(let i=s.fronts.length-1;i>=0;i--)
    if(s.fronts[i].age>Math.PI/FRACTURE.waveSpeed+1.4)s.fronts.splice(i,1);
  if(s.heat>0){
    const k=Math.min(6000,s.heat)*(1-Math.exp(-dt*1.45));s.heat-=k;heatK(b,k);
    if(s.heat<.1)s.heat=0;
  }
  if(!pending&&!s.fronts.length&&!tide&&!s.lobe)s.wait+=dt;else s.wait=0;
  endStrain(s);s.tide=s.tidalTime=0;
  b.pgxWeak=s.broken/s.bonds.length;
  if(b.pgxBreak&&(s.wait>1||b.m<=b.pgxBreak.mass*.015)){
    if(b.m<=b.pgxBreak.mass*.015){
      disperseCore(b);return;
    }
    rebuildShell(b);shock(b,V3(0,1,0),ZERO,3*esc,1,b.m,b.vr,s.tau,true);
  }
  if(s.wait>8&&!s.heat){
    s.active=false;s.host=null;b.pgxWeak=0;s.version++;s.cooling=true;
    s.grid.state.fill(CELL.BOUND);s.focus=-1;
    b.u.faults.value=s.residual?1:0;
    rebuildShell(b);
  }
}
function impStep(dt,rd=1/60){
  if(!(dt>0))return;
  for(let i=B.length-1;i>=0;i--){
    const b=B[i];if(b.star)continue;
    if(b.pg?.surge)pgxSurge(b,dt);
    advanceShell(b,dt,rd);
  }

}
function encPer(b){
  const p=par(b);return p&&p.m>0?pgTau*Math.sqrt(p.pos.distanceTo(b.pos)**3/(G*p.m)):1;
}
// A compact interpolation stencil avoids steps at Voronoi boundaries.
// Shared by all bodies. The octahedral atlas has no polar singularities.
let faultLookup;
function faultTable(t){
  const size=MOB?96:160,n=size*size,ids=new Uint16Array(n*4),weights=new Float32Array(n*4),dir=V3();
  for(let i=0;i<n;i++){
    const x=2*(i%size+.5)/size-1,y=2*((i/size|0)+.5)/size-1,z=1-Math.abs(x)-Math.abs(y);
    dir.set(x,y,z);
    if(z<0)dir.set(Math.sign(x)*(1-Math.abs(y)),Math.sign(y)*(1-Math.abs(x)),z);
    dir.normalize();
    const id=pgNearest(t,dir),a=4*i;
    for(let k=t.off[id]-1;k<t.off[id+1];k++){
      const j=k<t.off[id]?id:t.to[k],p=shellDir.fromArray(t.centres,3*j);
      const w=Math.max(0,1-p.distanceToSquared(dir)/(1.78*t.gap*t.gap))**3;
      for(let d=a;d<a+4;d++)if(w>weights[d]){
        for(let l=a+3;l>d;l--){ids[l]=ids[l-1];weights[l]=weights[l-1]}
        ids[d]=j;weights[d]=w;break;
      }
    }
    const sum=weights[a]+weights[a+1]+weights[a+2]+weights[a+3];
    for(let l=a;l<a+4;l++)weights[l]/=sum||1;
  }
  return {size,ids,weights};
}
function shellView(b){
  const s=b.shell;
  if(!s.active&&!s.residual||s.painted===s.version)return;
  s.painted=s.version;
  const {size,ids,weights}=faultLookup||(faultLookup=faultTable(s.t));
  if(!s.map){
    s.map=new T.DataTexture(new Uint8Array(size*size*4),size,size,T.RGBAFormat);
    s.map.minFilter=s.map.magFilter=T.LinearFilter;s.map.generateMipmaps=false;
    b.u.faultMap.value=s.map;
  }
  const pixels=s.map.image.data;
  let max=0;
  const spin=pgxSpinFraction(b),pole=loc(b,shellDelta.copy(pgx.spin(b)).normalize(),shellDelta);
  for(const c of s.cells){
    const bulge=s.active?.055*spin*spin*(1-3*c.n.dot(pole)**2):0;
    const k=topLayer(s.grid,c.id),d=k%4;
    c.layer=d===0?1:d===1?.5:0;
    c.temp=Math.min(5400,Math.max(c.heat*2350,s.grid.temperature[k]));
    c.depth=c.pos.dot(c.n)-1+s.grid.subsidence[c.id]+bulge;
    if(s.active)c.depth+=.28*pgClamp(s.grid.radius[k]-1,-.38,.23);
    c.depth=pgClamp(c.depth,-.46,.51);
    c.fracture=Math.max(c.scar,c.broken/c.links.length)*Math.max(c.heat,Math.min(1,c.load+c.tide+c.scar));
    if(Math.abs(c.depth)>max){
      max=Math.abs(c.depth);b.u.dent.value.set(c.n.x,c.n.y,c.n.z,c.depth);
    }
  }
  for(let k=0;k<ids.length;k+=4){
    let h=0,T=0,wear=0,layer=0;
    for(let i=k;i<k+4;i++){
      const c=s.cells[ids[i]],w=weights[i];
      h+=c.depth*w;T+=c.temp*w;wear+=c.fracture*w;layer+=w*c.layer;
    }
    pixels[k]=Math.round(128+245*h);pixels[k+1]=Math.round(T*255/5400);
    pixels[k+2]=Math.round(255*pgClamp(wear));pixels[k+3]=Math.round(255*layer);
  }
  s.map.needsUpdate=true;b.u.faults.value=s.residual?1:1-sstep(5,8,s.wait);
}
const impactLights=[];
function impactLight(b,n,r,t,power){
  let q=impactLights.find(x=>!x.b);
  if(!q&&impactLights.length<5){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:GT,color:0xffdba0,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false}));
    S.add(sprite);q={sprite,n:V3()};impactLights.push(q);
  }
  if(!q)return;
  q.n.copy(n);q.b=b;q.size=Math.sqrt(Math.min(r,b.vr)*b.vr)*(.78+power);
  q.age=0;q.duration=t*.48;q.power=power;
}
function drawFlashes(dt){
  for(const q of impactLights){
    if(!q.b)continue;
    const b=q.b,s=q.sprite,t=q.age;
    s.position.copy(b.pos).addScaledVector(q.n,b.vr*1.025);
    // A photospheric flash extends just above the two touching limbs.
    s.position.addScaledVector(shellDelta.copy(C.position).sub(s.position).normalize(),q.size*.29);
    s.scale.setScalar(q.size*(1+1.6*t));s.material.opacity=q.power*(1-t)**2;
    s.visible=t<1;
    if(!s.visible)q.b=null;
    if(dt>0)q.age+=Math.min(.24,dt/q.duration);
  }
}
