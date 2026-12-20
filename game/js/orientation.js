/* js/orientation.js - Planet orientation: tidal deformation, rotation periods, tidal locking
 * Defines: XA, TQ, IQ, EKT, TDH, tidalHeat, tidal, rotP, rotStep
 * Needs:   data.js (RP), bodies.js (par, heatK), collisions.js (RG, NHS, loc, addSpot), state.js (paused, speed, fc)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
const pgxZ=V3(0,0,1),XA=V3(1,0,0),TQ=new T.Quaternion();
const IQ=new T.Quaternion(),_tV=V3(),_rD=V3(),_rM=new T.Matrix4();/*P:1H*/ // cached scratch: tidal/rotStep zero per-frame allocations
/*P:2A*/ // tidal strain heating: dT = TDH*(tk-1)^2*s^2*dt via heatK (interior; the surface follows through the thT leak, so no extra Tq), plus hx glow and strain hot spots at the two bulges. TDH TUNABLE (K/yr at unit strain power)
const EKT=.01,TDH=1e5,_tL=V3(),_tO={E:0,r:.35,rm:.5,rs:0,tau:.25};
function tidalHeat(b,k,s,p,rd){/*P:5E*/if(b.pg)return pgxTidal(b,p,rd);const dt=simClock.dt;if(!(dt>0)||!p||!(k>1)||!(s>0))return;const e=k-1,P=e*e*s*s;if(!(P>1e-12)||!isFinite(P))return;// tk==1 or dt==0 -> no heat
heatK(b,TDH*P*dt);
const hx=Math.min(1,3*P),h0=b.hx>0?b.hx:0;if(hx>h0)b.hx=h0+Math.min(hx-h0,4*rd);// glow follows strain; real-time slew up, thermo decays hx in sim time
const ET=Math.min(.8,4*P);if(ET<.03)return;_tL.copy(p.pos).sub(b.pos).normalize();if(fc&1)_tL.negate();loc(b,_tL,_tL);// alternate sub-planet / anti-planet bulge
let E=0,mn=9;for(const x of b.hs){if(x.E<mn)mn=x.E;if(x.c.dot(_tL)>.92&&x.E>E)E=x.E}
const need=ET-E;if(need<.02||(b.hs.length>=NHS&&E===0&&mn>=ET))return;// spot rises to the strain target (real-time slew), decays in sim time in heatStep; never evicts a stronger impact spot
_tO.E=Math.min(need,Math.max(.02,2*rd));addSpot(b,_tL,_tO)}
function tidal(b,rd){
 // The observed shape already contains the tidal bulge. Stretching twice
 // also rotates the ridge away from the equatorial plane.
 if(b.rail&&b.u.ridge.value){b.tp=b.rail.host;return}
 let p=null,bq2=0;for(const o of B){if(o===b||o.m<b.m*.01)continue;const q=o.m/b.pos.distanceToSquared(o.pos)**1.5;if(q>bq2){bq2=q;p=o}}
let s=0;b.tp=p;/*P:6E*/if(b.pg){tidalHeat(b,1,0,p,rd);return}if(p){const d=b.pos.distanceTo(p.pos);s=1-Math.exp(-1.4*(RG[b.kind]||.6)*Math.pow(rocheD(b,p)/d,3));if(p.star)s=Math.max(s,Math.min(.9,Math.pow((p.vr+b.vr*.5)*2.2/d,8)));
TQ.setFromUnitVectors(XA,_tV.copy(p.pos).sub(b.pos).normalize());if(s>.02)b.grp.quaternion.slerp(TQ,.25);else b.grp.quaternion.slerp(IQ,.1)}else b.grp.quaternion.slerp(IQ,.1);
/*P:2C*/ // encounter stretch b.ek (default 0, set by encStep, clamped 0..1) decays in sim time (EKT yr) and adds ek/1.2 to the strain s, so tk target and tidalHeat's (tk-1)^2*s^2 rise together; ek=0 -> identical to 2A
if(!(b.ek>0))b.ek=0;else{const dE=simClock.dt;b.ek=Math.min(1,b.ek)*Math.exp(-dE/EKT);if(!(b.ek>1e-4))b.ek=0}
const se=s+b.ek/1.2;b.tk=(b.tk||1)+(1+1.2*se-(b.tk||1))*(1-Math.exp(-rd*8));/*P:5E*/const k=b.tk,visual=k,q=1/Math.sqrt(visual);b.grp.scale.set(visual,q,q);tidalHeat(b,k,se,p,rd)}
function rotP(b){if(b.rp==null)b.rp=RP[b.name]!=null?RP[b.name]:b.kind=='gas'?rnd(.35,.8):b.kind=='ice'?rnd(.6,1.2):rnd(.5,2.5);return b.rp}
function rotStep(b,dt,rd){const p=par(b);
 if(dt>0){
   // Weather evolves even on locked worlds. Bound visible motion at high time warp.
   const flow=Math.min(rd*1.65,Math.max(rd*.064,dt*36)),phase=b.u.weatherState.value;
   phase.x=(phase.x+flow*(.12+.05*Math.sin(b.u.sd.value)))%pgTau;
   b.cm.rotation.y=(b.cm.rotation.y+(b.name==='Venus'?-.17:(b.surfaceTraits.deck>.72?-.032:.026)*(.53+b.surfaceTraits.storms))*flow)%pgTau;
   b.mc.rotation.y=(b.mc.rotation.y+.013*flow)%pgTau;
 }
if(b.pg&&b.pgxAxis&&b.rot==null&&!b.tl){
  const axis=_rD.copy(pgx.spin(b)).normalize();
  b.u.tl.value=0;
  // Preserve the current tilt on entry, then ease the visual pole toward L.
  if(b.mesh.rotation.z){b.grp.quaternion.multiply(TQ.setFromAxisAngle(pgxZ,b.mesh.rotation.z));b.mesh.rotation.z=0}
  if(dt>0)b.grp.quaternion.slerp(TQ.setFromUnitVectors(pgxUp,axis),1-Math.exp(-7*rd));
  b.mesh.rotation.y+=Math.min(3*rd,dt*pgx.spin(b).length()/pgx.inertia(b));
  return
}
if(b.tl==null&&p){b.tls=!!p.star;b.tl=p.star?b.pos.distanceTo(p.pos)<.2*Math.cbrt(p.m)&&b.rE<3.5:true}
if(b.tl&&p&&b.rot==null){const d=_rD.copy(p.pos).sub(b.pos).normalize(),c=Math.cos(b.tilt),s=Math.sin(b.tilt);b.mesh.rotation.y=Math.atan2(-d.z,d.x*c+d.y*s);b.grp.updateMatrixWorld(true);b.u.ss.value.copy(d).transformDirection(_rM.copy(b.mesh.matrixWorld).invert());b.u.tl.value=b.tls&&b.kind!='gas'&&b.kind!='ice'&&b.kind!='airless'?1:0}
else{b.u.tl.value=0;const w=6.2832*365.25/rotP(b)*(b.rot==null?1:b.rot/.35),lim=3*rd,da=Math.max(-lim,Math.min(lim,dt*w));b.mesh.rotation.y+=da;}}
