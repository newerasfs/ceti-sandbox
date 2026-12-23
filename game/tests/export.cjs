const assert=require('node:assert/strict');
const fs=require('node:fs');
require('./browser.cjs')(async page=>{
 await page.evaluate(()=>{
   focusStart(B.find(b=>b.name==='Mars'));
   $('render-mode').value='photo';$('render-mode').dispatchEvent(new Event('change'));
   frm();
   window.snapshot=()=>[cv.width,cv.height,R.getPixelRatio(),CP._pixelRatio,
     CP.readBuffer.width,CP.readBuffer.height,C.aspect,...C.projectionMatrix.elements,
     bloom.renderTargetBright.width,bloom.renderTargetBright.height,UH.value,SF.material.uniforms.pixelRatio.value];
 });
 const dimensions=[];
 for(const edge of [1920,2560,3840]){
   if(edge!==1920)await page.setViewportSize(edge===2560?{width:340,height:720}:{width:720,height:340});
   const expected=await page.evaluate(edge=>{
     rs();const before=snapshot();$('camera-resolution').value=String(edge);
     Photo.capture();Photo.capture();
     if(!document.getElementById('camera-save').disabled||Photo.exporting)throw Error('missing lock');
     if(JSON.stringify(before)!==JSON.stringify(snapshot()))throw Error('view changed');
     return [Math.round(edge*Math.min(1,C.aspect)),Math.round(edge*Math.min(1,1/C.aspect))];
   },edge);
   const download=await downloads.next();
   const bytes=fs.readFileSync(await download.path());
   assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],expected);
   dimensions.push([...expected,bytes.length]);
 }
 const bridge=await page.evaluate(async()=>{
   let chunks=0,total=0,max=0,size=0,done=false;
   window.CetiAndroid={
     beginPng(name,n){size=n;return 7},
     appendPng(token,part){chunks++;total+=atob(part).length;max=Math.max(max,part.length);return token===7},
     finishPng(){done=true;return true}
   };
   $('camera-resolution').value='1920';Photo.capture();
   for(let i=0;!done&&i<3000;i++)await new Promise(r=>setTimeout(r,20));
   cetiPngFinished(6);const held=$('camera-save').disabled;
   cetiPngFinished(7);
   return {done,chunks,max,size,total,held,released:!$('camera-save').disabled};
 });
 console.log({dimensions,bridge});assert.equal(downloads.count,3);
 assert.ok(bridge.done&&bridge.total===bridge.size&&bridge.max<=65536&&bridge.held&&bridge.released);
},{beforeStart(page){page.on('download',d=>downloads.add(d))}}).catch(e=>{console.error(e);process.exitCode=1});
const downloads={
 count:0,waiting:[],queue:[],
 add(d){this.count++;if(this.waiting.length)this.waiting.shift()(d);else this.queue.push(d)},
 next(){return this.queue.shift()||new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('download timeout')),120000);
   this.waiting.push(d=>{clearTimeout(timer);resolve(d)});
 })}
};
