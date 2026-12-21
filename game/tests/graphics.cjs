const {chromium}=require('playwright'),fs=require('fs');
// Run against a local static server. See GRAPHICS.md for presets and measurements.
const mode=process.argv[2]||'survey', port=Number(process.env.PORT||8172);
const dir=(process.env.CAPTURES||('results/'+mode))+'/';
let failed=false;
fs.mkdirSync(dir,{recursive:true});
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
try {
const p=await browser.newPage({viewport:{width:560,height:320},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
p.on('pageerror',e=>{failed=true;console.error(e.message)});
p.on('console',m=>{if(m.type()==='error')failed=true;if(['warning','error'].includes(m.type()))console.log(m.type(),m.text().slice(0,800))});
await p.addInitScript(()=>{let seed=149;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296); localStorage.setItem('os3d',JSON.stringify({tier:'economy',tr:false,bl:false}))});
await p.goto('http://127.0.0.1:'+port); await p.locator('#startOrbit').click({timeout:20000});
await p.waitForFunction(()=>window.cetiShell&&!window.cetiShell.active,null,{timeout:120000});
console.log('ready',await p.evaluate(()=>{paused=true;cancelAnimationFrame(frameRequest);return [B.length,R.getContext().getParameter(R.getContext().getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)]}));
await p.evaluate(()=>{
 document.body.classList.add('nohud');
 window.caseScene=(opt)=>{
  if(vm==='surf')exitSurf();
  select(null);clear();cancelFlight();C.clearViewOffset();C.zoom=1;
  let seed=119;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const s=add(mk({name:'Sun',star:ST[2]}));
  const b=opt.star?s:add(mk({name:'Test',kind:'rock',mE:6,rE:1.75,atm:2.1,water:.41,tilt:.1,sd:7.23,...opt,pos:V3((opt.a||1.06)*AU_SCENE,0,0)}));
  if(!b.star){b.vel.z=Math.sqrt(G/b.pos.x);thermo(0,0)}
  focusStart(b);cam.th=2.57;cam.ph=1.38;cam.d=cam.dg=b.vr*(opt.dist||3.12);setCam();C.updateProjectionMatrix();frameAA.reset();frm();
  return b.star?'star':[FieldModels.type(b),b.T,b.atm,b.u.cloudK.value];
 };
 window.drawTest=()=>{frm();return cv.toDataURL()};
});
async function shot(name){
 const data=await p.evaluate(()=>drawTest());fs.writeFileSync(dir+name+'.png',Buffer.from(data.split(',')[1],'base64'));console.log('shot',name,data.length)
}
const frames=async n=>{for(let i=0;i<n;i++)await p.evaluate(()=>{frm();R.getContext().finish()})};
switch(mode){
case 'survey': {
  await p.setViewportSize({width:224,height:128});
  const specs=await p.evaluate(()=>{
   const options={
    super_earth:{water:0,a:1.55,atm:1.5},titan_like:{kind:'cryo',titanProfile:0,mE:.04,rE:.5,water:0,a:11},
    ammonia:{kind:'ammonia',a:2.08},mixed:{kind:'mixed',a:1.9},earth:{fx:1,name:'Earth',mE:1,rE:1,atm:1,water:.71,a:1},
    airless:{kind:'airless',water:0,atm:0},martian:{water:0,rE:.64,mE:.23,atm:.12,a:1.61},
    desert:{water:0,rE:1,mE:1,atm:.34,a:.7},frozen:{water:.72,a:3.1,atm:1},glacial:{water:.65,atm:1,a:1.4},
    io:{fx:1,name:'Io',kind:'airless',rE:.29,mE:.015,a:5,atm:0,water:0},
    lava:{water:0,hot:1600,rE:1,atm:.4,a:.45},marine:{water:.72,rE:1.13,mE:1.5,a:1.02,atm:1},
    lacustrine:{water:.1,rE:.94,mE:1,a:1.12,atm:1},island:{water:.32,rE:1.4,mE:3,atm:1},
    oceanic:{water:.96,rE:1.3,kind:'ocean',atm:1},superoceanic:{water:.97,rE:2,kind:'ocean',atm:1},
    venusian:{water:0,atm:92,a:.72},hothouse:{water:.45,rE:1,atm:1,a:.82,hot:30},
    gas_giant:{kind:'gas',mE:320,rE:11,a:5},ice_giant:{kind:'ice',mE:15,rE:4,a:14},
    oceanic_giant:{kind:'ocean',mE:9,rE:2.9,water:1,atm:1},
    titan:{fx:1,name:'Titan',kind:'cryo',rE:.4,mE:.0225,water:0,atm:1.5,a:9.58}
   };
   for(const key of Object.keys(WORLD_TYPES))options[key]??={kind:key,rE:1,mE:1,a:1.08,atm:1};
   return options;
  });
  let rows=[];
  for(const [name,opts] of Object.entries(specs)){
   if(process.argv[3]&&!process.argv[3].split(',').includes(name))continue;
   try{
   const row={name},report=await p.evaluate(o=>caseScene(o),opts);
   row.type=report[0];row.temp=report[1];
   await p.evaluate(async()=>{await sel.atlas.pending;await sel.atlas.job;frm()});
   await shot(name+'-1');
   row.descent=await p.evaluate(()=>{
    SurveyFlight.begin(sel,true,false);
    for(let i=0;i<160&&SurveyFlight.state.agl>9000;i++)surfCam(sel,.065);
    return SurveyFlight.state.agl;
   });
   await shot(name+'-2');
   await p.evaluate(async()=>{
    if(!SurveyField.cloudDeck(sel))await Promise.all([FieldModels.prepare(SurveyField.profile(sel)),GroundMaterials.prepare()]);
    for(let i=0;i<500&&SurveyFlight.state.mode;i++)surfCam(sel,.065);
    for(let i=0;i<22;i++)surfCam(sel,.04);
   });
   await shot(name+'-3');
   Object.assign(row,await p.evaluate(()=>{
    const st=SurveyFlight.state,sc=st.map?.scatter;
    return {agl:st.agl,type:FieldModels.type(sel),gas:SurveyField.cloudDeck(sel),models:sc?.ready,drawn:sc?.pools.reduce((n,x)=>n+x.count,0),gl:R.getContext().getError(),width:sel.atlas.grid?.w}
   }));
   const expected=name==='titan'?'titan_like':name;
   if(row.type!==expected||row.gl||!(row.agl<3&&row.descent>1000&&row.descent<=9000)||!row.gas&&!row.models)
     throw Error('Unexpected survey result '+JSON.stringify(row));
   rows.push(row);console.log(JSON.stringify(row));
   fs.writeFileSync(dir+'cases.json',JSON.stringify(rows,null,2))
   }catch(e){failed=true;console.error('failure',name,e.message);if(p.isClosed())throw e}
  }
  break;
}
case 'nova': {
  await p.setViewportSize({width:560,height:320});
  console.log('star',await p.evaluate(()=>caseScene({star:true,dist:113})));
  await frames(3);await shot('star');
  console.log(await p.evaluate(()=>{
   const log=[];
   for(const dist of [20,41,60,95,113,160,400,850]){
    cam.d=cam.dg=dist*sel.vr;setCam();C.updateMatrixWorld();starOptics(sel,1,0);
    log.push([dist,sel.px,sel.mesh.material.uniforms.k.value,sel.fl.material.uniforms.pointMix.value,sel.fl.material.uniforms.gain.value]);
   }
   for(const [dist,px,disk,point,gain] of log){
     if(Math.abs(disk+point-1)>1e-5||!(gain>0)||px<=2.5&&disk!==0)throw Error('star transition '+dist);
   }
   return log
  }));
  for (let [id,mass,expected] of [[5,.6,'Ia'],[8,20,'ns'],[8,30,'bh']]){
   const row=await p.evaluate(([id,mass,expected])=>{
     const assert=(ok,msg)=>{if(!ok)throw new Error(msg)};
     clear();select(null);const s=add(mk({name:'Test',star:ST[id]}));s.m=mass;focusStart(s);
     setTimeRate(1/secondsPerYear);startNova(s);setTimeRate(.05);
     const n=NV;assert(n.o===expected,'type');
     novaStep(0);assert(n.t===0,'pause');
     novaStep(.8*n.year);assert(s.mesh.scale.x<s.vr&&s.mesh.scale.x>0&&!n.x,'collapse');
     novaStep(.8*n.year);assert(n.x,'flash');
     const old=n.r,light=n.lightR;
     novaStep(100/secondsPerYear);
     const velocity=(n.r-old)/NOVA.kmSec*secondsPerYear/100,photon=(n.lightR-light)/NOVA.kmSec*secondsPerYear/100;
     assert(Math.abs(velocity-10000)<.1&&Math.abs(photon-299792.458)<.01,'velocities');
     frameNova();setCam();C.updateProjectionMatrix();frm();
     return {velocity,photon,expected}
   },[id,mass,expected]);
   console.log('measured',row);
   if (expected==='ns')await shot('flash');
   await p.evaluate(()=>{novaStep(NOVA.year*.8);frameNova()});
   if(expected==='ns')await shot('shock');
   console.log('evolution',await p.evaluate(()=>{
    const n=NV;
    novaStep(3*NOVA.year);frameNova();
    if(!n.b||n.o==='ns'&&!n.nb.spin||n.o==='bh'&&!n.nb.dk||n.o==='Ia'&&B.length)throw Error('wrong core '+n.o);
    novaStep(16*NOVA.year);
    if(NV||nebulae.length!==1||!S.children.includes(n.sh))throw Error('remnant lost');
    const r=nebulae[0].r;
    advanceSimulation(.02,.07);
    if(!(nebulae[0].r>r))throw Error('stale nebula');
    saveNebulae();const saved=readNebulae();
    if(saved.length!==1)throw Error('storage');
    A.remnants();
    if(nebulae.length!==1||B.length!==+(n.o!=='Ia')||!Number.isFinite(nebulae[0].r))throw Error('restore');
    return [n.o,B.length,nebulae[0].r]
   }));
   await frames(2);if(expected==='ns')await shot('nebula');
  }
  await p.evaluate(()=>{clear();if(nebulae.length||R.getContext().getError())throw Error('cleanup or GL')})
  break;
}
case 'scenes': {
  for(let [name,opts] of Object.entries({super:{},titan:{name:'Titan',fx:1,kind:'cryo',mE:.0225,rE:.4,atm:1.5,water:0,a:9.58},methane:{kind:'cryo',titanProfile:0,mE:.04,rE:.5,water:0,a:11},ammonia:{kind:'ammonia',a:2.02},star:{star:true,dist:113},ground:{kind:'airless',rE:.56,mE:.14,atm:0,water:0}})){
   console.log(name,await p.evaluate(o=>caseScene(o),opts));await frames(3);await shot(name);
   if(name==='ground'){
   await p.evaluate(()=>SurveyFlight.quickLand(sel));await p.waitForFunction(()=>{SurveyFlight.step(sel,.05);return SurveyFlight.state.mode===0},null,{timeout:60000});
   await p.evaluate(()=>{for(let i=0;i<30;i++)surfCam(sel,.05)});await frames(5);await p.waitForTimeout(1000);
   console.log('landing',await p.evaluate(()=>{for(let i=0;i<60;i++)surfCam(sel,.05);const m=SurveyFlight.state.map;return [SurveyFlight.state.agl,m?.scatter?.ready,m?.scatter?.cells.size,m?.scatter?.pools.length]}));
   await shot('land')
   }
  }
  break;
}
case 'palette': {
  await p.setViewportSize({width:448,height:256});
  const seeds=[11,45,19.5,3.25,8,5.75];
  const rows=[];
  const opts=seeds.map(sd=>({kind:'ammonia',sd,a:2.08,rE:1.04,mE:.96,dist:2.95}));
  opts.push({kind:'cryo',sd:3.71,a:11,rE:.5,mE:.04,titanProfile:1},{kind:'cryo',sd:3.71,a:11,rE:.5,mE:.04,titanProfile:4});
  opts.push({a:1.28,sd:5.72,water:.7},{a:1.32,sd:12.41,water:.08},{a:1.59,sd:8.13,water:.87});
  for(const [i,opt] of opts.entries()){
   const row=await p.evaluate(async o=>{
    caseScene(o);await sel.atlas.pending;
    return {type:FieldModels.type(sel),sd:sel.sd,palette:solutionTones.indexOf(sel.solutionTones),
      opacity:sel.surfaceTraits.opacity,T:sel.T,width:sel.atlas.grid?.w};
   },opt);
   console.log(row);
   if(i<6&&row.palette!==i)throw Error('wrong palette');
   await p.waitForTimeout(500);await frames(1);await shot('sample'+i);rows.push(row);
   fs.writeFileSync(dir+'gallery.json',JSON.stringify(rows,null,2))
  }
  break;
}
case 'perf': {
  await p.setViewportSize({width:320,height:180});
  await p.evaluate(()=>caseScene({}));await frames(3);
  await p.evaluate(()=>sel.atlas.pending);await p.waitForTimeout(600);
  const result=[];
  for (let key of ['economy','balanced','high','ultra']){
   const row=await p.evaluate(async key=>{
    $('render-tier').value=key;$('render-tier').dispatchEvent(new Event('change'));
    frm();await sel.atlas.pending;await new Promise(r=>setTimeout(r,600));
    const r=R.getContext(),pix=new Uint8Array(4),deltas=[];
    const one=async()=>{await new Promise(requestAnimationFrame);frm();r.readPixels(0,0,1,1,r.RGBA,r.UNSIGNED_BYTE,pix)};
    for(let i=0;i<4;i++)await one();
    let t=performance.now();
    for(let i=0;i<12;i++){
     await one();const next=performance.now();deltas.push(next-t);t=next;
    }
    return {key,w:cv.width,h:cv.height,fps:12000/deltas.reduce((a,b)=>a+b),deltas};
   },key);
   result.push(row);console.log(row);fs.writeFileSync(dir+'perf.json',JSON.stringify(result))
  }
  break;
}
default:throw Error('Expected survey, scenes, nova, palette or perf');
}
if(failed)throw Error('Rendering checks failed');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
