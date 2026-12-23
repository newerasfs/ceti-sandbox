// Фотокамера. EV — поправка в ступенях к замеру или к фиксированной экспозиции.
const Photo=(()=>{
 const controls=$('camera-optics'),grid=$('camera-grid'),ev=$('photo-ev');
 const option=id=>$('camera-'+id),num=id=>option(id).valueAsNumber;
 const uniforms={
   metering:{value:0},region:{value:new T.Vector4(.5,.5,.5,.5)},
   sunDisc:{value:new T.Vector4()},optics:{value:new T.Vector4()},
   effects:{value:new T.Vector4()},depthImage:{value:null},drift:{value:new T.Vector2()}
 };
 const last=V3(),p=V3(),move=V3(),start=V3(),oldAxis=V3(),q=V3(),axis=V3();
 let saved=null,target=null,mark=null,picking=false,exporting=false;
 const depthOK=R.capabilities.isWebGL2;
 function toggle(on){
   controls.hidden=!on;
   if(on===!!saved)return;
   if(on){
     saved={paused,fov:C.fov,brush,thr,hud:document.body.classList.contains('nohud'),
       aa:$('render-aa').value,ms:$('render-msaa').value,tier:$('render-tier').value,
       radius:bloom?.radius,strength:bloom?.strength,threshold:bloom?.threshold};
     paused=true;brush=-1;thr=false;Pilot.reset();target=sel;mark=null;
     last.copy(C.position);C.getWorldDirection(oldAxis);
   }else{
     grid.hidden=true;picking=false;target=mark=null;
     paused=saved.paused;C.fov=saved.fov;C.updateProjectionMatrix();brush=saved.brush;thr=saved.thr;
     if(saved.hud!==document.body.classList.contains('nohud'))A.hide();
     $('render-aa').value=saved.aa;$('render-msaa').value=saved.ms;
     if($('render-tier').value!==saved.tier){
       $('render-tier').value=saved.tier;$('render-tier').dispatchEvent(new Event('change'));
     }
     if(bloom)Object.assign(bloom,{radius:saved.radius,strength:saved.strength,threshold:saved.threshold});
     saved=null;Pilot.reset();
   }
   for(const id of ['render-aa','render-msaa','render-tier'])$(id).disabled=on||id==='render-msaa'&&!frameAA.samples.length||id==='render-aa'&&!CP;
   frameAA.reset();
 }
 function collision(){
   if(vm==='surf'){last.copy(C.position);return}
   move.subVectors(C.position,last);
   let t=1;
   for(const b of B){
     const r=b.vr*(b.u?.ridge.value?1.41:1.065);
     start.subVectors(last,b.pos);
     const along=start.dot(move),a=move.lengthSq(),c=start.lengthSq()-r*r;
     if(c>0&&along<0&&along*along>=a*c)t=Math.min(t,c/(-along+Math.sqrt(along*along-a*c)));
   }
   p.copy(C.position);C.position.copy(last).addScaledVector(move,t);
   // Numerical tolerance keeps subsequent sweeps on the exterior.
   if(t<1)C.position.lerp(last,1e-8);
   for(const b of B){
     const r=b.vr*(b.u?.ridge.value?1.41:1.065);
     start.subVectors(C.position,b.pos);
     if(start.lengthSq()<r*r){
       if(!start.lengthSq())start.set(0,0,1);
       C.position.copy(b.pos).addScaledVector(start.normalize(),r);
     }
   }
   if(Pilot.manual)cam.t.add(C.position).sub(p);
 }
 function before(){
   if(!saved)return;
   paused=true;collision();
   C.fov=num('fov');grid.hidden=!option('thirds').checked;
   if(bloom)bloom.strength*=num('bloom')*pgClamp(2**(.15*photoEV.value),.78,1.9);
 }
 function prepare(){
   if(!saved)return;
   C.updateMatrixWorld();C.getWorldDirection(axis);
   if(target&&!B.includes(target)){target=null;mark=null}
   const subject=mark?target:sel;
   const distance=subject?Math.max(C.near,p.subVectors(subject.pos,C.position).dot(axis)):cam.d;
   const rad=C.zoom/(2*Math.tan(C.fov*Math.PI/360));
   const u=uniforms;
   u.region.value.set(.5,.5,.32,.32);
   if(subject){
     q.copy(subject.pos).project(C);
     const r=pgClamp(rad*subject.vr/distance,.004,.52);
     if(q.z<=1&&Math.abs(q.x)<1.1&&Math.abs(q.y)<1.1)
       u.region.value.set(.5+.5*q.x,.5+.5*q.y,.69*r/C.aspect,.69*r);
   }
   const focus=mark?Math.max(C.near,p.subVectors(mark,C.position).dot(axis)):Math.max(C.near,distance-(subject?.vr||0)*.85);
   const blur=option('motion').checked;
   if(!exporting){
     q.copy(C.position).addScaledVector(oldAxis,focus).add(last).sub(C.position).project(C);
     u.drift.value.set(q.x*.26,q.y*.26).clampLength(0,.045);
     oldAxis.copy(axis);last.copy(C.position);
   }
   u.optics.value.set(focus,depthOK?num('dof'):0,blur?1:0,C.aspect);
   u.effects.value.set(num('vignette'),num('grain'),num('grade'),num('detail'));
   u.metering.value=+option('auto').checked;
   const star=mainStar();u.sunDisc.value.set(-4,-4,0,0);
   if(star&&p.subVectors(star.pos,C.position).dot(axis)>0){
     q.copy(star.pos).project(C);
     u.sunDisc.value.set(.5+.5*q.x,.5+.5*q.y,rad*star.vr/p.dot(axis),visibleStar(star,C.position));
   }
 }
 cv.addEventListener('pointerdown',e=>{
   if(!saved||!picking)return;
   e.stopImmediatePropagation();e.preventDefault();
   const h=MatterBrush.hit(e);target=h.body;mark=h.point.add(target?.pos||ZERO);picking=false;
   say(target?'Фокус · '+bodyName(target):'Фокус по точке');
 },true);
 option('pick').onclick=()=>{picking=true;$('settings').hidden=true;say('Коснитесь точки фокусировки')};
 option('hide').onclick=()=>{$('settings').hidden=true;A.hide()};
 if(!depthOK){option('dof').disabled=true;option('dof').title='Нужен WebGL 2'}
 for(const slider of controls.querySelectorAll('input[type=range]')){
   slider.oninput=()=>slider.nextElementSibling.value=slider.value.replace('.',',');slider.oninput();
 }
 let pending=null;
 function complete(token){
   if(pending===token){pending=null;option('save').disabled=false}
 }
 window.cetiPngFinished=id=>{
   if(pending?.id===id)complete(pending);
 };
 function encodePart(blob){
   return new Promise((resolve,reject)=>{
     const reader=new FileReader();
     reader.onload=()=>resolve(reader.result.split(',',2)[1]);
     reader.onerror=reader.onabort=()=>reject(Error('PNG encoding'));
     reader.readAsDataURL(blob);
   });
 }
 async function save(token,blob,name){
   if(pending!==token)return;
   try{
     if(!blob||blob.type!=='image/png')throw Error('PNG encoding');
     const bridge=window.CetiAndroid;
     if(bridge){
       token.id=bridge.beginPng(name,blob.size);
       if(!token.id)throw Error('PNG size or name');
       const chunk=48*1024;
       for(let i=0;i<blob.size;i+=chunk){
         const data=await encodePart(blob.slice(i,i+chunk));
         if(pending!==token||!bridge.appendPng(token.id,data))throw Error('PNG transfer');
         option('save').textContent=Math.min(100,Math.floor((i+chunk)*100/blob.size))+'%';
       }
       if(!bridge.finishPng(token.id))throw Error('PNG picker');
       return; // Hold the token until the picker and background copy settle.
     }
     const a=document.createElement('a');a.href=URL.createObjectURL(blob);
     a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   }catch(error){
     if(token.id)window.CetiAndroid?.cancelPng(token.id);
     console.warn(error);say('Не удалось сохранить снимок');
   }finally{
     if(token.label)option('save').textContent=token.label;
   }
   complete(token);
 }
 function capture(){
   if(!saved||pending||contextLost)return;
   const max=+option('resolution').value;
   const w=Math.round(max*Math.min(1,C.aspect)),h=Math.round(max*Math.min(1,1/C.aspect));
   const gl=R.getContext(),viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
   const limit=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),R.capabilities.maxTextureSize);
   if(!w||!h||w>viewport[0]||h>viewport[1]||max>limit){
     say('Разрешение снимка не поддерживается устройством');return;
   }
   const ratio=R.getPixelRatio(),cpRatio=CP?CP._pixelRatio:1;
   const size=R.getSize(new T.Vector2()),oldUH=UH.value,oldRatio=SF.material.uniforms.pixelRatio.value;
   const style=cv.style.cssText,previous=R.getRenderTarget(),projection=C.projectionMatrix.clone();
   const token=pending={label:option('save').textContent};
   option('save').disabled=true;exporting=true;
   try{
     R.setPixelRatio(1);R.setSize(w,h,false);UH.value=h;
     if(gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw Error('PNG dimensions');
     sizeComposer(w,h,1);
     SF.material.uniforms.pixelRatio.value=h/innerHeight;
     frameAA.reset();prepare();draw();
     cv.toBlob(blob=>save(token,blob,'Ceti-'+w+'x'+h+'.png'),'image/png');
   }catch(error){
     complete(token);console.warn(error);say('Недостаточно памяти для снимка. Уменьшите разрешение.');
   }finally{
     exporting=false;UH.value=oldUH;
     C.projectionMatrix.copy(projection);C.projectionMatrixInverse.copy(projection).invert();
     SF.material.uniforms.pixelRatio.value=oldRatio;
     R.setPixelRatio(ratio);R.setSize(size.x,size.y,false);cv.style.cssText=style;
     sizeComposer(size.x,size.y,cpRatio);R.setRenderTarget(previous);frameAA.reset();
   }
 }
 option('save').onclick=capture;
 return {toggle,before,prepare,uniforms,capture,get exporting(){return exporting},get flare(){return num('flare')}};
})();
