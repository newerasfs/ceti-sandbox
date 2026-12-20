/*P:6E*/ // Dimensionless differential acceleration at the surface and weak-friction tides.
const pgxRadial=V3(),pgxOrb=V3(),pgxRelative=V3(),pgxTorque=V3();
function pgxSpinFraction(b){
  return Math.min(1,pgx.spin(b).length()/pgx.inertia(b)*b.vr*Math.SQRT2/pgx.escape(b));
}
function pgxRoche(s,p){
  const u=pgxSpinFraction(s),soft=pgClamp(.18+.58*(s.sv.mg||0)+.48*(s.pgxWeak||0)+.45*u*u);
  return p.vr*(1.26+1.18*soft)*Math.cbrt(pgx.rho(p)/pgx.rho(s));
}
function pgxTidal(b,p,rd){if(b.rail&&!b.rail.days)return;
  b.tk=1;b.grp.scale.setScalar(1);
  const g=b.pg,d=p?b.pos.distanceTo(p.pos):Infinity,lim=p?rocheD(b,p):0,
    forcing=p?pgClamp((lim/d)**3):0;
  pgTidal(b,p,forcing);
  if(!p||paused||!rd||!(d>0)||forcing<1e-8)return;
  const h=simClock.dt,mu=G*(b.m+p.m),freq=Math.sqrt(mu/(d*d*d)),
    v=pgxRelative.copy(b.vel).sub(p.vel),n=pgxRadial.copy(b.pos).sub(p.pos).divideScalar(d),
    axis=pgxOrb.crossVectors(n,v).normalize(),L=pgx.spin(b),I=pgx.inertia(b),
    w=L.dot(axis)/I,obl=1-(L.dot(axis)/(L.length()||1))**2,
    e2=pgClamp(1+(v.lengthSq()-2*mu/d)*(v.lengthSq()-v.dot(n)**2)*(d/mu)**2,0,.98),
    lag=pgClamp(w/freq-1,-12,12),radius=b.vr,strain=(p.m/b.m)*(radius/d)**3,
    viscosity=Math.exp(pgClamp((1250-b.T)/350-3*(b.sv.mg||0),-8,8)),
    loss=.001+.04*viscosity/(1+viscosity*viscosity),
    power=(10.5*e2+1.5*obl+1.5*lag*lag)*strain*strain*loss*freq,
    heat=.5*pgx.physicalV(b)**2*1000*power*h;
  g.power+=Math.min(heat,PGK.maxHeat*rd);
  b.pgxTidalK=heat;
  // Exchange spin angular momentum with the orbit. Only the torque normal to
  // the orbital plane is used for spin capture.
  if(!b.rail&&heat>1e-10&&b.rot==null){
    const relax=1-Math.exp(-h*freq*loss*strain*3),
      dl=(freq-w)*I*relax;
    pgxTorque.crossVectors(axis,n).multiplyScalar(dl/d);
    b.vel.addScaledVector(pgxTorque,-1/b.m);p.vel.addScaledVector(pgxTorque,1/p.m);
    L.addScaledVector(axis,dl);
    if(relax>.000001&&b.variant!=='locked'){pgx.rotate(b);b.tl=Math.abs(lag)<.015&&e2<.01}
  }
}
