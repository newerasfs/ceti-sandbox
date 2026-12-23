// Feed identical slots to the production kernel with and without pruning.
// No renderer, no network. Run from the repository root.
const T=require('../lib/three.min.js'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../js/brush.js'),'utf8');
const section=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const make=new Function('T','cap','prune',`
 const v=()=>new T.Vector3(),C={position:v()},d=v(),dv=v(),normal=v();
 const nodes=[],free=[],innerHeight=340,pgClamp=x=>Math.min(1,Math.max(0,x));
 const FR=1,G=39,PGSC={solarKg:1e30},FRACTURE={rockStrength:1,abrasionSpeed:1};
 const MAT={strength:[1,1,1,1]},ms=.1,unit=.000001;
 const ground=()=>2,bq=()=>new T.Quaternion();
 ${section('const EL=', 'const MatterBrush=')}
 ${section(' function remove(i)', ' function snapshot()')}
 ${section(' function split(p,', ' function integrate(p,')}
 ${section(' function merge(a,b)', ' const frames=').replace('let indexed=sweep()','let indexed=prune&&sweep()')}
 return {nodes,free,contacts};
`);
let seed=21;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function build(n,prune,scene){
 const kernel=make(T,n,prune),frames=[null,{},{}];
 seed=scene+100;
 for(let i=0;i<n;i++){
   const x=(i+.1*random())*(scene===1?.01:1);
   const p={pos:new T.Vector3(x,0,0),old:new T.Vector3(x,0,0),
     vel:new T.Vector3(random(),random(),0),local:new T.Vector3(1,0,0),
     type:i%11,r:.01,kg:1+i,temp:i,age:i,body:null,frame:null};
   if(scene>1){
     if(i%11===2)p.old.x-=2.2;
     if(i%7===1)p.pos.x-=.995;
     if(i%13===1)p.body=p.frame=frames[1];
     if(i%17===2)p.frame=frames[2];
   }
   kernel.nodes.push(p);
 }
 return kernel;
}
const timings=[];
for(const n of [320,768]){
 for(let scene=0;scene<12;scene++){
   const a=build(n,false,scene),b=build(n,true,scene);
   for(let j=0;j<3;j++){
     a.contacts();b.contacts();assert.deepEqual(a.nodes,b.nodes);
   }
 }
 for(const prune of [false,true]){
   const k=build(n,prune,0);
   for(let i=0;i<20;i++)k.contacts();
   const samples=Array.from({length:100},()=>{
     const start=performance.now();k.contacts();return performance.now()-start;
   });
   timings.push({n,prune,samples});
 }
}
console.log(JSON.stringify(timings));
