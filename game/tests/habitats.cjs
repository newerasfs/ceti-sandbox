const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const worlds=require('../data/planet_biospheres.json');
const read=name=>fs.readFileSync(path.join(__dirname,'..','js',name+'.js'),'utf8');
const terrain=read('terrain'),scatter=read('scatter');
let bed=0,wet=.65,chill=0,noise=.2;
const context={
  PlanetAtlas:{read:()=>({bed,climate:.5,habitat:{wet,chill,high:0}})},
  pgNoise:()=>noise,
  pgClamp:(x,low=0,high=1)=>Math.max(low,Math.min(x,high)),
  sstep:(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)}
};
const api=vm.runInNewContext(terrain.slice(terrain.indexOf(' function biome('),terrain.indexOf(' function sample('))+
  'const SurveyField={biome};'+scatter.slice(scatter.indexOf('class SurveyScatter'))+'\nSurveyScatter.prototype',context);
const polar={x:.1,y:.995,z:0,dot:()=>.1},eq={x:1,y:0,z:0,dot:()=>.6};
let shelves=0;
for(const doc of Object.values(worlds)){
  const b={atlas:{grid:{real:false}},u:{chartDatum:{value:{z:0,w:.93}},chartEco:{value:{x:1}}}};
  const f={b,R:6371000,scale:22000,sd:0,g:1,wind:.25,water:1,temp:288};
  const field=Object.create(api);
  field.map={f,u:{sunDir:{value:{}}}};
  field.rules=doc.rules;
  const eligible=(dir,dry)=>{
    bed=dry;
    const site=field.site(dir,Math.max(0,dry),dry,0);
    return doc.assets.filter(a=>field.accepts(a.spawn,site));
  };
  assert.equal(eligible(eq,-200).length,0);
  assert(eligible(polar,20).every(a=>a.spawn.biomes.includes('snow')));
  const shelf=eligible(eq,-.7);
  assert(shelf.every(a=>a.category==='flora'&&a.spawn.afloat));
  if(doc.rules.aquatic){
    shelves++;
    assert(shelf.length>0,doc.id);
  }else assert(!shelf.length);
  f.wind=1;
  assert.equal(eligible(eq,-.7).length,0);
  f.wind=.25;
  noise=.89;
  assert.equal(eligible(eq,-.7).length,0);
  noise=.2;
  if(doc.id==='earth'){
    const forest=eligible(eq,220).filter(a=>a.category==='flora');
    assert(forest.length>0&&forest.length<12);
    wet=.15;
    assert(eligible(eq,220).every(a=>a.category!=='flora'||!forest.includes(a)));
    wet=.65;chill=1;
    assert(eligible(eq,220).every(a=>a.spawn.biomes.includes('snow')));
    chill=0;
  }
}
console.log(Object.keys(worlds).length,'catalogs,',shelves,'coastal pools');
