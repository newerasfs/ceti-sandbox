const assert=require('node:assert/strict');
const run=require('./browser.cjs');
run(async page=>{
 const save=async name=>{if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/'+name+'.png'})};
 const evalJS=s=>page.evaluate(s);
 const sys=await evalJS(`(()=>{
   const j=B.find(b=>b.name==='Jupiter'),s=B.find(b=>b.name==='Saturn');
   const trio=B.filter(b=>b.rail?.days);
   const report=trio.map(b=>[b.name,elems(b,j).a/j.vr,365.25*pgTau*Math.sqrt(elems(b,j).a**3/(G*(b.m+j.m)))]);
   const p=B.find(b=>b.name==='Пан');
   return {bodies:B.length,unique:new Set(B.map(b=>b.name)).size,report,rings:[j.pgxRing.targetTau,s.pgxRing.targetTau],pan:[p.rail.a,p.u.ridge.value,p.vr/s.vr],touch:Pilot.touch,CP:!!CP,missing:B.filter(b=>!b.star&&!SOLAR_MAPS[b.name]).map(b=>b.name)}
 })()`);
 console.log(sys);assert.equal(sys.unique,sys.bodies);assert.equal(sys.report.length,3);assert.ok(sys.CP);
 assert.deepEqual(sys.missing,[]);assert.ok(Math.abs(sys.report[0][1]-5.9)<.025);
 await evalJS(`(async()=>{focusStart(B.find(b=>b.name==='Mars'));cam.o.setScalar(0);C.updateMatrixWorld();PlanetAtlas.request(sel);await sel.atlas.job;frm()})()`);
 await evalJS('window.baseEye=C.position.clone();window.testStep=()=>{frm();cancelAnimationFrame(frameRequest)};paused=true');
 await page.keyboard.down('w');
 console.log('flight',await evalJS('Pilot.tick(.04);[KY.w,baseEye.distanceTo(C.position),Pilot.manual]'));
 assert.ok(await evalJS('baseEye.distanceTo(C.position)>0'));
 await evalJS("window.dispatchEvent(new Event('blur'));Pilot.refocus();testStep()");
 assert.equal(await evalJS('KY.w'),0);await page.keyboard.up('w');
 if(!sys.touch){
   await page.keyboard.press('h');assert.ok(await evalJS("$('pilot-hint').hidden"));await page.keyboard.press('h');
   assert.ok(await evalJS("!$('pilot-hint').hidden"));
 }
 await evalJS("document.querySelector('#pal').children[9].click()");
 const point=await evalJS("(()=>{for(let y of [.5,.4,.6])for(let x of [.5,.43,.57,.34,.66])if(document.elementFromPoint(innerWidth*x,innerHeight*y)===cv)return [innerWidth*x,innerHeight*y]})()");
 assert.ok(point);
 if(sys.touch)await page.touchscreen.tap(...point);
 else await page.mouse.click(...point);
 const taps=await evalJS('MatterBrush.nodes.length');
 console.log('pointer',point,taps);assert.ok(taps>0);
 await evalJS("MatterBrush.clear();brush=-1");
 await evalJS("document.querySelector('#pal').children[11].click();$('brush-size').value=12; $('brush-flow').value=9");
 const brush=await evalJS(`(()=>{
   const start=performance.now(),x=innerWidth*.5,y=innerHeight*.5;
   for(let j=0;j<14;j++){
     let e={clientX:x-100,clientY:y-65+10*j,pointerId:1};
     MatterBrush.paint(e,true);e.clientX=x+100;MatterBrush.paint(e);MatterBrush.end();
   }
   const list=MatterBrush.nodes,n=list.length,ms=performance.now()-start;
   let overlaps=0;
   for(let i=0;i<n;i++)for(let j=0;j<i;j++)if(list[i].pos.distanceTo(list[j].pos)<list[i].r+list[j].r)overlaps++;
   const mass=()=>list.reduce((s,p)=>s+p.kg,0),before=mass();
   $('brush-undo').click();const undo=list.length;$('brush-redo').click();
   for(let i=0;i<5;i++)MatterBrush.step(.000003);
   return {n,undo,cap:MatterBrush.cap,ms,overlaps,settled:list.filter(p=>p.body).length,ratio:mass()/before,finite:list.every(p=>Number.isFinite(p.pos.x+p.vel.y))};
 })()`);
 console.log('brush',brush);assert.ok(brush.n>30&&brush.n<=brush.cap&&brush.undo<brush.n&&brush.finite);assert.equal(brush.overlaps,0);assert.ok(Math.abs(brush.ratio-1)<1e-8);
 await evalJS('testStep()');await save('paint');
 await evalJS("MatterBrush.clear();brush=-1;paused=false;window.f0=C.fov;window.t0=simClock.years;document.activeElement.blur()");
 await page.keyboard.press('p');
 const shots=[];
 for(const ev of [-4,0,4]){
   shots.push(await evalJS(`(()=>{
     $('photo-ev').value=${ev};$('photo-ev').dispatchEvent(new Event('input'));
     $('camera-dof').value=2;testStep();
     const g=R.getContext(),a=new Uint8Array(64*64*4);
     g.readPixels(0,0,64,64,g.RGBA,g.UNSIGNED_BYTE,a);
     return [photoEV.value,paused,C.fov,a.reduce((s,v,i)=>s+(i%4===3?0:v),0)/12288,simClock.years===t0,!!CP.readBuffer.depthTexture]
   })()`));await save('ev'+ev);
 }
 console.log('photos',shots);assert.ok(shots.every(s=>s[1]&&s[4]));assert.ok(shots[2][3]>shots[0][3]);
 await evalJS("$('camera-fov').value=68;testStep()");
 if(process.env.EXPORT){
   const download=page.waitForEvent('download',{timeout:240000});
   await evalJS("$('camera-resolution').value='3840';Photo.capture()");
   await (await download).saveAs(process.env.EXPORT);
 }
 const solarLight=await evalJS(`(()=>{
  const b=mainStar(),p=C.position.clone(),old=C.quaternion.clone(),out=[];
  C.position.copy(b.pos).addScaledVector(XA,b.vr*23);C.lookAt(b.pos);C.near=b.vr*.01;C.updateProjectionMatrix();C.updateMatrixWorld();
  for(const ev of [-6,0,4]){
   photoEV.value=ev;Photo.prepare();observerLight(0);draw();
   const g=R.getContext(),a=new Uint8Array(4);g.readPixels(g.drawingBufferWidth>>1,g.drawingBufferHeight>>1,1,1,g.RGBA,g.UNSIGNED_BYTE,a);
   out.push(Array.from(a));
  }
  C.position.copy(p);C.quaternion.copy(old);return out;
 })()`);
 console.log('star',solarLight);assert.ok(solarLight[0][0]>140);
 await page.keyboard.press('p');
 assert.ok(await evalJS('!paused&&C.fov===f0&&!exposureMode.value'));
 await evalJS(`paused=true;testStep();
 C.position.copy(sel.pos).addScaledVector(XA,1.08*sel.vr);
 SurveyFlight.approach();if(vm!=='surf')throw Error('automatic approach');
 SurveyFlight.leave(true);focusStart(sel);SurveyFlight.quickLand(sel);window.surfaceTrials=0`);
 const landed=await evalJS(`(()=>{for(let i=0;i<100&&SurveyFlight.state.mode;i++)SurveyFlight.step(sel,.03);
 return [vm,SurveyFlight.state.agl,$('stick-zone').hidden,SurveyFlight.state.mode]})()`);
 console.log('landed',landed);assert.equal(landed[2],!sys.touch);
 if(!sys.touch){
   await page.keyboard.down('w');await page.keyboard.down('Shift');
   console.log('walk',await evalJS("window.oldsl=sl.clone();SurveyFlight.step(sel,.05);[sl.distanceTo(oldsl)*6371000,SurveyFlight.state.agl,KY.sh]"));
   await page.keyboard.up('w');await page.keyboard.up('Shift');await page.keyboard.press('Space');
   const jump=await evalJS('SurveyFlight.step(sel,.05);SurveyFlight.state.agl');
   console.log('jump',jump);assert.ok(jump>1.8);
 }
 await evalJS(`SurveyFlight.leave();for(let i=0;i<220&&vm==='surf';i++)SurveyFlight.step(sel,.05);testStep()`);
 assert.ok(await evalJS("vm==='free'&&$('stick-zone').hidden"));
 const orbit=await evalJS(`(()=>{
  const trio=B.filter(b=>b.rail?.days),j=trio[0].par;
  let min=100,err=0;
  for(let i=0;i<1000;i++){
   for(const b of trio)railStep(b,1/365.25);
   min=Math.min(min,trio[0].pos.distanceTo(j.pos)/j.vr);
   err=Math.max(err,Math.abs(Math.cos(trio[0].rail.lon-3*trio[1].rail.lon+2*trio[2].rail.lon)+1));
  }
  return [min,err,j.pgxRing.outer];
 })()`);
 console.log('orbit',orbit);assert.ok(orbit[0]>orbit[2]&&orbit[1]<1e-9);
 const result=await evalJS(`(()=>{
   const b=B.find(x=>x.name==='Пан');
   select(b);cam.t.copy(b.pos);cam.f=fol=b;cam.o.setScalar(0);cam.d=cam.dg=b.vr*5;cam.th=brightAngle(b);cam.ph=approachPitch(b,cam.th);collapsed=true;syncHUD();
   testStep();return {pan:b.u.ridge.value,debug:$('dbg')?.textContent}
 })()`);
 console.log(result);await save('pan');assert.ok(!result.debug);
}).catch(e=>{console.error(e);process.exitCode=1});
