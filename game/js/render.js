/* js/render-loop.js - Frame loop: clock, debug overlay, draw, frame, frm, bloom composer
 * Defines: clk, dbg, JQ, ZA, draw, frame, frm, CP (EffectComposer)
 * Needs:   everything above (frm touches all subsystems at call time)
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
// main loop
const clk=new T.Clock();
let _de=0;function dbg(e){if(_de++>3)return;let d=document.getElementById('dbg');if(!d){d=document.createElement('div');d.id='dbg';d.style.cssText='position:fixed;left:6px;right:6px;bottom:80px;z-index:99;background:#141c25;color:#fff;font:11px system-ui;padding:6px;border-radius:8px;pointer-events:none';document.body.append(d)}d.textContent+=(e&&(e.stack||e.message)||e)+'\n'}
const JQ=new T.Quaternion();
const ZA=V3(0,0,1);
const _dO=V3(),_fV=V3(),_sV=V3(),_sA=V3();/*P:1G*/ // cached scratch (draw/frm): zero per-frame allocations

// All shell parameters are derived at draw time. Keep the climate
// solver's cloud fraction k independent from optical opacity.
const closeGlobe=new T.SphereGeometry(1,MOB?224:320,MOB?144:208),distantGlobe=new T.SphereGeometry(1,24,16),smallShell=new T.SphereGeometry(1,48,32);
const markerDir=V3(),markerTo=V3(),markerColor=new T.Color();
const markerWhite=new T.Color(0xffffff),markerDisk=new T.Color().setRGB(1,.83,.68);
const planetReflectance={
 Mercury:[0xd8c7b5,.14],Venus:[0xffefd1,.69],Earth:[0xc0d9fc,.37],Mars:[0xffb693,.19],
 Jupiter:[0xf6dfc3,.54],Saturn:[0xf6e1aa,.50],Uranus:[0xb6ebea,.49],Neptune:[0xb3cff9,.44],
 Io:[0xffdfa1,.63],Europa:[0xffe6d3,.63],Titan:[0xffdf8b,.22]
};
function updatePlanetPoint(b,projected,observerDistance){
 const point=b.gl,u=point.material.uniforms;
 const blend=1-sstep(.65,2.4,projected);
 point.visible=blend>0&&!(b.rail&&b!==sel&&b.rail.host.pgPx*C.zoom<15);
 if(!point.visible)return;
 const view=markerDir.copy(C.position).sub(b.pos).divideScalar(observerDistance);
 if(vm==='surf'&&view.dot(C.up)>.082){point.visible=false;return}
 // Lambert phase, apparent area and reflected irradiance from every star.
 let flux=0;
 markerColor.setRGB(0,0,0);
 for(const star of SR){
   if(!(star.L>0))continue;
   const light=markerTo.copy(star.pos).sub(b.pos),distance=light.length();
   if(distance<=star.vr)continue;
   const cosine=view.dot(light.divideScalar(distance));
   const phase=Math.acos(Math.max(-1,Math.min(1,cosine)));
   const visible=b.u.shadowCount.value?visibleStar(star,b.pos,b):1;
   const reflected=stellarFlux(star,distance*distance)*visible*(Math.sin(phase)+(Math.PI-phase)*Math.cos(phase))/Math.PI;
   flux+=reflected;
   const color=star.mesh.material.uniforms?.col?.value||markerDisk;
   markerColor.r+=Math.min(1,color.r)*reflected;
   markerColor.g+=Math.min(1,color.g)*reflected;
   markerColor.b+=Math.min(1,color.b)*reflected;
 }
 const surface=planetReflectance[b.name];
 const albedo=surface?surface[1]:b.kind==='gas'||b.kind==='ice'?.47:b.kind==='airless'?.15:.31;
 if(surface)u.tint.value.setHex(surface[0]);
 else u.tint.value.copy(b.u.c1.value).lerp(b.u.c2.value,.2).lerp(markerWhite,.47);
 if(flux>0)u.tint.value.multiply(markerColor.multiplyScalar(1/flux).lerp(markerWhite,.48));
 const radiance=1-Math.exp(-7*Math.sqrt(Math.max(0,flux*albedo))*projected);
 // Nearby moons are drawn before the local atmospheric shell. Do not
 // extinguish their unresolved points a second time with the star field.
 const localMoon=vm==='surf'&&sel?.hazeProfile&&(b.par===sel||sel.par===b);
 u.signal.value=blend*(.045+1.30*radiance)*(localMoon?1:Math.sqrt(skyTransmission.value));
 u.width.value=3.8+3.2*radiance;
 u.radius.value=b.vr;u.viewport.value.set(innerWidth,innerHeight);
}
// Scale, latitude stretch, jet shear, curl, threshold, cirrus, manual coverage.
const cloudStyles={
 cirrus:[5.3,14,.64,0,.183,.82,.39],
 puffs:[13.8,14,.22,0,.052,.13,.48],
 fronts:[5.3,12.4,1.04,.23,.036,.34,.51],
 storms:[7.1,9.3,.51,1,-.002,.33,.62],
 cover:[8.7,12,.54,.32,-.112,.42,.89],
 clear:[6,9,0,0,1,0,0]
};
const methaneStyles=[
 [2.4,19,1.08,.14], // zonal jets
 [3.6,8.5,.58,.34], // polar hoods
 [4.1,5.3,1.25,1.38], // cyclonic fronts
 [8.4,10,.31,.26] // cellular fields
];
function cloudStyle(b,weather,out){
  const mode=b.cloudPreset||'auto';
  if(mode!=='auto')return cloudStyles[mode];
  if(b.kind==='cryo'){
    const f=b.surfaceTraits,flow=methaneStyles[Math.floor(f.circulation)];
    out[0]=flow[0]*(.74+.65*f.pressure);
    out[1]=flow[1]*(.67+.78*f.hue);
    out[2]=flow[2]*(.6+.86*f.deck);
    out[3]=flow[3]*(.71+.62*f.storms);
    out[4]=.13*(.5-f.deck);
    out[5]=.22+.66*f.storms;
    out[6]=weather;
    return out;
  }
  const base=[cloudStyles.puffs,cloudStyles.fronts,cloudStyles.storms][Math.floor(Math.abs(b.u.sd.value)*97)%3],
    high=sstep(.55,.95,weather),low=sstep(.12,.38,weather);
  for(let i=0;i<7;i++){
    const middle=cloudStyles.cirrus[i]+(base[i]-cloudStyles.cirrus[i])*low;
    out[i]=middle+(cloudStyles.cover[i]-middle)*high;
  }
  if(b.water>.03||b.kind==='ice'){
    const f=b.surfaceTraits;
    out[0]*=.69+.65*f.opacity;out[1]*=.68+.8*f.hue;
    out[2]*=.33+.73*f.deck;out[3]=(.13+.96*f.storms)*sstep(.11,.47,weather);
    out[4]+=.087*(.49-f.deck);out[5]*=.54+.76*f.pressure;
  }
  return out;
}
const skyBodies=[];
function sortShells(){
 skyBodies.length=0;
 for(const b of B)if(!b.star){
   b.skyDistance=b.pos.distanceToSquared(C.position);
   skyBodies.push(b);
 }
 skyBodies.sort((a,b)=>b.skyDistance-a.skyDistance);
 let layer=10;
 for(const b of skyBodies){
   const r=b.pgxRing;
   if(r){r.rear.renderOrder=layer;r.mesh.renderOrder=layer+4}
   if(b.pg?.under){
     b.pg.under.renderOrder=layer-3;b.mesh.renderOrder=layer-2;
   }
   if(vm==='surf'&&sel===b){
     const surface=SurveyFlight.state.map;
     if(surface)for(const level of surface.levels)level.mesh.renderOrder=layer-1;
   }
   // The sky back face supplies the background. CF integrates foreground
   // air to cloud depth, including on rays where solid terrain hides that face.
   b.am.renderOrder=layer+1;b.mc.renderOrder=layer+2;b.cm.renderOrder=layer+3;
   layer+=8;
 }
}
function planetView(b){
 if(!b.previewPass)syncTerrainDatum(b);
 PlanetAtlas.update(b);
 const u=b.u,g=b.pg,cm=b.cm,v=b.optical;
 AirColumn.update(b);
 // Giants always have a convective upper deck above the dense belts.
 // Keep the climate solver's cloud fraction and the editor's clear mode.
 if(b.belts&&(!b.cloudPreset||b.cloudPreset==='auto')){
   // In the Solar System the cloud tops are already in the observed map.
   u.cloudAmount.value=b.fx&&!(vm==='surf'&&sel===b)?0:.17+.17*b.surfaceTraits.storms;
 }else u.cloudAmount.value=u.cloudK.value*(1-.76*u.airOpt.value.z);
 const ah=b.visualAir,air=u.at.value;
 updateSeasons(b);
 materialView(b);if((b.shell.active||b.shell.residual)&&b.pgPx>1)shellView(b);
 // A satellite can also cross its parent's ring penumbra.
 const parent=b.par,external=!b.pgxRing&&parent?.pgxRing;
 u.ringOrigin.value.set(0,0,0,1);
 if(external&&external.optical>.0014&&b.pgPx>4){
   const q=_sV.copy(b.pos).sub(parent.pos).multiplyScalar(1/parent.vr);
   u.ringOrigin.value.set(q.x,q.y,q.z,b.vr/parent.vr);
   u.pgxRing.value.copy(parent.u.pgxRing.value);
   bindKinematics(u,external);u.pgxDensity.value=external.tex;u.pgxLanes.value=external.lanes;u.pgxBounds.value.copy(external.bounds);
   u.pgxRingGeom.value.copy(external.geom);
 }else if(!b.pgxRing){
   u.pgxRing.value.w=0;u.pgxDensity.value=u.pgxLanes.value=0;u.pgxBreach.value=null;
 }
 const deck=u.cloudGeo.value;
 // Keep even the proxy geometry below the top of the atmosphere.
 cm.scale.setScalar(Math.min(ah,1.+(deck.z+.45)*u.viewAir.value.x));
 b.am.quaternion.copy(b.mesh.quaternion).invert();
 b.am.scale.setScalar(ah);b.am.material.uniforms.ah.value=ah;
 b.am.material.uniforms.airFloor.value=g?.968:.99935;
 b.am.material.uniforms.hasRing.value=b.pgxRing?u.pgxRing.value.w:0;
 if(b.pgxRing)b.pgxRing.visual.airState.value.set(air,b.ahv);
 if(b.kind==='cryo')u.lakeData.value.w=sstep(.01,.08,b.atm);
 if(v)u.geology.value.set(v.level,b.kind==='cryo'?0:v.liquid,v.temp,v.water);
 u.wind.value.set(Math.cos(cm.rotation.y),Math.sin(cm.rotation.y));
 u.cloudR.value=cm.scale.x;
 cm.material.visible=cm.material.visible&&cm.material.uniforms.cloudK.value>.002&&air>.00001;
 b.am.material.visible=b.am.material.visible&&air>.00001&&!(g&&PGK.debug);
 b.mc.material.visible=b.mc.visible=false;
 // Small projected discs do not need the near mesh's 24k faces.
 // Re-evaluate the size after a camera jump, before choosing the silhouette.
 const distance=Math.max(1.e-10,C.position.distanceTo(b.pos));
 const projected=b.vr*ringDraw.focal/distance;
 updatePlanetPoint(b,projected,distance);
 updatePlumes(b,projected);
 if(b.mesh.geometry===SPH&&projected<9)b.mesh.geometry=distantGlobe;
 if(!g&&projected>200&&b.mesh.geometry===SPH)b.mesh.geometry=closeGlobe;
 const shell=projected<27&&ah>1.04?smallShell:projected>220||ah<1.008?closeGlobe:SPH;
 cm.geometry=b.am.geometry=b.mc.geometry=shell;
}
// Resolve subpixel vegetation in the HDR target before displaying it.
// Stay within a fixed pixel budget and never reduce the native render size.
function surfaceSamples(){
 if(!CP)return;
 const d=R.getPixelRatio(),level=renderTier.level;
 const budget=level===3?3400000:1800000;
 const ratio=vm==='surf'&&level>1?Math.max(d,Math.min(d*(level===3?1.46:1.18),Math.sqrt(budget/(innerWidth*innerHeight)))):d;
 if(Math.abs(CP._pixelRatio-ratio)>.001)sizeComposer(innerWidth,innerHeight,ratio);
}
function draw(){
 if(!Photo.exporting)surfaceSamples();
 if(vm==='surf'){
   const scatter=SurveyFlight.state.map?.scatter;
   if(scatter)scatter.shadow.draw(scatter.origin);
 }
 C.updateMatrixWorld();MatterBrush.draw();refreshSky();sortShells();const o=_dO.copy(C.position);S.position.copy(o).negate();
 const transmission=skyTransmission.value;
 for(const b of SR)if(b.spin){
   flareDirection.subVectors(b.pos,C.position);
   const facing=C.getWorldDirection(flareCamera).dot(flareDirection.normalize());
   const strength=sstep(.63,.98,facing)*sstep(.35,2.7,b.px||0);
   skyTransmission.value=Math.min(skyTransmission.value,transmission*(1-.66*strength));
 }
for(const b of SR)if(b.dk){
 const radius=b.mesh.scale.x,px=radius*innerHeight*C.zoom/(2*Math.tan(C.fov*.00873)*Math.max(1e-8,o.distanceTo(b.pos)));
 b.dk.visible=px>.6;

}
for(const b of B)if(b.am){planetView(b);b.am.material.uniforms.pc.value.copy(b.pos).sub(o);b.u.ringCenter.value.copy(b.am.material.uniforms.pc.value)}
DPts.position.copy(o);trDraw(o);TLn.position.copy(o);
 const projection=C.projectionMatrix.elements,x=projection[8],y=projection[9];
 if(CP)frameAA.begin();
 C.position.set(0,0,0);C.updateMatrixWorld();
const hiddenSurface=vm==='surf'&&sel?.u?.capBlend?.value===1&&
   sel.u.surveyCut.value.w>0&&ringSurfaceAltitude<.018*PGSC.radius(sel)&&sel.mesh.material;
 const wasVisible=hiddenSurface&&hiddenSurface.visible;
 if(hiddenSurface)hiddenSurface.visible=false;
 try{CP?CP.render():R.render(S,C)}finally{
 projection[8]=x;projection[9]=y;C.projectionMatrixInverse.copy(C.projectionMatrix).invert();
 if(hiddenSurface)hiddenSurface.visible=wasVisible;
 skyTransmission.value=transmission;C.position.copy(o);S.position.set(0,0,0);DPts.position.set(0,0,0);TLn.position.set(0,0,0);S.updateMatrixWorld(true);C.updateMatrixWorld()}}
// Shared deadline for cooperative work. Reserve time for presentation and
// input. A late stage still gets a short slice so progress cannot starve.
const frameWork={
  end:Infinity,late:0,peak:0,stepMs:0,over:Object.create(null),
  slice(stage,ms,floor){
    const left=this.end-performance.now();
    if(left<ms)this.over[stage]=(this.over[stage]||0)+1;
    return Math.min(ms,Math.max(floor,left));
  }
};
let frameRequest,contextLost=false,pageAway=false,androidPaused=false;
function stopFrames(){
  cancelAnimationFrame(frameRequest);frameRequest=null;
}
function resumeFrames(){
  if(document.hidden||contextLost||pageAway||androidPaused||opening.suspended()||frameRequest!=null)return;
  clk.getDelta();frameAA.reset();frameRequest=requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',()=>document.hidden?stopFrames():resumeFrames());
addEventListener('ceti-pause',()=>{androidPaused=true;stopFrames()});
addEventListener('ceti-resume',()=>{androidPaused=false;resumeFrames()});
addEventListener('pagehide',()=>{pageAway=true;stopFrames()});
addEventListener('pageshow',()=>{pageAway=false;resumeFrames()});
cv.addEventListener('webglcontextlost',e=>{
  e.preventDefault();contextLost=true;stopFrames();
  // r128 replaces WebGLProperties on restore. Old texture disposal listeners
  // must not delete handles belonging to the lost context after a chart fade.
  R.properties.dispose();
});
cv.addEventListener('webglcontextrestored',()=>{contextLost=false;resumeFrames()});
function frame(){frameRequest=null;if(document.hidden||contextLost||pageAway||androidPaused||opening.suspended())return;frameRequest=requestAnimationFrame(frame);try{frm()}catch(e){console.error(e);dbg(e);try{if(!isFinite(cam.d)||cam.d<=0)cam.d=cam.dg=10;setCam();C.updateProjectionMatrix()}catch(_){}if(NV)endNova();for(const b of [...B])if(!isFinite(b.pos.x+b.pos.y+b.pos.z+b.vel.x+b.vel.y+b.vel.z))rm(b);try{draw()}catch(_){}}}
// Keep UI pixel density independent from the 3D drawing buffer. The
// flight camera has its own controller, including terrain draw distance.
const adjustOrbitResolution=(()=>{
 let seconds=0,frames=0,activeTier;
 return elapsed=>{
   if(paused||!MOB||$('render-tier').value!=='auto'||renderTier.level>1||opening.active||vm==='surf'||document.hidden||
      activeTier!==renderTier||elapsed>.35||elapsed<=0){
     activeTier=renderTier;seconds=frames=0;return;
   }
   seconds+=elapsed;frames++;
   if(seconds<2.1||frames<12)return;
   const average=seconds/frames,cap=Math.min(devicePixelRatio,renderTier.dpr);
   seconds=frames=0;
   const old=R.getPixelRatio();
   const target=pgClamp(old+(average>.037?-.10:average<.023?.05:0),cap*.7,cap);
   if(Math.abs(old-target)>.025){R.setPixelRatio(target);rs()}
 };
})();
function frm(){
 if(opening.suspended()||contextLost)return;
 const t=performance.now();
 frameWork.end=t+(MOB?11:12);
 try{runFrame()}finally{
   const ms=performance.now()-t;
   if(ms>1000/60)frameWork.late++;
   frameWork.peak=Math.max(frameWork.peak,ms);frameWork.end=Infinity;
 }
}
function runFrame(){
 pgxResetTimers();
 const elapsed=clk.getDelta(),rd=Math.min(elapsed,.05);
 pgStats.frame=elapsed*1000;adjustOrbitResolution(elapsed);
 const dt=advanceSimulation(elapsed,opening.active||paused||exposureMode.value?0:speed*.033);
 if(dt>0&&NV)frameNova();
 pgLOD();
 if(!opening.active){
   simulationHUD();thermo(dt,rd,dt);trailStep(dt);
 }
TU.value=clk.elapsedTime;for(const b of B){if(!b.grp.position.equals(b.pos))b.grp.position.copy(b.pos);if(b.star){const px=b.vr/(C.position.distanceTo(b.pos)+1e-9)*innerHeight/(2*Math.tan(C.fov*.00873));b.px=px;}if(!b.star){const pq=b.vr/Math.max(C.position.distanceTo(b.pos),1e-6)*innerHeight/(2*Math.tan(C.fov*.00873));b.pgPx=pq;b.u.pgFade.value.y=sstep(4,17,pq);b.cm.material.visible=b.am.material.visible=b.mc.material.visible=pq>4;if(b.pg&&PGK.debug)b.cm.material.visible=b.mc.material.visible=false}if(b.spin)b.spin.rotation.y=(pulsarTime.value*4.4)%pgTau;
if(b.ln){
  b.tc+=dt;const o=b.par?b.par.pos:ZERO;
  if(b.tc>=b.ti){
    b.tc=0;const g=b.ln.geometry,a=g.attributes.position,k=b.trackHead;
    a.setXYZ(k,b.pos.x-o.x,b.pos.y-o.y,b.pos.z-o.z);
    b.trackHead=(k+1)%TL;g.setDrawRange(b.trackHead,TL);
    a.updateRange.offset=3*k;a.updateRange.count=3;a.needsUpdate=true;
  }
  if(!b.ln.position.equals(o))b.ln.position.copy(o);
  b.ln.visible=trOn&&vm!='surf';
}
if(!b.star){if(!opening.active){rotStep(b,dt,rd);tidal(b,pgx.slow&&pgx.slowLeft>0?rd*.12:rd)}b.u.rr.value=b.vr;{/*P:5C*/const g=pgGeometryFor(b,b.pgPx,rd);if(b.mesh.geometry!==g)b.mesh.geometry=g}const Ld=b.u.uL.value.set(0,0,0);let jv=0;for(const s of SR){const dv=_sV.copy(s.pos).sub(b.pos),dd=dv.length()+1e-6,f=stellarFlux(s,dd*dd);Ld.addScaledVector(dv,f/dd);if(isPulsar(s.star)&&s.spin){const ax=_sA.set(0,1,0).applyQuaternion(s.spin.children[0].getWorldQuaternion(JQ)),ca=Math.abs(dv.dot(ax))/dd;const j=Math.exp(-(1-ca)*60)*Math.min(.8,6e-5*AU_SCENE**2/(dd*dd));if(j>jv){jv=j;b.u.jd.value.copy(dv).divideScalar(dd)}}}if(Ld.lengthSq()<1e-12)Ld.set(1,0,0);Ld.normalize();b.u.jv.value+=(jv-b.u.jv.value)*.1}}
/*P:5H*/pgJobs();if(vm=='surf'&&!(sel&&!sel.star&&B.includes(sel)))exitSurf();{const ms=mainStar();if(CP){
 const tt=ms?Math.min(1,Math.log10(ms.L+1)/3):0,nr=sstep(30,500,ms?.px||0);
 const air=observerAir(),disk=!!ms?.dk;
 const burst=NV?sstep(.9,NOVA.collapse,NV.t)*(1-sstep(NOVA.settled,NOVA.end,NV.t)):0;
 const base=disk?.32-.13*air:(.125+.061*tt)*(1-.61*nr)*(1-.71*air);
 // Keep disk bloom local. Coarse mip levels otherwise fill the entire shadow.
 const narrow=disk?1-burst:0,weights=bloom.compositeMaterial.uniforms.bloomFactors.value;
 bloom.radius=.29*(1-narrow);
 weights[2]=.6-.42*narrow;weights[3]=.4-.37*narrow;weights[4]=.2-.19*narrow;
 bloom.strength=base+(.41-base)*burst;
 bloom.highPassUniforms.smoothWidth.value=disk||burst?.13:.01+.29*air;
 bloom.threshold=(disk?.75:.91-.023*tt+.069*nr)*(1-burst)+.68*burst;
}}Pilot.tick(rd);if(vm=='surf')surfCam(sel,SurveyFlight.state.mode||!Pilot.touch?rd:elapsed);else if(flight)advanceFlight();else if(!Pilot.manual){if(vm=='orb'&&!paused)cam.th+=rd*.12;if(fol){if(cam.f!==fol){cam.f=fol;cam.o.copy(cam.t).sub(fol.pos)}cam.o.multiplyScalar(Math.exp(-rd*5));cam.t.copy(fol.pos).add(cam.o)}else cam.f=null;cam.dg=clampCameraDistance(cam.dg);if(fol&&!ringFocus)cam.dg=Math.max(cam.dg,fol.vr*(fol.star?1.8:1.15));if(!isFinite(cam.d)||cam.d<=0)cam.d=cam.dg=10;cam.d=Math.exp(Math.log(cam.d)+(Math.log(cam.dg)-Math.log(cam.d))*(1-Math.exp(-rd*7)));if(ringFocus&&fol!==ringFocus.b)ringFocus=null;
if(ringFocus){
  const r=ringFocus;
  if(r.lastM!==r.b.m||r.lastR!==r.b.rE||r.lastAir!==r.b.ahv)ringProfile(r,0);
  const spot=ringSpecimen(r,ringSpecimenPos),radius=r.b.vr;
  cam.t.addScaledVector(r.x,spot.x*radius).addScaledVector(r.y,spot.y*radius).addScaledVector(r.axis,spot.z*radius);
}
C.up.set(0,1,0);setCam();C.near=ringFocus?Math.max(1e-12,cam.d*.003):Math.max(1e-12,cam.d*.02)}
if(vm==='free'&&!ringFocus){
 for(let j=0;j<RNG.list.length;j++){
  const ring=RNG.list[j],host=ring.b;
  const delta=ringDraw.fromHost.copy(C.position).sub(host.pos);
  const plane=Math.abs(delta.dot(ring.axis))/host.vr,rad=delta.length()/host.vr;
  if(rad>ring.inner*(1-ring.e)-.03&&rad<ring.outer*(1+ring.e)+.03&&plane<.07)
    C.near=Math.min(C.near,host.vr*(ringReach(ring)*.012+Math.max(0,plane-ring.extent)*.18));
 }
}
SurveyFlight.approach();
MatterBrush.step(dt);
if(!opening.active)frameView();Photo.before();C.updateProjectionMatrix();Photo.prepare();
 SF.material.uniforms.pixelRatio.value=R.getPixelRatio();
 // Camera and body positions must be from the same accepted step.
 // Map lines and markers do not consume planet shader uniforms. A live
 // map thumbnail prepares its own receiver, retaining every potential caster.
 if($('mp').hidden||exposureMode.value)for(const b of B)if(!b.star)buildShadows(b);
 const observerFlux=observerLight(paused?0:NV?Math.min(.25,dt/(3*NV.year)):rd);
 // Daylight and eclipses drive the same transmission for sky and distant bodies.
 skyTransmission.value=1;
 if(vm==='surf'&&sel?.am){
   const air=observerAir();
   skyTransmission.value=1-.999*air*observerFlux*sstep(-.21,.04,C.up.dot(sel.u.uL.value));
 }
 surveyDust.value.set(vm==='surf'&&sel?1-sstep(.04,.31,SurveyFlight.state.agl/Math.max(1,sel.rE*6371000)):0,sel?.vr||0);
 if(vm==='surf')$('ag').style.opacity='0';
updateBrowser();
if(++fc%12===0&&!$('info').hidden)info();
// Presentation time keeps formation smooth at any simulation rate,
 // including when a new ring is added while paused.
 for(const ring of RNG.list){
   if(ring.measured)continue;
   const f=ring.formation;
   if(f.x<1){
     f.x=Math.min(1,f.x+rd/1.65);
     if(f.x===1)ring.b.previewRevision=(ring.b.previewRevision||0)+1;
   }
 }
 if(!$('mp').hidden){pgxDraw(dt,true);drawMap();window.cetiGlassFrame?.(cv,mc);return}
if(!opening.active)selFrame();pgxDraw(dt);draw();window.cetiGlassFrame?.(cv)}
// GPU-only exposure history. No synchronous readback or per-frame textures.
/* SMAA 1x Medium, Three.js r128. Таблицы площадей и поиска встроены для автономной работы.
The MIT License

Copyright © 2010-2021 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
( function () {
 const SMAAEdgesShader = {
  defines: {
   'SMAA_THRESHOLD': '0.1'
  },
  uniforms: {
   'tDiffuse': {
    value: null
   },
   'resolution': {
    value: new THREE.Vector2( 1 / 1024, 1 / 512 )
   }
  },
  vertexShader:
  `
  uniform vec2 resolution;
  varying vec2 vUv;
  varying vec4 vOffset[ 3 ];
  void SMAAEdgeDetectionVS( vec2 texcoord ) {
   vOffset[ 0 ] = texcoord.xyxy + resolution.xyxy * vec4( -1.0, 0.0, 0.0,  1.0 ); 
   vOffset[ 1 ] = texcoord.xyxy + resolution.xyxy * vec4(  1.0, 0.0, 0.0, -1.0 ); 
   vOffset[ 2 ] = texcoord.xyxy + resolution.xyxy * vec4( -2.0, 0.0, 0.0,  2.0 ); 
  }
  void main() {
   vUv = uv;
   SMAAEdgeDetectionVS( vUv );
   gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }`,
  fragmentShader:
  `
  uniform sampler2D tDiffuse;
  varying vec2 vUv;
  varying vec4 vOffset[ 3 ];
  vec4 SMAAColorEdgeDetectionPS( vec2 texcoord, vec4 offset[3], sampler2D colorTex ) {
   vec2 threshold = vec2( SMAA_THRESHOLD, SMAA_THRESHOLD );
   vec4 delta;
   vec3 C = texture2D( colorTex, texcoord ).rgb;
   vec3 Cleft = texture2D( colorTex, offset[0].xy ).rgb;
   vec3 t = abs( C - Cleft );
   delta.x = max( max( t.r, t.g ), t.b );
   vec3 Ctop = texture2D( colorTex, offset[0].zw ).rgb;
   t = abs( C - Ctop );
   delta.y = max( max( t.r, t.g ), t.b );
   vec2 edges = step( threshold, delta.xy );
   if ( dot( edges, vec2( 1.0, 1.0 ) ) == 0.0 )
    return vec4(0.);
   vec3 Cright = texture2D( colorTex, offset[1].xy ).rgb;
   t = abs( C - Cright );
   delta.z = max( max( t.r, t.g ), t.b );
   vec3 Cbottom  = texture2D( colorTex, offset[1].zw ).rgb;
   t = abs( C - Cbottom );
   delta.w = max( max( t.r, t.g ), t.b );
   float maxDelta = max( max( max( delta.x, delta.y ), delta.z ), delta.w );
   vec3 Cleftleft  = texture2D( colorTex, offset[2].xy ).rgb;
   t = abs( C - Cleftleft );
   delta.z = max( max( t.r, t.g ), t.b );
   vec3 Ctoptop = texture2D( colorTex, offset[2].zw ).rgb;
   t = abs( C - Ctoptop );
   delta.w = max( max( t.r, t.g ), t.b );
   maxDelta = max( max( maxDelta, delta.z ), delta.w );
   edges.xy *= step( 0.5 * maxDelta, delta.xy );
   return vec4( edges, 0.0, 0.0 );
  }
  void main() {
   gl_FragColor = SMAAColorEdgeDetectionPS( vUv, vOffset, tDiffuse );
  }`
 };
 const SMAAWeightsShader = {
  defines: {
   'SMAA_MAX_SEARCH_STEPS': '8',
   'SMAA_AREATEX_MAX_DISTANCE': '16',
   'SMAA_AREATEX_PIXEL_SIZE': '( 1.0 / vec2( 160.0, 560.0 ) )',
   'SMAA_AREATEX_SUBTEX_SIZE': '( 1.0 / 7.0 )'
  },
  uniforms: {
   'tDiffuse': {
    value: null
   },
   'tArea': {
    value: null
   },
   'tSearch': {
    value: null
   },
   'resolution': {
    value: new THREE.Vector2( 1 / 1024, 1 / 512 )
   }
  },
  vertexShader:
  `
  uniform vec2 resolution;
  varying vec2 vUv;
  varying vec4 vOffset[ 3 ];
  varying vec2 vPixcoord;
  void SMAABlendingWeightCalculationVS( vec2 texcoord ) {
   vPixcoord = texcoord / resolution;
   vOffset[ 0 ] = texcoord.xyxy + resolution.xyxy * vec4( -0.25, 0.125, 1.25, 0.125 ); 
   vOffset[ 1 ] = texcoord.xyxy + resolution.xyxy * vec4( -0.125, 0.25, -0.125, -1.25 ); 
   vOffset[ 2 ] = vec4( vOffset[ 0 ].xz, vOffset[ 1 ].yw ) + vec4( -2.0, 2.0, -2.0, 2.0 ) * resolution.xxyy * float( SMAA_MAX_SEARCH_STEPS );
  }
  void main() {
   vUv = uv;
   SMAABlendingWeightCalculationVS( vUv );
   gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }`,
  fragmentShader:
  `
  #define SMAASampleLevelZeroOffset( tex, coord, offset ) texture2D( tex, coord + float( offset ) * resolution, 0.0 )
  uniform sampler2D tDiffuse;
  uniform sampler2D tArea;
  uniform sampler2D tSearch;
  uniform vec2 resolution;
  varying vec2 vUv;
  varying vec4 vOffset[3];
  varying vec2 vPixcoord;
  #if __VERSION__ == 100
  vec2 round( vec2 x ) {
   return sign( x ) * floor( abs( x ) + 0.5 );
  }
  #endif
  float SMAASearchLength( sampler2D searchTex, vec2 e, float bias, float scale ) {
   e.r = bias + e.r * scale;
   return 255.0 * texture2D( searchTex, e, 0.0 ).r;
  }
  float SMAASearchXLeft( sampler2D edgesTex, sampler2D searchTex, vec2 texcoord, float end ) {
   vec2 e = vec2( 0.0, 1.0 );
   for ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) { 
    e = texture2D( edgesTex, texcoord, 0.0 ).rg;
    texcoord -= vec2( 2.0, 0.0 ) * resolution;
    if ( ! ( texcoord.x > end && e.g > 0.8281 && e.r == 0.0 ) ) break;
   }
   texcoord.x += 0.25 * resolution.x;
   texcoord.x += resolution.x;
   texcoord.x += 2.0 * resolution.x; 
   texcoord.x -= resolution.x * SMAASearchLength(searchTex, e, 0.0, 0.5);
   return texcoord.x;
  }
  float SMAASearchXRight( sampler2D edgesTex, sampler2D searchTex, vec2 texcoord, float end ) {
   vec2 e = vec2( 0.0, 1.0 );
   for ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) { 
    e = texture2D( edgesTex, texcoord, 0.0 ).rg;
    texcoord += vec2( 2.0, 0.0 ) * resolution;
    if ( ! ( texcoord.x < end && e.g > 0.8281 && e.r == 0.0 ) ) break;
   }
   texcoord.x -= 0.25 * resolution.x;
   texcoord.x -= resolution.x;
   texcoord.x -= 2.0 * resolution.x;
   texcoord.x += resolution.x * SMAASearchLength( searchTex, e, 0.5, 0.5 );
   return texcoord.x;
  }
  float SMAASearchYUp( sampler2D edgesTex, sampler2D searchTex, vec2 texcoord, float end ) {
   vec2 e = vec2( 1.0, 0.0 );
   for ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) { 
    e = texture2D( edgesTex, texcoord, 0.0 ).rg;
    texcoord += vec2( 0.0, 2.0 ) * resolution; 
    if ( ! ( texcoord.y > end && e.r > 0.8281 && e.g == 0.0 ) ) break;
   }
   texcoord.y -= 0.25 * resolution.y; 
   texcoord.y -= resolution.y; 
   texcoord.y -= 2.0 * resolution.y; 
   texcoord.y += resolution.y * SMAASearchLength( searchTex, e.gr, 0.0, 0.5 ); 
   return texcoord.y;
  }
  float SMAASearchYDown( sampler2D edgesTex, sampler2D searchTex, vec2 texcoord, float end ) {
   vec2 e = vec2( 1.0, 0.0 );
   for ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) { 
    e = texture2D( edgesTex, texcoord, 0.0 ).rg;
    texcoord -= vec2( 0.0, 2.0 ) * resolution; 
    if ( ! ( texcoord.y < end && e.r > 0.8281 && e.g == 0.0 ) ) break;
   }
   texcoord.y += 0.25 * resolution.y; 
   texcoord.y += resolution.y; 
   texcoord.y += 2.0 * resolution.y; 
   texcoord.y -= resolution.y * SMAASearchLength( searchTex, e.gr, 0.5, 0.5 ); 
   return texcoord.y;
  }
  vec2 SMAAArea( sampler2D areaTex, vec2 dist, float e1, float e2, float offset ) {
   vec2 texcoord = float( SMAA_AREATEX_MAX_DISTANCE ) * round( 4.0 * vec2( e1, e2 ) ) + dist;
   texcoord = SMAA_AREATEX_PIXEL_SIZE * texcoord + ( 0.5 * SMAA_AREATEX_PIXEL_SIZE );
   texcoord.y += SMAA_AREATEX_SUBTEX_SIZE * offset;
   return texture2D( areaTex, texcoord, 0.0 ).rg;
  }
  vec4 SMAABlendingWeightCalculationPS( vec2 texcoord, vec2 pixcoord, vec4 offset[ 3 ], sampler2D edgesTex, sampler2D areaTex, sampler2D searchTex, ivec4 subsampleIndices ) {
   vec4 weights = vec4( 0.0, 0.0, 0.0, 0.0 );
   vec2 e = texture2D( edgesTex, texcoord ).rg;
   if ( e.g > 0.0 ) { 
    vec2 d;
    vec2 coords;
    coords.x = SMAASearchXLeft( edgesTex, searchTex, offset[ 0 ].xy, offset[ 2 ].x );
    coords.y = offset[ 1 ].y; 
    d.x = coords.x;
    float e1 = texture2D( edgesTex, coords, 0.0 ).r;
    coords.x = SMAASearchXRight( edgesTex, searchTex, offset[ 0 ].zw, offset[ 2 ].y );
    d.y = coords.x;
    d = d / resolution.x - pixcoord.x;
    vec2 sqrt_d = sqrt( abs( d ) );
    coords.y -= 1.0 * resolution.y; 
    float e2 = SMAASampleLevelZeroOffset( edgesTex, coords, ivec2( 1, 0 ) ).r;
    weights.rg = SMAAArea( areaTex, sqrt_d, e1, e2, float( subsampleIndices.y ) );
   }
   if ( e.r > 0.0 ) { 
    vec2 d;
    vec2 coords;
    coords.y = SMAASearchYUp( edgesTex, searchTex, offset[ 1 ].xy, offset[ 2 ].z );
    coords.x = offset[ 0 ].x; 
    d.x = coords.y;
    float e1 = texture2D( edgesTex, coords, 0.0 ).g;
    coords.y = SMAASearchYDown( edgesTex, searchTex, offset[ 1 ].zw, offset[ 2 ].w );
    d.y = coords.y;
    d = d / resolution.y - pixcoord.y;
    vec2 sqrt_d = sqrt( abs( d ) );
    coords.y -= 1.0 * resolution.y; 
    float e2 = SMAASampleLevelZeroOffset( edgesTex, coords, ivec2( 0, 1 ) ).g;
    weights.ba = SMAAArea( areaTex, sqrt_d, e1, e2, float( subsampleIndices.x ) );
   }
   return weights;
  }
  void main() {
   gl_FragColor = SMAABlendingWeightCalculationPS( vUv, vPixcoord, vOffset, tDiffuse, tArea, tSearch, ivec4( 0.0 ) );
  }`
 };
 const SMAABlendShader = {
  uniforms: {
   'tDiffuse': {
    value: null
   },
   'tColor': {
    value: null
   },
   'resolution': {
    value: new THREE.Vector2( 1 / 1024, 1 / 512 )
   }
  },
  vertexShader:
  `
  uniform vec2 resolution;
  varying vec2 vUv;
  varying vec4 vOffset[ 2 ];
  void SMAANeighborhoodBlendingVS( vec2 texcoord ) {
   vOffset[ 0 ] = texcoord.xyxy + resolution.xyxy * vec4( -1.0, 0.0, 0.0, 1.0 ); 
   vOffset[ 1 ] = texcoord.xyxy + resolution.xyxy * vec4( 1.0, 0.0, 0.0, -1.0 ); 
  }
  void main() {
   vUv = uv;
   SMAANeighborhoodBlendingVS( vUv );
   gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  }`,
  fragmentShader:
  `
  uniform sampler2D tDiffuse;
  uniform sampler2D tColor;
  uniform vec2 resolution;
  varying vec2 vUv;
  varying vec4 vOffset[ 2 ];
  vec4 SMAANeighborhoodBlendingPS( vec2 texcoord, vec4 offset[ 2 ], sampler2D colorTex, sampler2D blendTex ) {
   vec4 a;
   a.xz = texture2D( blendTex, texcoord ).xz;
   a.y = texture2D( blendTex, offset[ 1 ].zw ).g;
   a.w = texture2D( blendTex, offset[ 1 ].xy ).a;
   if ( dot(a, vec4( 1.0, 1.0, 1.0, 1.0 )) < 1e-5 ) {
    return texture2D( colorTex, texcoord, 0.0 );
   } else {
    vec2 offset;
    offset.x = a.a > a.b ? a.a : -a.b; 
    offset.y = a.g > a.r ? -a.g : a.r; 
    if ( abs( offset.x ) > abs( offset.y )) { 
     offset.y = 0.0;
    } else {
     offset.x = 0.0;
    }
    vec4 C = texture2D( colorTex, texcoord, 0.0 );
    texcoord += sign( offset ) * resolution;
    vec4 Cop = texture2D( colorTex, texcoord, 0.0 );
    float s = abs( offset.x ) > abs( offset.y ) ? abs( offset.x ) : abs( offset.y );
    C.xyz = pow(C.xyz, vec3(2.2));
    Cop.xyz = pow(Cop.xyz, vec3(2.2));
    vec4 mixed = mix(C, Cop, s);
    mixed.xyz = pow(mixed.xyz, vec3(1.0 / 2.2));
    return mixed;
   }
  }
  void main() {
   gl_FragColor = SMAANeighborhoodBlendingPS( vUv, vOffset, tColor, tDiffuse );
  }`
 };
 THREE.SMAABlendShader = SMAABlendShader;
 THREE.SMAAEdgesShader = SMAAEdgesShader;
 THREE.SMAAWeightsShader = SMAAWeightsShader;
} )();
( function () {
 class SMAAPass extends THREE.Pass {
  constructor( width, height ) {
   super(); 
   this.edgesRT = new THREE.WebGLRenderTarget( width, height, {
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat
   } );
   this.edgesRT.texture.name = 'SMAAPass.edges';
   this.weightsRT = new THREE.WebGLRenderTarget( width, height, {
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat
   } );
   this.weightsRT.texture.name = 'SMAAPass.weights'; 
   const scope = this;
   const areaTextureImage = new Image();
   areaTextureImage.src = this.getAreaTexture();
   areaTextureImage.onload = function () {
    scope.areaTexture.needsUpdate = true;
   };
   this.areaTexture = new THREE.Texture();
   this.areaTexture.name = 'SMAAPass.area';
   this.areaTexture.image = areaTextureImage;
   this.areaTexture.format = THREE.RGBFormat;
   this.areaTexture.minFilter = THREE.LinearFilter;
   this.areaTexture.generateMipmaps = false;
   this.areaTexture.flipY = false;
   const searchTextureImage = new Image();
   searchTextureImage.src = this.getSearchTexture();
   searchTextureImage.onload = function () {
    scope.searchTexture.needsUpdate = true;
   };
   this.searchTexture = new THREE.Texture();
   this.searchTexture.name = 'SMAAPass.search';
   this.searchTexture.image = searchTextureImage;
   this.searchTexture.magFilter = THREE.NearestFilter;
   this.searchTexture.minFilter = THREE.NearestFilter;
   this.searchTexture.generateMipmaps = false;
   this.searchTexture.flipY = false; 
   if ( THREE.SMAAEdgesShader === undefined ) {
    console.error( 'THREE.SMAAPass relies on SMAAShader' );
   }
   this.uniformsEdges = THREE.UniformsUtils.clone( THREE.SMAAEdgesShader.uniforms );
   this.uniformsEdges[ 'resolution' ].value.set( 1 / width, 1 / height );
   this.materialEdges = new THREE.ShaderMaterial( {
    defines: Object.assign( {}, THREE.SMAAEdgesShader.defines ),
    uniforms: this.uniformsEdges,
    vertexShader: THREE.SMAAEdgesShader.vertexShader,
    fragmentShader: THREE.SMAAEdgesShader.fragmentShader
   } ); 
   this.uniformsWeights = THREE.UniformsUtils.clone( THREE.SMAAWeightsShader.uniforms );
   this.uniformsWeights[ 'resolution' ].value.set( 1 / width, 1 / height );
   this.uniformsWeights[ 'tDiffuse' ].value = this.edgesRT.texture;
   this.uniformsWeights[ 'tArea' ].value = this.areaTexture;
   this.uniformsWeights[ 'tSearch' ].value = this.searchTexture;
   this.materialWeights = new THREE.ShaderMaterial( {
    defines: Object.assign( {}, THREE.SMAAWeightsShader.defines ),
    uniforms: this.uniformsWeights,
    vertexShader: THREE.SMAAWeightsShader.vertexShader,
    fragmentShader: THREE.SMAAWeightsShader.fragmentShader
   } ); 
   this.uniformsBlend = THREE.UniformsUtils.clone( THREE.SMAABlendShader.uniforms );
   this.uniformsBlend[ 'resolution' ].value.set( 1 / width, 1 / height );
   this.uniformsBlend[ 'tDiffuse' ].value = this.weightsRT.texture;
   this.materialBlend = new THREE.ShaderMaterial( {
    uniforms: this.uniformsBlend,
    vertexShader: THREE.SMAABlendShader.vertexShader,
    fragmentShader: THREE.SMAABlendShader.fragmentShader
   } );
   this.needsSwap = false;
   this.fsQuad = new THREE.FullScreenQuad( null );
  }
  render( renderer, writeBuffer, readBuffer
  ) {
   this.uniformsEdges[ 'tDiffuse' ].value = readBuffer.texture;
   this.fsQuad.material = this.materialEdges;
   renderer.setRenderTarget( this.edgesRT );
   if ( this.clear ) renderer.clear();
   this.fsQuad.render( renderer ); 
   this.fsQuad.material = this.materialWeights;
   renderer.setRenderTarget( this.weightsRT );
   if ( this.clear ) renderer.clear();
   this.fsQuad.render( renderer ); 
   this.uniformsBlend[ 'tColor' ].value = readBuffer.texture;
   this.fsQuad.material = this.materialBlend;
   if ( this.renderToScreen ) {
    renderer.setRenderTarget( null );
    this.fsQuad.render( renderer );
   } else {
    renderer.setRenderTarget( writeBuffer );
    if ( this.clear ) renderer.clear();
    this.fsQuad.render( renderer );
   }
  }
  setSize( width, height ) {
   this.edgesRT.setSize( width, height );
   this.weightsRT.setSize( width, height );
   this.materialEdges.uniforms[ 'resolution' ].value.set( 1 / width, 1 / height );
   this.materialWeights.uniforms[ 'resolution' ].value.set( 1 / width, 1 / height );
   this.materialBlend.uniforms[ 'resolution' ].value.set( 1 / width, 1 / height );
  }
  getAreaTexture() {
   return 'data:image/png;base64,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';
  }
  getSearchTexture() {
   return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEIAAAAhCAAAAABIXyLAAAAAOElEQVRIx2NgGAWjYBSMglEwEICREYRgFBZBqDCSLA2MGPUIVQETE9iNUAqLR5gIeoQKRgwXjwAAGn4AtaFeYLEAAAAASUVORK5CYII=';
  }
 }
 THREE.SMAAPass = SMAAPass;
} )();

// Один многосэмпловый буфер для геометрии. После тональной компрессии
// фильтры работают в цветовом пространстве дисплея с обычными буферами.
const frameAA=(()=>{
 const gl=R.getContext(),counts=format=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)||[]);
 const samples=R.capabilities.isWebGL2?counts(hdrBuffers?gl.RGBA16F:gl.RGBA8).filter(n=>n>1&&counts(gl.DEPTH_COMPONENT16).includes(n)):[];
 const pixel={value:new T.Vector2()},motion={value:0},previous={value:null};
 const reproject={value:new T.Matrix4()},lastProjection=new T.Matrix4(),rotation=new T.Matrix4();
 const relativeEye=V3(),inverseQ=new T.Quaternion();
 const shader=fs=>new T.ShaderPass(new T.ShaderMaterial({
   depthTest:false,depthWrite:false,uniforms:{tDiffuse:{value:null},pixel,motion,previous,reproject},
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:'varying vec2 v;uniform vec2 pixel;uniform sampler2D tDiffuse;vec3 tap(vec2 p){return texture2D(tDiffuse,v+pixel*p).rgb;}float Y(vec3 c){return dot(c,vec3(.299,.587,.114));}'+fs
 }));
 const fx=shader(`
 void main(){
   vec3 c=tap(vec2(0.));
   float nw=Y(tap(vec2(-1.,1.))),ne=Y(tap(vec2(1.)));
   float sw=Y(tap(vec2(-1.))),se=Y(tap(vec2(1.,-1.)));
   float lo=min(Y(c),min(min(nw,ne),min(sw,se))),hi=max(Y(c),max(max(nw,ne),max(sw,se)));
   if(hi-lo<max(.031,hi*.105)){gl_FragColor=vec4(c,1.);return;}
   vec2 axis=vec2(nw+ne-sw-se,nw+sw-ne-se);
   float reduction=max(.0078,.03125*(nw+ne+sw+se));
   axis=clamp(axis/(min(abs(axis.x),abs(axis.y))+reduction),-8.,8.);
   vec3 a=.5*(tap(-axis/6.)+tap(axis/6.));
   vec3 b=.5*a+.25*(tap(-axis*.5)+tap(axis*.5));
   gl_FragColor=vec4(mix(c,Y(b)<lo||Y(b)>hi?a:b,.89),1.);
 }`);
 const temporal=shader(`
 uniform float motion;uniform mat4 reproject;
 uniform sampler2D previous;
 void main(){
   vec3 c=tap(vec2(0.)),lo=c,hi=c,mean=vec3(0.),sq=vec3(0.);
   for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
     vec3 s=tap(vec2(float(x),float(y)));
     lo=min(lo,s);hi=max(hi,s);mean+=s/9.;sq+=s*s/9.;
   }
   vec3 sigma=1.35*sqrt(max(vec3(0.),sq-mean*mean));
   vec4 ray=reproject*vec4(v*2.-1.,1.,1.);
   vec2 past=.5+.5*ray.xy/max(.00001,ray.w);
   float inside=step(0.,min(past.x,past.y))*step(max(past.x,past.y),1.)*step(.00001,ray.w);
   vec3 old=texture2D(previous,past).rgb;
   vec3 hist=clamp(old,max(lo,mean-sigma),min(hi,mean+sigma));
   float reject=smoothstep(.04,.33,abs(Y(old-c))+length(hist-old));
   gl_FragColor=vec4(mix(c,hist,inside*motion*(1.-.91*reject)),1.);
 }`);
 const blit=shader('void main(){gl_FragColor=texture2D(tDiffuse,v);}');
 fx.renderToScreen=blit.renderToScreen=true;
 let mode='none',smaa,history=[],index=0,valid=false,lastWorld,lastView,oldFov=0;
 const prevQ=new T.Quaternion(),prevP=V3(),dirs=[[0,-.167],[-.25,.167],[.25,-.389],[-.375,-.056],[.125,.278],[-.125,-.278],[.375,.056],[-.4375,.389]];
 function reset(){valid=false;index=0;lastWorld=null}
 function configure(w,h){
   const select=$('render-aa').value,ms=$('render-msaa').value;
   const next=select==='auto'?renderTier.aa:select;
   if(mode!==next){
     reset();
     if(smaa){
       for(const k of ['edgesRT','weightsRT','areaTexture','searchTexture','materialEdges','materialWeights','materialBlend'])smaa[k].dispose();
       smaa=null;
     }
     previous.value=null;
     for(const rt of history)rt.dispose();
     history=[];mode=next;
     if(mode==='smaa'){
       smaa=new T.SMAAPass(w,h);smaa.renderToScreen=true;
     }
     if(mode==='taa')history=[0,1].map(()=>new T.WebGLRenderTarget(w,h,{depthBuffer:false}));
   }
   const request=ms==='auto'?renderTier.msaa:+ms;
   let count=0;
   for(const k of samples)if(k<=request)count=Math.max(k,count);
   if(ms==='auto'){
     if(request===2&&!count&&samples.includes(4))count=4;
     if(w*h>(MOB?1800000:4800000))count=0;
   }
   const depth=!!exposureMode.value&&R.capabilities.isWebGL2;
   if(depth)count=0;
   if((CP.readBuffer.samples||0)!==count||!!CP.readBuffer.depthTexture!==depth){
     const Target=count?T.WebGLMultisampleRenderTarget:T.WebGLRenderTarget;
     const next=new Target(w,h,{type:hdrBuffers?T.HalfFloatType:T.UnsignedByteType,stencilBuffer:false});
     next.samples=count;
     if(depth)next.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
     CP.readBuffer.dispose();CP.renderTarget2=CP.readBuffer=next;reset();
   }
   if(pixel.value.x!==1/w||pixel.value.y!==1/h){
     pixel.value.set(1/w,1/h);reset();
     for(const rt of history)rt.setSize(w,h);
     smaa?.setSize(w,h);
   }
 }
 function begin(){
   const {width:w,height:h}=CP.readBuffer;
   configure(w,h);
   if(mode!=='taa')return;
   const fov=C.fov/C.zoom;
   const turn=prevQ.angleTo(C.quaternion)*h/Math.max(.01,fov*.01745);
   // Поворот восстанавливаем из матриц проекции, а перенос отслеживаем
   // относительно выбранной планеты, чтобы не учитывать скорость её орбиты.
   relativeEye.copy(C.position);
   if(sel?.pos)relativeEye.sub(sel.pos);
   const travel=relativeEye.distanceTo(prevP)/Math.max(1.e-13,vm==='surf'?SurveyFlight.state.map?.f.unit||1.e-9:cam.d);
   inverseQ.copy(prevQ).invert().multiply(C.quaternion);
   rotation.makeRotationFromQuaternion(inverseQ);
   reproject.value.copy(lastProjection).multiply(rotation).multiply(C.projectionMatrixInverse);
   lastProjection.copy(C.projectionMatrix);
   if(lastWorld!==sel||lastView!==vm||Math.abs(oldFov-fov)>.02||turn>15||travel>.15)reset();
   motion.value=valid?.88/(1.+turn*.16+travel*15):0;
   lastWorld=sel;lastView=vm;oldFov=fov;prevQ.copy(C.quaternion);prevP.copy(relativeEye);
   if(turn>15||travel>.15)return;
   const j=dirs[index%dirs.length],m=C.projectionMatrix;
   m.elements[8]+=2*j[0]/w;m.elements[9]+=2*j[1]/h;
   C.projectionMatrixInverse.copy(m).invert();
 }
 function finish(renderer,read){
   if(mode==='taa'){
     const dest=history[index%2];
     previous.value=valid?history[1-index%2].texture:read.texture;
     temporal.render(renderer,dest,read);
     blit.render(renderer,null,dest);index++;valid=true;
   }else if(smaa&&smaa.areaTexture.image.naturalWidth&&smaa.searchTexture.image.naturalWidth){
     smaa.render(renderer,null,read);
   }else fx.render(renderer,null,read);
 }
 return {samples,reset,begin,finish,get mode(){return mode}};
})();

function eyePass(){
 const vs='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
 const rt=n=>new T.WebGLRenderTarget(n,n,{depthBuffer:false,stencilBuffer:false});
 let previous=rt(1),next=rt(1),ready=false;
 const meter=rt(16),spot=rt(1);
 function pass(fs,uniforms){
   return new T.ShaderPass(new T.ShaderMaterial({depthTest:false,depthWrite:false,
     uniforms:{tDiffuse:{value:null},...uniforms},vertexShader:vs,
     fragmentShader:'varying vec2 v;uniform sampler2D tDiffuse;'+fs}));
 }
 // Compress the meter into log exposure stops. Bright stars and empty
 // sky contribute little weight, keeping a selected world legible.
 const luma=pass(`uniform vec4 region;
 void main(){
    vec2 sampleUV=region.xy+(v-.5)*2.*region.zw;
    vec3 c=texture2D(tDiffuse,sampleUV).rgb;
    if(!all(lessThan(abs(c),vec3(65504.))))c=vec3(0.);
    c=clamp(c,0.,16.);
    float Y=dot(c,vec3(.2126,.7152,.0722));
    float w=(.14+.86*smoothstep(.002,.14,Y))*(1.-.56*dot(v-.5,v-.5));
    gl_FragColor=vec4(clamp(log2(1.+Y*6.)*.25,0.,1.)*w,w,0.,1.);
 }`,{region:{value:new T.Vector4()}});
 const adapt=pass(`uniform sampler2D history;uniform float k;
 void main(){
   vec2 meter=vec2(0.);
   for(int i=0;i<8;i++)for(int j=0;j<8;j++)
     meter+=texture2D(tDiffuse,(vec2(float(i),float(j))+.5)/8.).rg;
   float scene=4.*meter.x/max(.001,meter.y);
   float target=clamp(.52-.29*scene,-.50,.52);
   float old=texture2D(history,vec2(.5)).r*1.2-.65;
   float exposure=mix(old,target,k);
   gl_FragColor=vec4(vec3((exposure+.65)/1.2),1.);
 }`,{history:{value:null},k:{value:1}});
 const finish=pass(`uniform sampler2D history;uniform vec2 pixel;
 uniform float photo,ev;
 uniform vec4 grade,sunDisc,optics,effects;
 uniform sampler2D depthImage;
 uniform float metering;
 uniform vec2 drift;
 float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 // Rational film curve with a soft toe and asymptotic highlight rolloff.
 // Apply gain by luminance to keep sunsets and giant bands hue stable.
 vec3 film(vec3 c){
   float peak=max(c.r,max(c.g,c.b));
   float x=mix(lum(c),peak,.23+.61*smoothstep(.45,1.9,peak));
   float curve=(2.18*x+.32)/(x*(2.18*x+1.06)+.287);
   vec3 channel=c*(2.18*c+.32)/(c*(2.18*c+1.06)+.287);
   vec3 mapped=mix(c*curve,channel,.71);
   float white=smoothstep(.91,1.48,peak*curve);
   return mix(mapped,vec3(min(1.,x*curve)),white*.84);
 }
 void main(){
   vec3 c=texture2D(tDiffuse,v).rgb;
   vec2 h=vec2(pixel.x,0.),d=vec2(0.,pixel.y);
   vec3 left=texture2D(tDiffuse,v-h).rgb,right=texture2D(tDiffuse,v+h).rgb;
   vec3 top=texture2D(tDiffuse,v-d).rgb,bot=texture2D(tDiffuse,v+d).rgb;
   vec2 grad=vec2(lum(right-left),lum(bot-top));
   vec3 around=(left+right+top+bot)*.25;
   float contrast=abs(lum(c-around));
   float edge=smoothstep(.063,.31,length(grad))*grade.a;
   if(edge>.0){
     vec2 tangent=normalize(vec2(-grad.y,grad.x))*pixel*.72;
     vec3 pair=.5*(texture2D(tDiffuse,v-tangent).rgb+texture2D(tDiffuse,v+tangent).rgb);
     c=mix(c,pair,.53*edge);
   }
   // Suppress isolated subpixel leaf coverage while retaining stars.
   c=mix(c,around,.31*grade.a*smoothstep(.039,.25,contrast));
   if(!all(lessThan(abs(c),vec3(65504.))))c=vec3(0.);
   float meterEV=texture2D(history,vec2(.5)).r*1.2-.65;
   float gain=exp2(meterEV);
   if(photo>.5){
     float exposure=ev+meterEV*metering*2.2;
     gain=exp2(exposure);
     float sunDistance=length((v-sunDisc.xy)*vec2(optics.w,1.));
     float halo=max(.016,sunDisc.z*3.);
     float mask=(1.-smoothstep(halo,halo+.085,sunDistance))*sunDisc.w;
     gain=mix(gain,max(1.,gain),mask);
     float detail=effects.w*smoothstep(.018,.28,lum(c))*(1.-mask);
     c=max(vec3(0.),c+(c-around)*detail);
     float blur=0.;
     if(optics.y>.0){
       float z=exp2(texture2D(depthImage,v).r*70.-42.);
       blur=optics.y*min(1.,abs(1.-optics.x/max(z,1.e-13)));
     }
     vec2 streak=drift*optics.z;
     if(blur>.3||length(streak)>.0005){
       vec3 acc=c;
       for(int i=0;i<10;i++){
         float fi=float(i),angle=fi*2.399963,t=(fi+.5)*.1;
         vec2 offset=vec2(cos(angle),sin(angle))*sqrt(t)*blur*pixel;
         acc+=texture2D(tDiffuse,v+offset+streak*(t-.5)).rgb;
       }
       c=acc/11.;
     }
   }
   vec3 scene=max(vec3(0.),c*gain);
   float Y=lum(scene);
   vec3 tint=mix(vec3(.985,1.,1.029),vec3(1.015,1.,.988),smoothstep(.07,.82,Y));
   scene*=mix(vec3(1.),tint*grade.rgb,smoothstep(.009,.17,Y));
   vec3 color=film(mix(vec3(lum(scene)),scene,.967));
   float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
   if(photo>.5){
     color*=vec3(1.+.16*effects.z,1.,1.-.16*effects.z);
     color*=1.-effects.x*smoothstep(.07,.53,dot(v-.5,v-.5));
     color+=dither*effects.y*sqrt(clamp(lum(color),.0,1.));
   }
   gl_FragColor=vec4(color+dither/255.,1.);
 }`,{...Photo.uniforms,history:{value:null},pixel:{value:new T.Vector2()},photo:exposureMode,ev:photoEV,grade:{value:new T.Vector4(1,1,1,0)}});
 const render=finish.render.bind(finish);
 finish.needsSwap=false;
 finish.resetExposure=()=>{ready=false};
 finish.render=function(renderer,write,read,dt){
   if(!exposureMode.value){
    if(!ready||(!paused&&(!NV||simClock.dt>0))){
     luma.uniforms.region.value.set(.5,.5,.5,.5);luma.render(renderer,meter,read);
     adapt.uniforms.history.value=previous.texture;
     adapt.uniforms.k.value=ready?1-Math.exp(-Math.min(.2,NV?simClock.dt/(3*NV.year):dt)*GLARE.exposureSpeed):1;
     adapt.render(renderer,next,meter);
     const tmp=previous;previous=next;next=tmp;ready=true;
    }
    }else if(Photo.uniforms.metering.value){
     luma.uniforms.region.value.copy(Photo.uniforms.region.value);
     luma.render(renderer,meter,read);
     adapt.uniforms.history.value=previous.texture;adapt.uniforms.k.value=1;
     adapt.render(renderer,spot,meter);
   }
   finish.uniforms.depthImage.value=read.depthTexture||null;
   finish.uniforms.history.value=exposureMode.value?spot.texture:previous.texture;
   finish.uniforms.pixel.value.set(1/read.width,1/read.height);
   const land=vm==='surf'&&sel?.air;
   const warmth=land?pgClamp((sel.T-278)/130,-1,1)*observerAir():0;
   finish.uniforms.grade.value.set(1+.024*warmth,1,1-.026*warmth,land&&frameAA.mode!=='none'?1:0);
   if(frameAA.mode==='none')render(renderer,write,read);
   else{
     finish.renderToScreen=false;
     render(renderer,write,read);
     frameAA.finish(renderer,write);
   }
 };
 finish.dispose=function(){
   meter.dispose();spot.dispose();next.dispose();previous.dispose();
   for(const p of [luma,adapt,finish])p.material.dispose();
 };
 return finish;
}
try{
 const type=hdrBuffers?T.HalfFloatType:T.UnsignedByteType;
 const sceneColor=new T.WebGLRenderTarget(innerWidth,innerHeight,{type});
 CP=new T.EffectComposer(R,sceneColor);
 CP.writeBuffer.depthBuffer=false;CP.writeBuffer.texture.type=T.UnsignedByteType;
 CP.addPass(new T.RenderPass(S,C));
 bloom=new T.UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.15,.29,.91,type);
 // The composer normally resizes every pass to the full scene buffer.
 // Bloom has its own tier scale, including during surface supersampling.
 const setBloom=bloom.setSize.bind(bloom);
 bloom.setSize=(w,h)=>{
   const scale=R.getPixelRatio()*renderTier.bloom;
   if(Photo.exporting)setBloom(w,h);
   else setBloom(Math.round(innerWidth*scale),Math.round(innerHeight*scale));
 };
 CP.addPass(bloom);CP.addPass(eyePass());
 sizeComposer(innerWidth,innerHeight,R.getPixelRatio());
}catch(e){CP=null}
