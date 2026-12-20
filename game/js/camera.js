/* js/camera-input.js - Orbit camera, raycasting, pointer / wheel / keyboard input
 * Defines: setCam, pan, RC, ray, pl, pickAt, launch, P, mv, ts, KY, KM + pointer/key listeners
 * Needs:   state.js, systems.js (call time)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
// camera + input
let ringFocus=null;
function clampCameraDistance(d){
 return ringFocus&&Number.isFinite(d)?Math.min(2e6*AU_SCENE,Math.max(d,ringFocus.b.vr*.038/(ringFocus.b.rE*PGSC.earthKm))):fol&&Number.isFinite(d)?Math.min(2e6*AU_SCENE,Math.max(d,Math.min(.00002,fol.vr*1.15))):cl(d);
}
const ringCamOffset=V3();
function pgxInspectRing(r){
  setView('free');ringFocus=r;
  brush=-1;thr=false;
  // Enter on a sunlit arc, looking obliquely across the radial grooves.
  const light=r.b.u.uL.value;
  r.focusPhi=(r.kind===6||r.kind===8)?r.phase:Math.atan2(light.dot(r.y),light.dot(r.x))+.68;
  ringCamOffset.copy(r.x).multiplyScalar(Math.cos(r.focusPhi+.91))
    .addScaledVector(r.y,Math.sin(r.focusPhi+.91)).addScaledVector(r.axis,light.dot(r.axis)<0?-.44:.44).normalize();
  cam.th=Math.atan2(ringCamOffset.z,ringCamOffset.x);
  cam.ph=Math.acos(ringCamOffset.y);
  cam.t.copy(r.b.pos);cam.o.set(0,0,0);cam.f=r.b;
  r.focusEpoch=r.time;
  let best=-Infinity;
  r.focusA=r.inspectRadius;
  for(let i=0;i<512;i++){
    const a=r.inner+(r.outer-r.inner)*(i+.5)/512;
    ringSample(r,a,r.focusPhi,ringSpecimenSample);
    const score=ringSpecimenSample[0]-36*Math.abs(a-r.inspectRadius);
    if(score>best){best=score;r.focusA=a}
  }
  cam.dg=cam.d=(r.preset ? .34 : .53)*r.b.vr;
}
function setCam(){const s=Math.sin(cam.ph);C.position.set(cam.t.x+cam.d*s*Math.cos(cam.th),cam.t.y+cam.d*Math.cos(cam.ph),cam.t.z+cam.d*s*Math.sin(cam.th));C.lookAt(cam.t)}
function pan(dx,dy){Pilot.refocus();ringFocus=null;fol=null;osBtn($('lk'),'lk','Закрепить');const m=C.matrixWorld,k=cam.d*.0016;cam.t.addScaledVector(V3().setFromMatrixColumn(m,0),-dx*k).addScaledVector(V3().setFromMatrixColumn(m,1),dy*k)}
const RC=new T.Raycaster();function ray(e){RC.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),C);return RC.ray}
function pl(e){return ray(e).intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(C.getWorldDirection(V3()),cam.t),V3())}
function pickAt(e){const r=ray(e);let best=null,bd=1e9;for(const b of B){const d=r.distanceToPoint(b.pos),z=r.origin.distanceTo(b.pos);if(d<Math.max(b.vr*1.5,z*.025)&&z<bd){bd=z;best=b}}
/*P:5G*/if(best?.pg&&vm!=='surf'){
  const g=best.pg,u=pgLook.copy(best.pos).sub(r.origin),along=u.dot(r.direction),disc=best.vr*best.vr-u.lengthSq()+along*along;
  g.marked=along>0&&disc>=0;
  if(g.marked){
    best.grp.updateMatrixWorld(true);
    best.mesh.worldToLocal(g.mark.copy(r.origin).addScaledVector(r.direction,along-Math.sqrt(disc))).normalize();
    if(best===sel){info();return}
  }
}
select(best)}
function launch(p0,p1){const b=mk(rndP('rock'));b.pos.copy(p0);b.vel.copy(p1).sub(p0).multiplyScalar(2).add(fol?fol.vel:ZERO);add(b)}
const P=new Map();let mv=0,ts=null;
cv.addEventListener('pointerdown',e=>{if(vm==='surf')return;cv.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size==1){mv=0;ts=thr?pl(e):null;if(brush>=0&&e.button===0)MatterBrush.paint(e,true)}});
cv.addEventListener('pointermove',e=>{const o=P.get(e.pointerId);if(!o)return;const dx=e.clientX-o[0],dy=e.clientY-o[1];
if(P.size>1){const q=[...P].find(([k])=>k!=e.pointerId)[1];SurveyFlight.zoom(Math.hypot(o[0]-q[0],o[1]-q[1])/Math.max(1,Math.hypot(e.clientX-q[0],e.clientY-q[1])));if(vm!=='surf'&&!ringFocus&&!fol)pan(dx/2,dy/2);mv=99}
else if(e.buttons&2&&vm!=='surf'){pan(dx,dy);mv+=9}
else{mv+=Math.abs(dx)+Math.abs(dy);if(brush>=0)MatterBrush.paint(e);else if(!thr&&!Pilot.look(dx,dy)){cam.th-=dx*.006;cam.ph=Math.min(3.1,Math.max(.05,cam.ph-dy*.006))}}
P.set(e.pointerId,[e.clientX,e.clientY])});
cv.addEventListener('pointerup',e=>{if(!P.delete(e.pointerId)||P.size)return;if(brush>=0)MatterBrush.paint(e);if(thr&&ts&&mv<99){const p1=pl(e);if(p1)launch(ts,p1)}else if(mv<=8&&brush<0&&vm!='surf')pickAt(e)});
cv.addEventListener('pointercancel',e=>P.delete(e.pointerId));
cv.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();if(Pilot.wheel(e))return;Pilot.refocus();SurveyFlight.zoom(Math.exp(pgClamp(e.deltaY*(e.deltaMode?.04:.001),-1,1)))},{passive:false});
cv.addEventListener('contextmenu',e=>e.preventDefault());
