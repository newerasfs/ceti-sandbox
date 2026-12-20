// Evolution of the four launcher examples on an isolated Earth-mass target.
// 'touch' and 'first' are zero-based step indices, -1 means no event.
// 'many' is the peak measured population and 'best' is the peak number
// of candidate packets. 'err' is the final relative mass residual.
const run=require('./browser.cjs');
run(async page=>{
  await page.evaluate(()=>{Math.random=SurveyField.random(2088);pgx.worker=false});
  for(const key of ['join','graze','eject','stream']){
    const stats=await page.evaluate(key=>{
      clear();trOn=false;sel=fol=null;
      const a=add(mk({name:'Trial',kind:'rock',rE:1,mE:1,sd:5,tv:2,water:0,atm:0,tilt:0,rp:1}));
      C.position.set(0,0,a.vr*7);C.up.set(0,1,0);C.lookAt(a.pos);C.updateMatrixWorld();
      const b=launchExample(a,key),start=pgx.totals().m;
      let first=-1,touch=-1,many=0,best=0,arc=0,dt=0,peak=0;
      for(let j=0;j<800;j++){
        const h=pgxFrameLimit();if(!B.length||!Number.isFinite(h))break;
        step(h);coll(h);impStep(h,1/60);
        dt+=h;
        if(j%8===7){pgxRings(dt,false);thermo(dt,1/60,dt);dt=0}
        if(ENC.length&&touch===-1)touch=j;
        const r=a.pgxRing||b.pgxRing;if(r&&first===-1)first=j;
        if(j%10===0){
          let inOrbit=0;
          for(const f of packetPools)for(let i=0;i<f.count;i++){
            arc=Math.max(arc,f.arc[i]);if(f.arc[i]>=FRACTURE.orbitArc)inOrbit++;
          }
          best=Math.max(best,inOrbit);
          if(r)many=Math.max(many,r.count);
          peak=Math.max(peak,FRG.used+nd);
        }
        fc++;
      }
      return {key,touch,first,bodies:B.length,peak,best,arc,many,err:Math.abs(1-pgx.totals().m/start)};
    },key);
    console.log(JSON.stringify(stats));
    if(!(stats.err<1e-9)||stats.first>=0&&stats.first<=stats.touch)
      throw Error('Mass or capture timing failed in '+key);
  }
}).catch(e=>{console.error(e);process.exitCode=1});
