// The same material grid lives through compaction, fracture, flight and return.
// Each angular neighbourhood has four finite volumes. A radial degree of
// freedom and a tangential displacement are integrated separately per layer.
function initContinuum(b){
  const s=b.shell,g=s.grid,N=g.mass.length;
  g.offset=new Float32Array(3*N);
  g.velocity=new Float32Array(3*N);
  g.radius=new Float32Array(N);
  g.gradient=new Float32Array(N);
  s.contact=V3();s.slip=V3();s.squeeze=0;s.lobe=0;
  for(const c of s.cells){c.strain=0;c.torn=0}
  restRadii(s);
}
function restRadii(s){
  const g=s.grid;
  for(let i=0;i<s.t.n;i++){
    let V=0;
    for(let k=i*4;k<i*4+4;k++){
      V+=g.volume[k];
      g.radius[k]=Math.cbrt(V*4*Math.PI/(s.t.area[i]*s.volume));
    }
  }
}
function contactStrain(b,other,n,sign,depth,v,vn){
  const s=b.shell,esc=pgx.escape(b),ratio=Math.min(1,other.vr/b.vr);
  const w=Math.min(1,other.m/b.m*5)*(.24+.76*Math.sqrt(depth));
  if(w<=s.lobe)return;
  if(!s.active)wakeShell(b,b.vr/esc);
  s.lobe=w;s.squeeze=depth*ratio;
  loc(b,n,s.contact).multiplyScalar(sign);
  loc(b,materialDir.copy(v).addScaledVector(n,-vn),s.slip).multiplyScalar(sign/esc).clampLength(0,1.3);
}
function endStrain(s){s.squeeze=s.lobe=0}
const continuumOffset=V3(),continuumVelocity=V3(),continuumGoal=V3();
function advanceContinuum(b,dt){
  const s=b.shell,g=s.grid;
  restRadii(s);
  for(const c of s.cells){
    const i=c.id,n=c.n,surface=topLayer(g,i),a=n.dot(s.contact),z=n.dot(s.axis);
    // Quadrupolar tide with a compressed neck at contact. Layer compliance
    // controls the lag of the iron core relative to the silicate envelope.
    const facing=Math.max(0,a)**3,body=s.lobe*(.24*(3*a*a-1)-.37*s.squeeze*facing)
      +.51*s.tide*(3*z*z-1);
    let shear=0;
    for(let k=4*i;k<=surface;k++){
      if(!g.mass[k])continue;
      const d=k%4,j=k*3,soft=(d===0?.34:d===1?.79:1)*(.78+.27*g.melt[k]);
      const strain=body*soft,offset=continuumOffset.fromArray(g.offset,j),
        vel=continuumVelocity.fromArray(g.velocity,j);
      const goal=continuumGoal.copy(s.slip).multiplyScalar(s.lobe*(.42*facing+.09*a))
        .addScaledVector(s.axis,.28*s.tide*z).multiplyScalar(soft);
      goal.addScaledVector(n,strain-goal.dot(n));
      if(k>4*i){
        const x=offset.x-g.offset[j-3],y=offset.y-g.offset[j-2],w=offset.z-g.offset[j-1];
        shear=Math.sqrt(x*x+y*y+w*w);goal.x-=.22*x;goal.y-=.22*y;goal.z-=.22*w;
      }
      vel.addScaledVector(goal.sub(offset),dt*19).multiplyScalar(Math.exp(-dt*5.7));
      offset.addScaledVector(vel,dt).clampLength(0,.66).toArray(g.offset,j);
      vel.toArray(g.velocity,j);
      g.gradient[k]=shear;
      if(shear>.045)g.integrity[k]=Math.max(.05,g.integrity[k]-dt*shear*soft);
    }
    c.strain=continuumOffset.fromArray(g.offset,3*surface).dot(n);
    if(shear>.035)c.load=Math.max(c.load,3.8*shear);
  }
}
const flowN=V3(),flowT=V3(),flowQ=V3(),flowV=V3(),flowPos=V3(),flowSide=V3(),flowSpin=V3();
function microBasis(n,t){
  return t.set(0,Math.abs(n.y)<.8?1:0,Math.abs(n.y)<.8?0:1).cross(n).normalize();
}
// Reserve kinetic energy including the recoil of the shrinking primary.
function launchParcel(b,c,k,m,n,vel,height,fine){
  const s=b.shell,M=b.m;
  if(!(m>0&&m<M))return;
  const reduced=m*M/(M-m);
  vel.clampLength(0,Math.sqrt(2*s.energy/reduced));
  s.energy=Math.max(0,s.energy-.5*reduced*vel.lengthSq());
  flowPos.copy(b.pos).addScaledVector(n,height*b.vr);
  emitMaterial(b,c,k,m,flowPos,vel.add(b.vel),fine);
}
function craterChips(b,axis,impactMass,speed,cos,ring=false,side=null){
  const s=b.shell,g=s.grid,seed=pgNearest(s.t,axis),esc=pgx.escape(b),u=speed/esc;
  if(!(impactMass>0&&u>.08))return;
  const width=Math.min(.48,.024+.42*Math.cbrt(impactMass/b.m)),grazing=Math.sqrt(1-cos*cos);
  const total=Math.min(.003*b.m,impactMass*.125*u*u*(.25+.75*cos));
  if(total<1e-15*b.m)return;
  if(ring)s.energy+=.025*impactMass*speed*speed;
  const before=pgx.begin(),count=ring?3:Math.ceil(FRACTURE.spray*(.35+.65*Math.min(1,8*width))*(1+grazing));
  const n=wld(b,axis,flowN).normalize(),t=microBasis(n,flowT);
  if(side)wld(b,side,flowSide);else flowSide.setScalar(0);
  for(let i=0;i<count;i++){
    const q=ringRandom(seed,i+47),r=Math.sqrt(ringRandom(seed,i+861));
    const arm=flowQ.copy(t).applyAxisAngle(n,i*2.399963+.55*q);
    const dir=shellDir.copy(n).addScaledVector(arm,width*r).normalize();
    const c=s.cells[pgNearest(s.t,loc(b,dir,materialDir))],k=topLayer(g,c.id);
    if(k%4===0)continue;
    const m=Math.min(.032*g.mass[k],total/count);
    const v=flowV.copy(arm).multiplyScalar(.45+.93*r)
      .addScaledVector(n,.22+.52*q).addScaledVector(flowSide,.61*grazing)
      .normalize().multiplyScalar(esc*Math.min(2.4,u)*(.29+1.23*q));
    launchParcel(b,c,k,m,dir,v,1.012+width*r*.16,i%5!==0);
  }
  if(s.dirty){updateColumns(b);pgx.rotate(b)}
  s.residual=true;pgx.end('contact spray',before);
}
function beginErosion(b,c,shear){
  const s=b.shell,k=topLayer(s.grid,c.id);
  if(!s.grid.mass[k]||!(k%4)&&!b.pgxBreak)return;
  c.free=true;c.lift=0;c.cursor=0;
  const f=b.pgxBreak||c.tide>1.2&&c.torn>=2?1:pgClamp(.08+.27*shear+.24*c.peak+.19*c.tide+.8*s.grid.gradient[k],.06,1);
  c.slice={k,f,n:b.pgxBreak?Math.min(3,FRACTURE.samples):FRACTURE.samples,
    lag:(k%4?.085:.29)+.33*ringRandom(s.id,k+8),mass:s.grid.mass[k]*f};
}
function erodeColumn(b,c){
  const s=b.shell,g=s.grid,q=c.slice,k=q.k;
  if(c.lift<q.lag+.34*c.cursor/q.n)return;
  if(k!==topLayer(g,c.id)||!g.mass[k]){c.free=false;return}
  const before=pgx.begin(),idx=c.cursor++,key=71*k+idx,rand=ringRandom(s.id,key),esc=pgx.escape(b);
  const n=wld(b,c.n,flowN),t=microBasis(n,flowT).applyAxisAngle(n,idx*2.39996+6.28*rand);
  const offset=wld(b,continuumOffset.fromArray(g.offset,3*k),flowQ);
  n.addScaledVector(offset,.74).addScaledVector(t,s.t.gap*(.12+.39*rand)).normalize();
  const arm=pgx.spin(b),I=pgx.inertia(b);
  const v=flowV.copy(n).multiplyScalar(c.kick*(.48+.16*(k%4))*(.63+.9*rand))
    .addScaledVector(wld(b,c.drift,flowSide),1.24)
    .addScaledVector(wld(b,c.vel,flowSide),.24*b.vr/s.tau)
    .addScaledVector(wld(b,continuumVelocity.fromArray(g.velocity,3*k),flowSide),b.vr/s.tau)
    .addScaledVector(flowSpin.crossVectors(arm,n).clampLength(0,I*esc/b.vr),b.vr/I)
    .addScaledVector(t,Math.min(esc,c.kick)*(.05+.22*rand));
  const m=c.cursor===q.n&&q.f===1?g.mass[k]:Math.min(g.mass[k],q.mass/q.n);
  if(s.host&&s.tide>0)pgx.stats.peels++;
  launchParcel(b,c,k,m,n,v,1.012+Math.max(0,c.strain)+.051*rand,idx===1);
  if(!idx&&b.pg){
    const j=pgSample(b,c.n);pgDeform(b,j,-b.pg.scale*.42*q.f,.9);b.pg.cr[j]=1;b.pg.ag[j]=0;b.pg.pgxMix=1;
  }
  c.mass=b.pgxBreak||topLayer(g,c.id)%4?g.mass[topLayer(g,c.id)]:0;
  c.scar=Math.max(c.scar,q.f);s.residual=true;
  if(c.cursor===q.n||!g.mass[k]){
    c.free=false;c.lift=0;c.extracted=true;c.torn++;
  }
  pgx.end('shear release',before);
}
// Total disruption. Symmetric samples of each surviving volume carry the
// remaining translation and spin exactly, even for an asymmetric core.
function disperseCore(b){
  const before=pgx.begin(),s=b.shell,g=s.grid;
  const speed=Math.sqrt(2*s.energy/b.m),L=pgx.spin(b);
  for(let k=0;k<g.mass.length;k++){
    const m=.5*g.mass[k];if(!m)continue;
    const c=s.cells[k>>2],n=wld(b,c.n,flowN),r=Math.cbrt(g.volume[k]*.5);
    for(let d=0;d<3;d++)shellComp[d]=g.mix[3*k+d];
    for(let sign=-1;sign<=1;sign+=2){
      const p=flowPos.copy(b.pos).addScaledVector(n,sign*b.vr*(.55+.4*ringRandom(s.id,k)));
      const v=flowV.copy(b.vel).addScaledVector(n,sign*speed);
      pgxPacket(b,p,v,m,g.temperature[k],shellComp,true,null,0,flowSpin.copy(L).multiplyScalar(m/b.m),r,g,k);
    }
  }
  pgxRemove(b);pgx.end('dispersed core',before);
}
