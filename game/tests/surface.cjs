// Fixed body frame, landing site, camera and sunlight for longitudinal comparisons.
// CHROMIUM=/usr/bin/chromium CAPTURES=out TIER=ultra node tests/surface.cjs
const run=require('./browser.cjs');
const fs=require('node:fs'),path=require('node:path');
const {LENS,CAPTURES,TIER,TYPES,VIEWS,LIGHTS,SIZE,NO_SCATTER,LAT,LON}=process.env;
if(CAPTURES)fs.mkdirSync(CAPTURES,{recursive:true});
run(async page=>{
 const width=+(SIZE||640),height=Math.round(width*9/16);
 await page.setViewportSize({width,height});
 for(const type of (TYPES||'Earth,Mars').split(',')){
  const place=process.env.LANDMARKS?({Earth:[27.63,86.93],Mars:[-9.25,-79.50]})[type]:null;
  const result=await page.evaluate(async({type,tier,lat,lon,lens})=>{
    if(vm==='surf')SurveyFlight.leave(true);
    clear();Math.random=SurveyField.random(1024);
    renderTier=renderTiers[tier];
    R.setPixelRatio(1);rs();TU.value=1;
    const sun=add(mk(lens?{name:'Lens',star:ST[10],tilt:0,m:12,stable:lens==='stable'}:{name:'Sun',star:ST[2]}));
    const o={name:type,kind:'rock',fx:1,sd:12,rE:1,mE:1,tv:0,water:.71,atm:1,tilt:0};
    if(type==='Polar'){o.name='Earth';lat=-86;lon=0}
    if(type==='Sea'){o.name='Earth';lat=0;lon=-155}
    if(type==='Mars')Object.assign(o,{rE:.53,mE:.107,tv:1,water:0,atm:.006});
    if(type==='habitable')Object.assign(o,{fx:0,water:.5,sd:3,tv:124});
    const b=mk(o);b.pos.z=lens?-sun.vr*11:-AU_SCENE;add(b);
    b.T=b.Ti=type==='Mars'?212:288;b.cls=cls(b);
    thVis(b,0,0);updateSeasons(b);sel=b;
    b.grp.position.copy(b.pos);b.mesh.rotation.set(0,0,0);
    PlanetAtlas.request(b);await(b.atlas.job||b.atlas.pending);
    b.atlas.switchTime=0;b.u.chartMode.value.y=1;
    // On synthetic planets, choose a dry, wooded site for the flora test.
    if(!b.fx){
      let rank=-1e9;
      const f=SurveyField.profile(b);
      for(let i=14;i<54;i+=3)for(let j=-155;j<156;j+=5){
        const d={},q=Geodesy.frame(i,j),z=SurveyField.sample(f,q.up,d);
        const score=d.zone.woods-Math.abs(z-420)/4000+.13*d.moist;
        if(z>80&&score>rank){rank=score;lat=i;lon=j}
      }
    }
    const frame=Geodesy.frame(lat,lon),up=frame.up;
    b.pgPx=700;ringDraw.focal=480;
    b.gl.visible=false;planetView(b);
    C.position.copy(b.pos).addScaledVector(up,b.vr*2);
    C.lookAt(b.pos);C.updateProjectionMatrix();C.updateMatrixWorld();
    await Promise.all([GroundMaterials.prepare(),FieldModels.prepare(SurveyField.profile(b))]);
    await new Promise(resolve=>setTimeout(resolve,510));
    SurveyFlight.quickLand(b);
    for(let i=0;i<600&&!$('landing-status').hidden;i++){
      SurveyFlight.step(b,.05);
      if(i%20===19)await new Promise(r=>setTimeout(r,1));
    }
    const m=SurveyFlight.state.map;
    if(!m?.last||!$('landing-status').hidden)throw Error('Landing failed');
    for(let i=0;i<32&&m.last.step>m.spacing;i++)m.stream(up,1.78,.18,50);
    m.last.morph=1;
    const f=m.f,detail={};
    m.project(up);m.prepare(up,f.R+m.surface(up)+1.78,1.78,.05,1);
    await new Promise(resolve=>setTimeout(resolve,10));
    const bed=SurveyField.sample(f,up,detail);
    window.picture=(view,phase,hide)=>{
      const clear=view==='clear';
      const air=clear||view==='low';
      const agl=air?12500:1.78;
      const dist=f.R+Math.max(m.surface(up),bed)+agl;
      const elevation={day:lens ? .265 : .64,terminator:.012,night:-.6}[phase];
      const light=frame.east.clone().multiplyScalar(lens?0:-.5).add(frame.north).normalize()
        .multiplyScalar(Math.cos(elevation)).addScaledVector(up,Math.sin(elevation));
      sun.pos.copy(b.pos).addScaledVector(light,lens?sun.vr*11:AU_SCENE);
      if(lens==='edge')sun.mesh.rotation.z=sun.tilt=Math.atan2(light.y,light.x)-sun.dk.rotation.z;
      sun.grp.position.copy(sun.pos);b.u.uL.value.copy(light);
      ringSurfaceAltitude=agl*.001;
      C.position.copy(b.pos).addScaledVector(up,dist*f.unit);C.up.copy(up);
      C.fov=58;C.zoom=1;C.near=.04*f.unit;
      C.lookAt(C.position.clone().add(frame.north).addScaledVector(up,lens ? .24 : air?-.45:-.134));
      C.updateProjectionMatrix();C.updateMatrixWorld();S.updateMatrixWorld(true);
      const times=[];
      for(let i=0;i<100;i++){
        if(i===1&&m.scatter&&!m.scatter.ready)throw Error('Models not ready');
        const tick=performance.now();
        m.project(up);m.prepare(up,dist,agl,.05,1);
        if(i>=70)times.push(performance.now()-tick);
        if(hide||air)break;
      }
      if(m.scatter&&hide)m.scatter.group.visible=false;
      if(!lens&&!air&&!hide){
        if(!terrainBlocksSource(up.clone().negate())||terrainBlocksSource(up))
          throw Error('Terrain source visibility');
        const backup=sun.pos.clone();
        sun.pos.copy(b.pos).addScaledVector(frame.north,AU_SCENE).addScaledVector(up,-.18*AU_SCENE);
        observerLight(.001);
        if(sun.fl.visible||sun.crn.visible)throw Error('Glare below terrain');
        sun.pos.copy(backup);
      }
      observerLight(.1);pgxDraw(0);
      skyTransmission.value=1-.999*observerAir()*sstep(-.21,.04,up.dot(light));
      const clouds=b.u.cloudK.value;
      if(clear||lens)b.u.cloudK.value=0;
      CP.passes[2].resetExposure?.();draw();
      if(lens&&phase==='day'){
        const gl=R.getContext(),rgba=new Uint8Array(4);
        const mid=sun.pos.clone().project(C);
        gl.readPixels(Math.floor((1+mid.x)*cv.width/2),Math.floor((1+mid.y)*cv.height/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
        const intensity=Math.max(...rgba.slice(0,3));
        if(b.u.lightDisc.value!==0||(lens==='edge'?intensity<100:intensity>80)||sun.fl.visible||gl.getError())
          throw Error('Surface lens centre '+rgba);
      }
      b.u.cloudK.value=clouds;
      const s=m.scatter;
      const medianPrepareMs=times.sort((a,b)=>a-b)[15];
      if(!air&&!hide&&s?.solids.length){
        const obstacle=s.solids.find(x=>x.top>2);
        if(obstacle){
          const q=obstacle.center.clone().normalize(),r=(obstacle.radius+1)/f.R;
          const from=q.clone().addScaledVector(m.east,-r).normalize(),to=q.clone().addScaledVector(m.east,r).normalize();
          if(!s.blocks(from,to,1.78)||s.blocks(from,to,70))throw Error('Obstacle sweep');
        }
      }
      const visible=[...s.cells.values()].flatMap(c=>c.candidates.filter(o=>o.valid&&o.last===s.frame&&o.fade>0));
      const biomes=[...new Set(visible.map(o=>o.biome))];
      if(!air&&!hide){
        for(const o of visible)if(!o.p.spawn.biomes.includes(o.biome))throw Error('Incorrect substrate');
        if(type==='Polar'&&(!visible.length||visible.some(o=>o.biome!=='snow'||o.p.id>0)))throw Error('Polar placement');
        if(type==='Sea'&&visible.length)throw Error('Open ocean');
      }
      return {biomes,flora:visible.filter(o=>o.p.id>0).length,data:cv.toDataURL(),medianPrepareMs,fieldAssets:s?.library.length,solids:s?.solids.length,
        cards:s?.cache.get('cards')?.count,instances:m.scatter?.pools.reduce((n,p)=>n+p.count,0),vegetation:m.scatter?.species.length,faces:m.scatter?.pools.reduce((n,p)=>n+p.count*p.geometry.index.count/3,0)};
    };
    window.glide=()=>{
      const s=m.scatter,observed=new Map();
      let transitions=0,arrivals=0,frames=0;
      const last=up.clone();
      for(let j=0;j<90;j++){
        const agl=1.78+Math.max(0,55-j)**2*.032;
        const meters=j<55?j*.37:20.35+.065*(j-55);
        const dir=last.copy(up).addScaledVector(frame.north,meters/f.R).normalize();
        const dist=f.R+m.surface(dir)+agl;
        C.position.copy(b.pos).addScaledVector(dir,dist*f.unit);
        C.lookAt(C.position.clone().add(frame.north).addScaledVector(up,-.18));
        C.updateMatrixWorld();m.project(dir);m.prepare(dir,dist,agl,1/30,1);
        for(const cell of s.sorted)for(const o of cell.candidates){
          if(o.last!==s.frame||!o.fade||o.lod==null)continue;
          const prev=observed.get(o);
          if(prev&&prev.frame===s.frame-1){
            if(o.coverage-prev.coverage>.114||Math.abs(o.lod-prev.lod)>.134||Math.abs(o.fade-prev.fade)>.114)throw Error('Abrupt transition');
            if(o.lod!==prev.lod)transitions++;
          }else if(j>0){
            if(o.coverage>.114||o.fade>.114)throw Error('Instant materialization');
            arrivals++;
          }
          observed.set(o,{frame:s.frame,coverage:o.coverage,fade:o.fade,lod:o.lod});
        }
        frames++;
      }
      if(!arrivals||!transitions)throw Error('No transitions sampled');
      const shelf=s.library.find(p=>p.spawn.biomes.includes('shelf')).spawn;
      const site={biome:'shelf',lat:0,wet:shelf.humidity,temp:287,alt:0,exposure:.1,depth:1};
      if(!s.accepts(shelf,site)||s.accepts(shelf,{...site,depth:20})||s.accepts(shelf,{...site,exposure:1}))throw Error('Shelf constraints');
      return {frames,arrivals,transitions};
    };
    return {type,lat,lon,bed,format:m.u.coatMap.value.format,mips:m.u.grainMap.value.mipmaps.length,biome:detail.zone.name,T:b.T,level:m.last.step,humidity:detail.moist,cloud:b.u.cloudK.value};
  },{type,lens:LENS,tier:TIER||'balanced',lat:place?.[0]??+(LAT||45),lon:place?.[1]??+(LON||4)});
  console.log(result);
  for(const view of (VIEWS||'ground,low').split(','))for(const phase of (LIGHTS||'day,terminator,night').split(',')){
    const {data,...stats}=await page.evaluate(args=>picture(...args),[view,phase,!!NO_SCATTER]);
    console.log(type,view,phase,stats);
    if(process.env.GLIDE&&type==='Earth')console.log('Glide',await page.evaluate(()=>glide()));
    if(CAPTURES)fs.writeFileSync(path.join(CAPTURES,[type,view,phase].join('-')+'.png'),Buffer.from(data.split(',')[1],'base64'));
  }
 }
}).catch(e=>{console.error(e);process.exitCode=1});
