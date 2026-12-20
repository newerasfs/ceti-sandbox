/*P:6H*/ // Aim for the requested speed and angular momentum at first contact.
function pgxThrow(t,r,u,angle,mars=false,kind='rock'){
  const b=mk({name:mars?'Марс':('Снаряд '+(++cn)),kind,rE:r,mE:mars ? .107 : kind==='gas'?r*r*2.5:
    kind==='ice'?.9*r*r:kind==='ocean'?.9*r**3:r**3.25,
    atm:kind==='airless'?0:.15,water:kind==='ocean'?1:0}),
    R=t.vr+b.vr,d=R*2.5,mu=G*(t.m+b.m),speed=u*Math.sqrt(2*mu/R),
    v2=speed**2+2*mu*(1/d-1/R),
    vt=speed*Math.sin(angle*Math.PI/180)*R/d,
    n=C.position.clone().sub(t.pos).normalize();
  if(n.lengthSq()<.5)n.set(1,0,0);
  if(mars)n.y=0;if(!n.lengthSq())n.set(1,0,0);n.normalize();
  const x=V3(0,1,0).cross(n).normalize();
  if(x.lengthSq()<.5)x.set(1,0,0);
  b.pos.copy(t.pos).addScaledVector(n,d);
  b.vel.copy(t.vel).addScaledVector(n,-Math.sqrt(Math.max(.000001,v2-vt*vt))).addScaledVector(x,vt);
  b.pgxAim=t;add(b);b.par=t;pgx.slowLeft=6*R/speed;return b;
}
function pgxMoon(t){
  const b=mk({kind:'airless',name:'Луна',rE:.273,mE:.0123,atm:0,tilt:.05,sd:4,rp:27.32}),
    d=t.vr*2.03,v=Math.sqrt(G*(t.m+b.m)/d);
  b.pos.copy(t.pos);b.pos.x+=d;b.vel.copy(t.vel);b.vel.z-=v*.835;b.vel.x-=v*.225;
  add(b);b.par=t;pgx.slowLeft=.08;return b;
}
function pgxRain(t,comet){
  if(nd===MAXD)return;
  const n=Math.min(MAXD-nd,comet?64:MOB?500:1200),d=V3(rnd(-1,1),rnd(-.3,.3),rnd(-1,1)).normalize(),
    c=comet?mkCl(t.pos.clone().addScaledVector(d,t.vr*6),t.vel.clone().addScaledVector(d,-2),t.vr*.14):null;
  for(let i=0;i<n;i++){
    const p=c?c.p:t.pos,v=c?c.v:t.vel;
    pgxP.copy(p).addScaledVector(d,c?0:t.vr*rnd(3,7)).addScaledVector(rball(pgxD),t.vr*(c?.14:1.06));
    pgxV.copy(v).addScaledVector(d,c?0:-rnd(1.3,1.9));
    addD(pgxP,pgxV,rnd(150,300),t.m*(comet?2e-7:i%79?2e-10:1.3e-5),c);
    if(c)pgxDust.cm.set([.25,.04,.71],(nd-1)*3);
  }
}
function pgxResetTimers(){
  const s=pgx.stats;
  s.draw=s.particles=s.rings=s.chunks=s.tides=s.impacts=s.hash=0;
}

// Reproducible launch conditions only. The encounter, orbital capture and
// optical evolution take the same paths as a manual throw.
const impactExamples={
  join:[.89,.91,.93,'Слияние'],graze:[.74,1.75,1.33,'Касательный удар'],
  eject:[.76,2.65,.63,'Сильный удар'],stream:[.09,.97,0,'Приливный поток']
};
function launchExample(t,key){
  if(!t?.pg||!impactExamples[key])return;
  const [radius,u,angle,name]=impactExamples[key],tide=key==='stream';
  const b=mk({name:name+' '+(++cn),kind:'airless',rE:t.rE*radius,
    mE:t.m/3e-6*radius**3*(tide?.17:1),atm:0,water:0,tilt:0,sd:29,rp:1});
  C.updateMatrixWorld();
  const x=V3().setFromMatrixColumn(C.matrixWorld,0).normalize();
  const y=V3().setFromMatrixColumn(C.matrixWorld,1).normalize();
  if(tide)y.lerp(C.getWorldDirection(V3()),.7).normalize();
  const R=t.vr+b.vr,d=tide?1.72*t.vr:1.28*R,mu=G*(t.m+b.m);
  const speed=u*Math.sqrt(2*mu/R),vt=tide?u*Math.sqrt(mu/d):speed*Math.sin(angle)*R/d;
  const vr=tide?0:-Math.sqrt(Math.max(0,speed*speed+2*mu*(1/d-1/R)-vt*vt));
  b.pos.copy(t.pos).addScaledVector(x,d);
  b.vel.copy(t.vel).addScaledVector(x,vr).addScaledVector(y,vt);
  add(b);b.par=t;if(!tide)b.pgxAim=t;
  pgx.slowLeft=6*R/speed;
  say(name+' · '+(tide?'0,97 круговой скорости':u.toLocaleString('ru')+' vₑ'));
  return b;
}
