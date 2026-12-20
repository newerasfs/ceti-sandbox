// Capture the real WebGL canvas. Each isolated test starts at first
// contact in the barycentric frame. Run with DESKTOP=1 for the large LOD.
const run=require('./browser.cjs'),fs=require('fs'),path=require('path');
run(async page=>{
  await page.evaluate(()=>{
    Math.random=SurveyField.random(9160);clear();trOn=false;sel=fol=null;
    pgx.worker=false;
    window.pair=function(u,angle,r=1){
      clear();
      const a=add(mk({name:'Earth',kind:'rock',rE:1,mE:1,sd:4,tv:2,water:.7,atm:0,tilt:0,rp:1})),
        b=add(mk({name:'Mars',kind:'airless',rE:r,mE:r**3,water:0,atm:0,sd:29,tv:9,tilt:0,rp:1}));
      const d=(a.vr+b.vr)*.999,speed=u*Math.sqrt(2*G*(a.m+b.m)/d);
      a.pos.x=-d*b.m/(a.m+b.m);b.pos.x=a.pos.x+d;
      b.vel.set(-speed*Math.cos(angle),speed*Math.sin(angle),0);
      const v=b.vel.clone().multiplyScalar(-b.m/(a.m+b.m));a.vel.add(v);b.vel.add(v);
      cam.t.setScalar(0);cam.d=cam.dg=5.6*a.vr;cam.th=1.38;cam.ph=1.55;setCam();
      C.fov=47;C.zoom=1;
      window.track={a,b,h:d/speed*.035,frame:0};
    };
  });
  const series=[[.91,.93,.89,[19]],[1.75,1.33,.74,[28]],[2.65,.63,.76,[59]]];
  const files=['contact.jpg','grazing.jpg','ejecta.jpg'];
  for(const [u,angle,size,frames] of series){
    await page.evaluate(async(args)=>{pair(...args);frm();await Promise.all(B.map(x=>x.atlas?.pending));},[u,angle,size]);
    for(const frame of frames){
      const res=await page.evaluate(frame=>{
        const {a,b,h}=window.track;
        while(window.track.frame<frame){
          const dt=Math.min(pgxFrameLimit(),h);
          step(dt);coll(dt);impStep(dt,1/60);
          pgxRings(dt,false);drawFlashes(dt);fc++;window.track.frame++;
        }
        frm();cam.th=1.36;cam.ph=1.53;cam.d=a.vr*(frame>50?8:6.4);cam.t.copy(a.pos).multiplyScalar(.21);
        setCam();C.near=cam.d*.001;C.updateProjectionMatrix();C.updateMatrixWorld();
        for(const x of B)if(!x.star)x.u.uL.value.set(-.42,.51,.71).normalize();
        pgxDraw(0);draw();
        return {frame,N:nd+FRG.used,nb:B.length,grains:grainBatch.count,cp:!!CP,
          data:cv.toDataURL('image/jpeg',.95)};
      },frame);
      const name=files.shift();
      fs.writeFileSync(path.join(__dirname,'captures',name),Buffer.from(res.data.split(',')[1],'base64'));delete res.data;console.log(name,res);
    }
  }
}).catch(e=>{console.error(e);process.exitCode=1});
