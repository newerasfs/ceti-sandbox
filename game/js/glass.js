// Liquid Glass 1.4.1. Observe the actual controls, including subsequently built
// tree nodes and search results. Never clone a control or intercept its events.
(()=>{
 const api=window.LiquidGlass;
 if(!api||!window.IntersectionObserver||!window.ResizeObserver)return;
 const {glass}=api,body=document.body;
 const selector='button,summary,#communities a,.glass-select,.glass-switch';
 const reduce=matchMedia('(prefers-reduced-transparency: reduce)');
 const minimal=matchMedia('(prefers-reduced-motion: reduce)');
 const visible=new Set(),copies=new Map();
 let flat=false;
 try{flat=JSON.parse(localStorage.getItem('os3d')||'{}').bl===false}catch{}
 body.classList.toggle('flat',flat);

 // Safari/Firefox lack SVG backdrop filters. Sample just the rectangle under
 // each control into the library's boxed SVG lens before WebGL discards the frame.
 let last=0,menuFrame=0;
 function sample(...layers){
  const now=performance.now();
  if(!copies.size||now-last<40)return;
  last=now;
  const sources=layers.map(c=>[c,c.getBoundingClientRect()]);
  const targets=[];
  for(const {ctx,pane} of copies.values())targets.push([ctx,pane,pane.view.getBoundingClientRect()]);
  for(const [ctx,pane,b] of targets){
   const canvas=ctx.canvas;
   if(!b.width||!b.height||!pane.lens)continue;
   const pad=pane.pad||0,w=Math.round(b.width+2*pad),h=Math.round(b.height+2*pad);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   ctx.clearRect(0,0,w,h);
   for(const [c,r] of sources){
    if(!r.width||!r.height||!c.width||!c.height)continue;
    ctx.drawImage(c,r.x-b.x+pad,r.y-b.y+pad,r.width,r.height);
   }
   const filter=pane.lens.url+' saturate(1.25)';
   if(canvas.style.filter!==filter)canvas.style.filter=filter;
   if(canvas.style.inset!==-pad+'px')canvas.style.inset=-pad+'px';
  }
 }
 function paintMenu(){
  menuFrame=0;
  if(!body.classList.contains('opening')||!copies.size||document.getElementById('launch').hidden)return;
  sample(...document.querySelectorAll('#observatory>canvas'));
  menuFrame=requestAnimationFrame(paintMenu);
 }
 function mount(el){
  if(flat||reduce.matches||!el.isConnected||glass.get(el))return;
  if(el.matches('.glass-switch')){
   glass(el,{type:'switch'});return;
  }
  const pane=glass(el,{type:'button',tone:'dark',tint:'transparent'});
  if(pane.way==='copy'){
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
   if(!ctx)return;
   canvas.className='lens-sample';
   pane.view.append(canvas);
   copies.set(el,{ctx,pane});
   window.cetiGlassFrame=sample;
   if(!menuFrame)menuFrame=requestAnimationFrame(paintMenu);
  }
 }
 function unmount(el){
  copies.delete(el);
  if(!copies.size)delete window.cetiGlassFrame;
  glass.remove(el);
 }
 function sync(){
  flat=body.classList.contains('flat');
  for(const el of visible)flat||reduce.matches?unmount(el):mount(el);
 }
 reduce.addEventListener('change',sync);
 new MutationObserver(()=>{if(flat!==body.classList.contains('flat'))sync()})
  .observe(body,{attributes:true,attributeFilter:['class']});

 // Only visible controls own displacement maps. The short delay avoids rebuilding
 // them while an open panel scrolls, snaps to a new height or changes tabs.
 const release=new WeakMap();
 const watch=new IntersectionObserver(entries=>{
  for(const {target:el,isIntersecting} of entries){
   clearTimeout(release.get(el));
   if(isIntersecting&&el.isConnected){visible.add(el);mount(el)}
   else{
    visible.delete(el);
    release.set(el,setTimeout(()=>unmount(el),300));
   }
  }
 },{rootMargin:'24px'});
 function register(node){
  if(node.nodeType!==1||node.closest('lg-layer,.lg-store')||!node.isConnected)return;
  const wrap=input=>{
   if(input.parentNode.matches('.glass-select,.glass-switch'))return;
   const shell=document.createElement('span');
   shell.className=input.matches('select')?'glass-select':'glass-switch';
   input.before(shell);shell.append(input);watch.observe(shell);
  };
  if(node.matches('input[type=checkbox],select'))wrap(node);
  node.querySelectorAll('input[type=checkbox],select').forEach(wrap);
  if(node.matches(selector))watch.observe(node);
  node.querySelectorAll(selector).forEach(el=>watch.observe(el));
 }
 function forget(el){
  watch.unobserve(el);visible.delete(el);clearTimeout(release.get(el));unmount(el);
 }
 new MutationObserver(records=>{
  for(const change of records){
   if(change.target.closest('lg-layer,.lg-store'))continue;
   for(const n of change.removedNodes){
    if(n.nodeType!==1||n.isConnected||n.localName==='lg-layer')continue;
    if(n.matches(selector))forget(n);
    n.querySelectorAll(selector).forEach(forget);
   }
   change.addedNodes.forEach(register);
  }
 }).observe(body,{childList:true,subtree:true});

 // A small reflection follows the pointer without a perpetual animation loop.
 document.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse'||minimal.matches||flat)return;
  const el=e.target.closest('.lg-button');
  if(!el||el.disabled)return;
  const r=el.getBoundingClientRect();
  el.style.setProperty('--beam-x',Math.round(e.clientX-r.left)+'px');
  el.style.setProperty('--beam-y',Math.round(e.clientY-r.top)+'px');
 },{passive:true});
})();
