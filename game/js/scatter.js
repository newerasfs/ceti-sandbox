// Heights are metres. Growth habit, water preference, pigment, crown spread,
// branch count and adult height vary independently of the placement stream.
const FieldModels=(()=>{
 const Y=V3(0,1,0);
 const {catalog,alien,stones}=PlantKeys;
 function airless(f){return f.b.kind==='airless'||f.air<=.012}
 function viable(f){
   const b=f.b,gas=b.air?.mix;
   return (!b.special||surfaceHabitat(b,f.temp,radiationHazard(b).dose))&&f.life&&!f.gas&&!f.titan&&!b.solution&&!b.hydrogen&&f.temp>262&&f.temp<338&&
     f.air>.09&&f.air<6&&b.water>.025&&f.water>.22&&f.flux>.09&&f.g<3.8&&
     (!gas||((gas.CO2||0)<.42&&(gas.NH3||0)<.001&&(gas.CH4||0)<.025));
 }
 function species(f){
   if(!viable(f))return [];
   const rand=SurveyField.random(f.seed^721);
   const list=f.b.fx?catalog:alien;
   return list.map(p=>({...p,density:(.72+.65*rand())*(p.shape==='sapling'?2.45:1),
     height:p.height*pgClamp(f.g**(-.34),.48,1.48)*(.85+.29*rand())}));
 }
 // The original packs use _FRAME. Single models expose standard glTF normals.
 const loaded=new Map(),assets=new Map();
 function decode(bytes,compact,target=assets){
   const header=new DataView(bytes),u=i=>header.getUint32(i,true);
   if(u(0)!==0x46546c67||u(4)!==2||u(8)!==bytes.byteLength||u(16)!==0x4e4f534a||
      u(24+u(12))!==0x004e4942)throw Error('Invalid model container');
   const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,u(12))));
   const start=28+u(12);
   function field(index){
     const a=doc.accessors[index],view=doc.bufferViews[a.bufferView];
     const type=({5120:Int8Array,5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
     const size=({VEC2:2,VEC3:3,VEC4:4,SCALAR:1})[a.type];
     const count=a.count*size;
     if(!type||!size||count*type.BYTES_PER_ELEMENT!==view.byteLength)throw Error('Invalid geometry stream');
     return new type(bytes,start+view.byteOffset,count);
   }
   for(const mesh of doc.meshes){
     const prim=mesh.primitives[0],a=prim.attributes;
     if(a.NORMAL!==undefined){
       const position=field(a.POSITION),normal=field(a.NORMAL),index=field(prim.indices);
       const pigment=field(a.COLOR_0),uv=field(a.TEXCOORD_0),tissue=field(a._TISSUE);
       const n=position.length/3;
       if(!n||normal.length!==n*3||pigment.length!==n*4||uv.length!==n*2||tissue.length!==n||
          !index.length||index.length%3||index.some(k=>k>=n)||!position.every(Number.isFinite)||
          !normal.every(Number.isFinite))throw Error('Invalid field mesh');
       target.set(mesh.name,{position,normal,index,pigment,uv,tissue});
       continue;
     }
     const frames=field(a._FRAME),normal=new Int8Array(frames.length/4*3),leaf=new Uint8Array(frames.length/4);
     for(let i=0;i<leaf.length;i++){
       for(let j=0;j<3;j++)normal[i*3+j]=frames[i*4+j];
       leaf[i]=Math.round(255*frames[i*4+3]/127);
     }
     assets.set(mesh.name+(compact?'-compact':''),{parent:a._PARENT!==undefined?field(a._PARENT):null,coarse:a._COARSE!==undefined?field(a._COARSE):null,position:field(a.POSITION),normal,pigment:field(a.COLOR_0),uv:field(a.TEXCOORD_0),tissue:leaf,index:field(prim.indices)});
   }
 }
 function load(name){
   if(!loaded.has(name)){
     const file='assets/models/'+name+'.glb';
     const pack=active;
     loaded.set(name,fetch(file,{signal:pack.controller.signal}).then(async response=>{
       if(!response.ok)throw Error(file+' HTTP '+response.status);
       const bytes=await response.arrayBuffer();
       if(active===pack)decode(bytes,name.endsWith('-compact'));
     }));
   }
   return loaded.get(name);
 }
 let active;
 function type(b){
   if(b.fx&&b.name==='Io')return 'io';
   if(b.fx&&b.name==='Earth'&&cls(b)==='Marine World')return 'earth';
   return b.variant||cls(b).toLowerCase().replace(/[- ]/g,'_').replace(/_world$/,'');
 }
 function release(){
   if(!active)return;
   active.controller.abort();active.worker?.terminate();
   for(const k of ['texture','depthSheet','albedo','normal','roughness'])active[k]?.dispose();
   loaded.clear();assets.clear();
   active.models.clear();
   active.entries.length=0;
   for(const k of ['texture','depthSheet','albedo','normal','roughness'])active[k]=null;
   active=null;
   $('field-status').hidden=true;
 }
 async function request(pack,path){
   const r=await fetch(path,{signal:pack.controller.signal});
   if(!r.ok)throw Error(path+' HTTP '+r.status);
   return r;
 }
 // Набор живёт до смены мира или seed. При отсутствии Worker остаются
 // оригинальные GLB и атлас, включая автономный режим со старым кэшем.
 function grow(pack,entries){
   return new Promise((resolve,reject)=>{
     const worker=pack.worker=new Worker('js/species.js');
     const stop=()=>{worker.terminate();pack.worker=null};
     pack.controller.signal.addEventListener('abort',()=>{stop();resolve(null)},{once:true});
     worker.onerror=e=>{e.preventDefault();stop();reject(Error(e.message))};
     worker.onmessage=e=>{
       if(e.data.progress){
         if(active===pack)$('field-status').textContent='Ландшафт · '+e.data.progress+' / '+entries.length;
         return;
       }
       stop();resolve(e.data);
     };
     worker.postMessage({id:pack.id,seed:pack.seed,entries,views:renderTier.level>1?8:4,size:renderTier.level&&R.capabilities.maxTextureSize>=2048?64:32});
   });
 }
 async function open(pack){
   const message=$('field-status');
   message.hidden=false;message.textContent='Загрузка ландшафта…';
   try{
     const doc=await (await request(pack,'assets/planets/'+pack.id+'/manifest.json')).json();
     if(doc.id!==pack.id||!Array.isArray(doc.assets))throw Error('Invalid manifest');
     if(!doc.rules?.cover||doc.assets.length>128)throw Error('Missing rules or oversized atlas');
     pack.rules=doc.rules;
     async function texture(path,slot){
       const blob=await (await request(pack,path)).blob();
       const url=URL.createObjectURL(blob);
       try{
         const tex=await new T.TextureLoader().loadAsync(url);
         if(slot!=='texture')tex.wrapS=tex.wrapT=T.RepeatWrapping;
         if(active===pack)pack[slot]=imageFilters.apply(tex);else tex.dispose();
       }finally{URL.revokeObjectURL(url)}
     }
     const atlas=Promise.all([['albedo',doc.albedo],['normal',doc.normal],['roughness',doc.roughness]].map(([slot,path])=>
       texture(path,slot).catch(e=>{if(active===pack)console.warn(pack.id,slot,e)})));
     let index=0,done=0;
     const entries=[];
     const register=(a,slot,models)=>{
       const flora=a.category==='flora';
       entries[slot]={...a,shape:a.id,id:(flora?1:-1)*(100+slot),slot,
         triangles:models.map(m=>m.index.length/3),
         layer:a.spawn.layer,moist:a.spawn.humidity,density:a.spawn.density,family:a.spawn.biome};
     };
     const jobs=doc.assets.map((a,slot)=>({...a,slot,shape:a.id}));
     if(Number.isFinite(pack.seed)&&typeof Worker!=='undefined'&&FieldGrowth.registry[pack.id]){
       try{
         const build=await grow(pack,jobs);
         if(active!==pack)return;
         const {width,height,views,paint,relief}=build.atlas;
         function sheet(bytes){
           const t=new T.DataTexture(new Uint8Array(bytes.buffer),width,height,T.RGBAFormat);
           imageFilters.apply(t);t.needsUpdate=true;return t;
         }
         pack.views=views;pack.texture=sheet(paint);pack.depthSheet=sheet(relief);
         for(const [slot,levels,card] of build.models){
           const a=doc.assets[slot];
           levels.forEach((g,l)=>pack.models.set(a.id+'-'+l,g));
           register(a,slot,levels);
           entries[slot].billboard=card;
         }
       }catch(e){if(active===pack)console.warn('Генерация ландшафта',e)}
     }
     async function worker(){
       while(active===pack&&index<doc.assets.length){
         const slot=index++,a=doc.assets[slot];
         if(entries[slot]){done++;continue}
         try{
           const bytes=await (await request(pack,a.model)).arrayBuffer();
           if(active!==pack)return;
           const local=new Map();
           decode(bytes,false,local);
           if(![0,1,2].every(k=>local.has(a.id+'-'+k))||!a.spawn?.biomes||!a.spawn?.bands||!a.spawn.near||!a.card||!a.scale_range||!(a.height>0))
             throw Error('Incomplete field model');
           for(const [name,data] of local)pack.models.set(name,data);
           register(a,slot,[0,1].map(l=>local.get(a.id+'-'+l)));
         }catch(e){if(active===pack)console.warn(a?.id||slot,e)}
         if(active===pack)message.textContent='Ландшафт · '+(++done)+' / '+doc.assets.length;
       }
     }
     const sheet=pack.texture?null:texture(doc.atlas,'texture').catch(e=>{if(active===pack)console.warn(pack.id,e)});
     await Promise.all([atlas,sheet,...Array.from({length:6},worker)]);
     pack.entries=entries.filter(Boolean);
   }catch(e){if(active===pack)console.warn(pack.id,e)}
   finally{if(active===pack){pack.ready=true;message.hidden=true}}
 }
 function prepare(f,full=false){
   if(f.gas||SurveyField.cloudDeck(f.b)){
     release();
     return Promise.resolve();
   }
   const id=type(f.b),quality=Math.min(2,renderTier.level);
   if(!active||active.id!==id||active.seed!==f.seed||active.quality!==quality){
     release();
     active={id,quality,seed:f.seed,controller:new AbortController(),models:new Map(),entries:[],ready:false};
     active.promise=open(active);
   }
   if(!full&&!active.legacy)return active.promise;
   active.legacy=true;
   const packs=['geology'];
   if(viable(f))packs.push(f.b.fx?'grove':'alien');
   const pack=active;
   return Promise.all([active.promise,...packs.flatMap(name=>[name,name+(name==='grove'&&!full&&renderTier.level<2?'-compact':'-near')])
     .map(name=>load(name).catch(e=>{if(active===pack){loaded.delete(name);console.warn(name,e)}}))]);
 }
 function make(f,p,lod){
   const key=p.shape+'-'+lod;
   const data=p.spawn?active?.models.get(key):renderTier.level<2&&lod===0?assets.get(key+'-compact')||assets.get(key):assets.get(key);
   if(!data)return null;
   const geo=new T.BufferGeometry();
   for(const [key,n] of [['position',3],['pigment',4],['normal',3],['tissue',1],['uv',2]])
     geo.setAttribute(key,new T.BufferAttribute(data[key],n,!(data[key] instanceof Float32Array)));
   geo.setAttribute('parentPosition',data.parent?new T.BufferAttribute(data.parent,3):geo.attributes.position);
   geo.setAttribute('parentNormal',data.coarse?new T.BufferAttribute(data.coarse,3):geo.attributes.normal);
   geo.setIndex(new T.BufferAttribute(data.index,1));
   return geo;
 }
 function resident(f){
   const key=f.b.fx?'oak':'pinna';
   return assets.has('stone1-0')&&(!viable(f)||assets.has(key+'-0'+(f.b.fx&&renderTier.level<2?'-compact':'')));
 }
 return {type,release,get current(){return active},catalog,alien,species,make,resident,Y,rock:stones[0],stones,airless,viable,prepare};
})();
// Both passes use eye-relative metres. The gust phase is body fixed, and
// the exact same deformation is used for the sun and the observer.
const fadeGL=`
 varying vec3 vInterval;
 void fadeMask(){
   float d=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
   if(d<vInterval.x||d>=vInterval.y)discard;
 }
`;
const transitionGL=`
 attribute vec3 transition;
 varying vec3 vInterval;
`;
const swayGL=transitionGL+`
 attribute vec3 tissue,parentPosition,parentNormal;
 attribute vec4 growth;
 uniform float clockTime,windForce;
 vec3 foliage(vec3 p){
   p=mix(p,parentPosition,growth.y<0.?growth.z:1.-sqrt(growth.w));
   float h=max(0.,p.y),t=clockTime*1.62+growth.x;
   float k=windForce*max(0.,growth.y);
   float gust=.079*sin(t)+.031*sin(2.17*t);
   // Семя экземпляра определяет наклон, торсию и асимметрию побегов.
   float age=fract(growth.x*17.27),stress=fract(growth.x*51.19);
   float twist=.16*sin(growth.x+h*.84)*min(1.,h)*step(0.,growth.y);
   p.xz=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*p.xz;
   p.xz+=h*vec2(sin(growth.x*3.),cos(growth.x*5.))*(.023+.063*age);
   p.y*=1.-.085*stress*max(0.,sin(p.x*3.1+growth.x));
   p.xz+=h*h*k*vec2(gust,.53*gust+.027*cos(t));
   p.y+=tissue.x*k*.018*sin(t*3.1+dot(p,vec3(19.,5.,8.)));
   return p;
 }
`;
// Directional orthographic shadow map confined to the walking volume.
// Proxy draws share the live instance and vertex buffers.
class CanopyShadow{
 constructor(map,uniforms){
   const size=[256,384,640,1024][renderTier.level];
   this.target=new T.WebGLRenderTarget(size,size,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
   this.scene=new T.Scene();this.scene.background=new T.Color(0xffffff);
   this.camera=new T.Camera();this.map=map;
   this.material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,
     vertexShader:swayGL+`
       uniform mat3 sunAxes;
       uniform vec3 texelShift;

       void main(){
         vInterval=transition;
         vec3 pos=(instanceMatrix*vec4(foliage(position),1.)).xyz;
         gl_Position=vec4((sunAxes*pos+texelShift)/vec3(31.,31.,-72.),1.);

       }`,
     fragmentShader:fadeGL+`
       void main(){
         fadeMask();

         gl_FragColor=vec4(floor(gl_FragCoord.z*255.)/255.,fract(gl_FragCoord.z*255.),0.,1.);
       }`});
   this.right=V3();this.up=V3();
 }
 attach(mesh){
   const proxy=new T.InstancedMesh(mesh.geometry,this.material,1);
   proxy.instanceMatrix=mesh.instanceMatrix;proxy.frustumCulled=false;
   proxy.userData.master=mesh;this.scene.add(proxy);
 }
 draw(origin){
   const u=this.map.u,L=u.sunDir.value,size=this.target.width;
   const elevation=L.dot(u.upDir.value);
   u.shadeSize.value=0;
   if(elevation<=.015||!this.map.scatter.group.visible)return;
   const right=this.right.crossVectors(this.map.north,L);
   if(right.lengthSq()<.001)right.crossVectors(this.map.east,L);
   right.normalize();const up=this.up.crossVectors(L,right).normalize();
   u.sunAxes.value.set(right.x,right.y,right.z,up.x,up.y,up.z,L.x,L.y,L.z);
   const texel=62/size,snap=x=>x-texel*Math.round(x/texel);
   u.texelShift.value.set(snap(origin.dot(right)),snap(origin.dot(up)),0);
   for(const proxy of this.scene.children){
     const m=proxy.userData.master;
     proxy.count=m.count;proxy.visible=m.visible&&m.count>0;
   }
   const prev=R.getRenderTarget();
   R.setRenderTarget(this.target);
   try{R.render(this.scene,this.camera)}finally{R.setRenderTarget(prev)}
   u.canopy.value=this.target.texture;u.shadeSize.value=size;
 }
 dispose(){
   this.target.dispose();this.material.dispose();
   for(const p of this.scene.children)p.dispose?.();
 }
}
class SurveyScatter{
 constructor(map,habitat=map.f){
   this.map=map;this.cells=new Map();this.landing=null;
   this.ready=false;
   this.habitat=habitat;this.life=FieldModels.viable(habitat);
   this.density=+$('field-density').value;
   this.speculative=$('field-hypotheses').checked;
   const pending=FieldModels.prepare(habitat);
   this.pack=FieldModels.current;
   pending.then(()=>{if(!this.disposed)this.bind()});
   this.grids=[16,80,336].map((width,index)=>{
     const bands=Math.max(2,Math.ceil(Math.PI*map.f.R/width));
     return {width,index,bands,pitch:Math.PI/bands};
   });
   this.group=new T.Group();map.root.add(this.group);this.species=[];this.frame=0;
   this.group.scale.setScalar(1/map.f.R);
   this.origin=V3();this.point=V3();this.norm=V3();this.vec=V3();this.up=V3();
   this.q=new T.Quaternion();this.spin=new T.Quaternion();
   this.matrix=new T.Matrix4();this.color=new T.Color();
   this.sphere=new T.Sphere(V3(),24);this.sorted=[];
   this.pools=[];this.cache=new Map();
   const f=map.f;
   this.mat=spaceMaterial({extensions:{derivatives:true},uniforms:{...map.u,fieldAlbedo:{value:null},fieldNormal:{value:null},fieldRough:{value:null},skinParams:{value:V3(0,0,0)},windForce:{value:f.wind*(1-Math.exp(-f.air))}},
     side:T.DoubleSide,
     vertexShader:swayGL+`
       attribute vec3 pigment;
       varying vec3 vEye,vN,vTint,vLocal,vSkin;
       varying vec2 vUV;

       uniform mat3 worldToBody;
       uniform float metres;
       void main(){
         vInterval=transition;
         mat3 m=mat3(instanceMatrix);
         vec3 pos=foliage(position);
         float twist=.16*sin(growth.x+position.y*.84)*clamp(position.y,0.,1.)*step(0.,growth.y);
         vec2 nr=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*normal.xz;
         vec3 scale2=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
         vN=normalize(m*(vec3(nr.x,normal.y,nr.y)/max(vec3(.000001),scale2)));
         vTint=pigment*instanceColor;vLocal=position;vUV=uv;
         vSkin=vec3(tissue.x,growth.x,growth.y);
         vec4 w=modelMatrix*instanceMatrix*vec4(pos,1.);
         vEye=worldToBody*(-w.xyz*metres);
         gl_Position=projectionMatrix*viewMatrix*w;
       }`,fragmentShader:GroundMaterials.lighting+fadeGL+`
       varying vec3 vN,vTint,vLocal,vSkin;
       varying vec2 vUV;

       uniform sampler2D fieldAlbedo,fieldNormal,fieldRough;
       uniform vec3 skinParams,bedrock,seamTint;uniform vec4 geotype;uniform float clockTime;
       void main(){
         vec3 N=normalize(gl_FrontFacing?vN:-vN);
         vec2 st=vUV+vLocal.xy*.028;
         vec3 dx=dFdx(-vEye),dy=dFdy(-vEye);
         vec2 du=dFdx(st),dv=dFdy(st);
         vec3 U=cross(dy,N),V=cross(N,dx);
         vec3 T=U*du.x+V*dv.x,B=U*du.y+V*dv.y;
         float inv=inversesqrt(max(1.e-16,max(dot(T,T),dot(B,B))));
         vec3 relief=texture2D(fieldNormal,st).rgb*2.-1.;
         vec3 pattern=texture2D(fieldAlbedo,st).rgb;
         float rough=mix(skinParams.z,texture2D(fieldRough,st).r,skinParams.x);
         float tissueMask=vSkin.x*step(0.,vSkin.z);
         float mineral=1.-step(0.,vSkin.z);
         vec3 tint=vTint*mix(vec3(1.),pattern*1.27,skinParams.x);
         float vein=0.;
         if(mineral>.5){
           // Отдельные сколы и минеральные прослои закреплены в породе.
           vec3 w=N*N;w*=w;w/=max(.001,w.x+w.y+w.z);
           vec3 q=vLocal*(.8+.07*geotype.y)+fract(vSkin.y);
           vec3 grain=w.x*texture2D(fieldAlbedo,q.yz).rgb+w.y*texture2D(fieldAlbedo,q.zx).rgb+w.z*texture2D(fieldAlbedo,q.xy).rgb;
           float cut=dot(vLocal,vec3(3.,21.,5.))+7.*grain.g+vSkin.y;
           vein=pow(.5+.5*cos(cut),16.)*(1.-smoothstep(.42,2.4,fwidth(cut)));
           vec3 grit=texture2D(fieldAlbedo,st*4.01+fract(vSkin.y)).rgb-.5;
           tint=mix(tint,bedrock,.16)*(.44+.92*grain+.39*grit);
           tint*=mix(.48,1.,smoothstep(.0,.52,vUV.y));
           tint=mix(tint,seamTint,vein*.36);
           rough=clamp(.42*rough+.58*geotype.z-.19*vein,.17,.97);
         }else{
           float midrib=1.-smoothstep(.0,.034+fwidth(vUV.x),abs(vUV.x-.5));
           float line=36.*vUV.y+9.*abs(vUV.x-.5);
           float forks=pow(.5+.5*cos(line),9.)*(1.-smoothstep(.3,1.9,fwidth(line)));
           tint*=1.+tissueMask*(.17*midrib+.12*forks-.08);
         }
         N=normalize(N+(1.-smoothstep(6.,48.,length(vEye)))*skinParams.x*(T*relief.x+B*relief.y)*inv*(.64+.39*mineral-.31*tissueMask));
         vec3 nx=dFdx(N),ny=dFdy(N);
         rough=sqrt(min(1.,rough*rough+min(.32,.33*(dot(nx,nx)+dot(ny,ny)))));
         fadeMask();
         float injury=smoothstep(.86,.99,fract(vSkin.y*47.7));
         if(tissueMask>.6&&injury>.0&&sin(vLocal.x*43.+vLocal.y*7.+vSkin.y)*cos(vLocal.z*33.)>1.-.17*injury)discard;
         vec3 eye=normalize(vEye);
         float rim=pow(1.-clamp(dot(N,eye),0.,1.),3.);
         float trans=skinParams.y*tissueMask*(.45*rim+max(0.,dot(-N,sunDir)));
         float shine=pow(max(0.,dot(N,normalize(eye+sunDir))),mix(61.,6.,rough))*(1.-rough);
         float sh=canopyMask(-vEye);
         float day=dot(upDir,sunDir);
         vec3 light=sh*skyBeam(.0,day)*(trans*tint+shine*(.04+.16*mineral));
         float pulse=.8+.2*sin(clockTime*1.35+vSkin.y+vLocal.y*.6);
         vec3 emission=vInterval.z*tissueMask*pulse*(1.-smoothstep(-.14,.11,day))*vec3(.21,1.,.72);
         emission+=geotype.w*seamTint*vein*.21;
         vec3 col=lightFogSource(tint,N,(.82+.18*dot(N,upDir))*sh,light,emission);
         gl_FragColor=vec4(col,1.);
       }`});
   this.shadow=new CanopyShadow(map,this.mat.uniforms);
   this.solids=[];
   if(this.pack.ready)this.bind();
 }
 bind(){
   if(this.ready||this.pack!==FieldModels.current)return;
   const f=this.habitat,pack=this.pack;
   this.luminous=['ink','indigo','purple','azure','superoceanic'].includes(pack.id);
   this.rules=pack.rules||{cover:[1,1,1],stone:1,relief:1,patch:48};
   const u=this.mat.uniforms;
   u.fieldAlbedo.value=pack.albedo;u.fieldNormal.value=pack.normal;u.fieldRough.value=pack.roughness;
   u.skinParams.value.set(+(!!pack.albedo&&!!pack.normal&&!!pack.roughness),this.rules.transmission||0,this.rules.roughness||.7);
   this.library=pack.entries.filter(p=>p.category!=='flora'||this.life||
     (this.speculative&&(!f.b.fx||pack.id!=='earth')));
   this.sources=this.library;
   this.species=this.library.filter(p=>p.category==='flora');
   this.uvStress=pgClamp(f.flux*(.13+.87*f.sun)/(1+f.air)+.31*(f.b.name==='Io'));
   this.support=pgClamp((f.g/(this.rules.gravity||1))**.21,.69,1.52);
   if(pack.texture)this.cards=spaceMaterial({uniforms:{...this.mat.uniforms,sheet:{value:pack.texture},
     depthSheet:{value:pack.depthSheet||pack.texture},views:{value:pack.views||0}},
     side:T.DoubleSide,vertexShader:transitionGL+`
       attribute vec4 growth;
       varying vec3 vEye,vTone,vRight;
       varying vec4 tile;
       varying vec2 blend;
       uniform mat3 worldToBody;
       uniform vec3 upDir;
       uniform float metres,views;
       vec2 slotUV(float slot){
         return (vec2(mod(slot,32.),floor(slot/32.))+uv)/vec2(32.,views*4.);
       }
       void main(){
         vInterval=transition;
         vec4 w=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
         vec3 eye=worldToBody*(-w.xyz*metres);
         vec3 right=cross(upDir,normalize(eye));
         right=dot(right,right)<.00001?vec3(1.,0.,0.):normalize(right);
         vRight=right;
         vec3 offset=right*position.x*growth.x+upDir*(position.y-(views>.5?.045:0.))*growth.y;
         w.xyz+=offset*mat3(worldToBody)/metres;
         vEye=eye-offset;vTone=instanceColor;
         if(views>.5){
           mat3 basis=mat3(instanceMatrix);
           float theta=atan(dot(eye,normalize(basis[0])),dot(eye,normalize(basis[2])));
           float frame=fract(theta/6.2831853+1.)*views;
           float a=floor(frame);
           tile=vec4(slotUV(growth.z*views+a),slotUV(growth.z*views+mod(a+1.,views)));
           blend=vec2(fract(frame),growth.x/metres);
         }else{
           tile.xy=(vec2(mod(growth.z,16.),7.-floor(growth.z/16.))+.006+.988*uv)/vec2(16.,8.);
           tile.zw=tile.xy;blend=vec2(0.);
         }
         gl_Position=projectionMatrix*viewMatrix*w;
       }`,fragmentShader:GroundMaterials.lighting+fadeGL+(preciseDepth?spaceDepthGL:'')+`
       varying vec3 vTone,vRight;
       varying vec4 tile;
       varying vec2 blend;
       uniform sampler2D sheet,depthSheet;
       uniform float views;
       void main(){
         vec4 c=texture2D(sheet,tile.xy);
         vec3 N=normalize(upDir+.45*normalize(vEye));
         float z=0.;
         if(views>.5){
           float w=smoothstep(.15,.85,blend.x);
           c=mix(c,texture2D(sheet,tile.zw),w);
           vec4 relief=mix(texture2D(depthSheet,tile.xy),texture2D(depthSheet,tile.zw),w)/max(.001,c.a);
           c.rgb/=max(.001,c.a);
           vec3 local=relief.rgb*2.-1.;
           N=normalize(vRight*local.x+upDir*local.y+cross(vRight,upDir)*local.z+.001*upDir);
           z=(relief.a-.5)*blend.y;
         }
         fadeMask();
         if(c.a<.32)discard;
         ${preciseDepth?'gl_FragDepthEXT=spaceDepth(1./gl_FragCoord.w-z);':''}
         vec3 emission=vec3(.21,1.,.72)*vInterval.z*(1.-smoothstep(-.14,.11,dot(upDir,sunDir)));
         gl_FragColor=vec4(lightFogSource(c.rgb*vTone,N,.91,vec3(0.),emission),1.);
       }`});
   this.ready=true;
 }
 pool(p,lod){
   const card=p.spawn&&lod===3;
   const key=card?'cards':p.id*4+lod;
   if(this.cache.has(key))return this.cache.get(key);
   if(!card&&performance.now()>this.deadline)return;
   const geo=card?new T.PlaneGeometry(1,1).translate(0,.5,0):FieldModels.make(this.map.f,p,lod);
   if(!geo)return;
   const capacity=card?[1800,4400,10240,14336][renderTier.level]:lod===2?480:lod?240:96;
   geo.setAttribute('transition',new T.InstancedBufferAttribute(new Float32Array(3*capacity),3).setUsage(T.DynamicDrawUsage));
   const attr=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4);
   geo.setAttribute('growth',attr.setUsage(T.DynamicDrawUsage));
   const mesh=new T.InstancedMesh(geo,card?this.cards:this.mat,capacity);
   mesh.setColorAt(0,this.color);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.frustumCulled=false;mesh.count=0;mesh.visible=false;
   if(lod<2||lod===2&&renderTier.level>1)this.shadow.attach(mesh);
   this.group.add(mesh);this.pools.push(mesh);this.cache.set(key,mesh);return mesh;
 }
 // Body-fixed latitude bands with approximately square cells. Each band has
 // an integer circumference, so +180 and -180 share the same random field.
 band(j,grid){
   const lat=(j+.5)*grid.pitch-Math.PI/2;
   return Math.max(1,Math.round(pgTau*Math.cos(lat)/grid.pitch));
 }
 prepareCells(dir,radius){
   const lat=Math.asin(pgClamp(dir.y,-1,1)),lon=Math.atan2(-dir.z,dir.x)/pgTau;
   const signature=this.grids.map(g=>{
     const y=Math.min(g.bands-1,Math.floor((lat+Math.PI/2)/g.pitch));
     return y+','+Math.floor(lon*this.band(y,g));
   }).join('/')+'/'+radius;
   if(signature===this.signature)return;
   this.signature=signature;
   const list=[],keys=new Set();
   for(const grid of this.grids){
     const iy=Math.min(grid.bands-1,Math.floor((lat+Math.PI/2)/grid.pitch));
     for(let j=Math.max(iy-radius,0);j<=Math.min(grid.bands-1,iy+radius);j++){
       const n=this.band(j,grid),mid=Math.floor(lon*n);
       const half=Math.min(Math.floor(n/2),Math.ceil((radius+1)*Math.sqrt(n/this.band(iy,grid))));
       for(let q=-half;q<=half;q++){
         const i=(mid+q+n)%n,key=grid.index+':'+i+','+j;
         if(keys.has(key))continue;
         keys.add(key);list.push({grid,i,j,key,d:q*q+(j-iy)**2+grid.index*6});
       }
     }
   }
   for(const [k,c] of this.cells){
     if(keys.has(k))continue;
     if(c.center.distanceTo(this.vec.copy(dir).multiplyScalar(this.map.f.R))>(radius+3)*c.grid.width+Math.abs(c.center.length()-this.map.f.R))
       this.cells.delete(k);
   }
   this.cellQueue=list.sort((a,b)=>a.d-b.d);
 }
 site(dir,h,dry,edit){
   const f=this.map.f,b=f.b,g=b.pg,u=b.u;
   const data=b.atlas?.grid?PlanetAtlas.read(b,dir):SurveyField.macro(f,dir);
   const bed=data.bed+edit*f.scale,lat=Math.abs(dir.y),alt=h/f.scale;
   const region=data.habitat||SurveyField.habitat(f,dir,bed,data.climate);
   const z=SurveyField.biome(f,region,bed);
   const k=g?.ready?pgNearest(g.topo,dir):-1;
   let vent=k<0?0:pgClamp(g.mel[k]+g.glow[k]+.45*g.dmg[k]);
   if(b.plumes)for(const plume of b.plumes.children)vent=Math.max(vent,1-sstep(.001,.12,dir.distanceTo(plume.position)));
   const locked=b.tl||b.variant==='locked',sun=dir.dot(this.map.u.sunDir.value);
   const light=locked?pgClamp(.18+.82*sun):Math.sqrt(Math.max(0,1-lat*lat));
   const temp=(k<0?f.temp+f.water*(7-31*lat*lat):g.T[k])-.005*Math.max(0,h)*f.g;
   const ice=u.chartDatum.value,freeze=b.freeze||273;
   const viable=u.chartEco.value.x>.5;
   const alpine=.32+.0022*(f.temp-freeze-13)-.19*lat;
   const painted=b.atlas?.grid?.real;
   let snow=ice.z>.45||lat+Math.max(0,h,bed)*.000009>=ice.w;
   if(!painted){
     if(viable&&(Math.max(alt,bed/f.scale)>alpine-.035||region.chill+.008*(freeze+4-f.temp)>.84))snow=true;
     if(locked&&f.water>.01&&sun+.29*(data.climate-.5)+.006*(f.temp-273)<.24)snow=true;
   }else if(b.name==='Earth'){
     const grid=b.atlas.grid;
     const x=Math.floor((.5+Math.atan2(-dir.z,dir.x)/pgTau)*grid.w)%grid.w;
     const y=Math.min(grid.w/2-1,Math.floor((.5-Math.asin(dir.y)/Math.PI)*grid.w/2));
     const idx=4*(y*grid.w+x),rgb=grid.paint;
     if(Math.min(rgb[idx],rgb[idx+1],rgb[idx+2])>184)snow=true;
   }
   const noise=pgNoise(dir.x*f.R/29+f.sd,dir.y*f.R/29,dir.z*f.R/29);
   const wet=pgClamp(z.wet+.12*(noise-.5));
   const water=f.water>.001&&(dry<0||bed<0);
   const depth=-dry,exposure=pgClamp(.72*f.wind+.55*noise);
   const shore=z.shore>.36&&Math.abs(dry)<45;
   const barren=['dry','cryo','ice','volcanic','hot','vacuum','lava','thermal','salt'].includes(this.rules.mode);
   let biome;
   if(water&&ice.z<.45)biome=!snow&&this.rules.aquatic&&shore&&noise<.41&&depth>0&&depth<4?'shelf':'deep';
   else if(snow)biome='snow';
   else if(vent>.44)biome='vent';
   else if(shore)biome='shore';
   else if(z.high>.62)biome='upland';
   else if(z.cold>.76&&(!barren||lat>.73))biome='tundra';
   else if(barren)biome=alt<.008||wet>.57?'basin':'steppe';
   else if(wet<.32)biome='steppe';
   else if(wet>.78&&alt<.035)biome='fen';
   else if(wet>.595)biome='forest';
   else biome='meadow';
   return {biome,wet,lat,alt,light,temp,depth,exposure,locked,sun,vent,high:z.high};
 }
 accepts(a,s){
   return a.biomes.includes(s.biome)&&s.lat<=a.maxLatitude&&
     s.wet>=a.wet[0]&&s.wet<=a.wet[1]&&s.temp>=a.kelvin[0]&&s.temp<=a.kelvin[1]&&
     s.alt>=a.altitudeRange[0]&&s.alt<=a.altitudeRange[1]&&
     (!a.flex||!s.locked||Math.abs(s.sun-.15)<.62)&&
     (!a.near.includes('vent')||s.vent>.44)&&
     (s.biome!=='shelf'||(a.afloat&&s.depth>=a.depth[0]&&s.depth<=a.depth[1]&&s.exposure<=a.exposure));
 }
 cell(i,j,grid){
   const band=grid.index,m=this.map,f=m.f,rules=this.rules;
   const rnd=SurveyField.random(f.seed^Math.imul(i,73856093)^Math.imul(j,19349663)^band);
   const candidates=[],d={},delta=pgTau/this.band(j,grid);
   const sphere=(a,b,v)=>{
     const lat=(j+b)*grid.pitch-Math.PI/2,lon=(i+a)*delta,r=Math.cos(lat);
     return v.set(r*Math.cos(lon),Math.sin(lat),-r*Math.sin(lon));
   };
   const dir=sphere(.5,.5,V3()),siteDir=V3();
   const h=SurveyField.sample(f,dir,d);
   const center=dir.clone().multiplyScalar(f.R+h);
   const s=this.site(dir,h,d.dry,d.edit);
   const grove=pgNoise(center.x/rules.patch+f.sd,center.y/rules.patch,center.z/rules.patch);
   const patch=pgNoise(center.x/13,center.y/13+f.sd,center.z/13);
   const ecology=.12+1.12*sstep(.2,.8,.72*grove+.28*patch);
   const groups=Array.from({length:5},()=>[]),totals=[0,0,0,0,0];
   for(const p of this.sources){
     const a=p.spawn,layer=p.id>=0?p.layer:p.category==='rocks'?3:4;
     if(!a.bands.includes(band))continue;
     // Avoid clipping entire rows at biome boundaries. The exact test is in anchor().
     if(!this.accepts(a,s)&&(!band&&s.biome==='deep'||s.temp<a.kelvin[0]-15||s.temp>a.kelvin[1]+15))continue;
     let weight=p.density*Math.exp(-3*(p.moist-s.wet)**2-1.6*(s.high-a.altitude)**2);
     if(layer<3){
       weight*=Math.exp(-1.6*(s.light-a.light)**2-Math.min(5,((s.temp-a.temperature)/a.tolerance)**2));
       if(layer===2)weight*=(1-.7*this.uvStress)*(1-.33*f.wind);
       if(layer===0)weight*=1+.31*this.uvStress;
     }
     const domain=rules.patch*(layer<3?2.3:5.7);
     weight*=.19+2.55*pgNoise(center.x/domain+p.id*11,center.y/domain+f.sd,center.z/domain)**2;
     if(layer===4&&p.height>grid.width*.4)continue;
     if(weight<=0)continue;
     totals[layer]+=weight;groups[layer].push([totals[layer],p]);
   }
   const occupied=new Map(),companions=[];
   const place=(p,cx,cy,member)=>{
     const a=p.spawn,stone=p.id<0,[lo,hi]=p.scale_range;
     const age=(lo+(hi-lo)*rnd())*(stone?1:pgClamp((.84+.16*Math.sqrt(f.air+.04))/
       (this.support*(1+.19*f.wind+.27*this.uvStress)),.45,1.37));
     const size=p.height*age,range=band===2?2340:band===1?525:Math.min(144,20+size*44);
     // A cliff cannot plausibly occupy a whole near cell. Large landmarks
     // live in the coarse stream and remain resident as the camera passes.
     if(stone&&size>grid.width*.33)return;
     const angle=member*2.4+rnd()*1.08+cx*pgTau,spread=Math.sqrt(member)*a.spacing*1.41/grid.width;
     const u=cx+Math.cos(angle)*spread,v=cy+Math.sin(angle)*spread;
     // A cluster owns its satellites even when they cross a cell boundary.
     if(Math.min(u,v,1-u,1-v)<-.32)return;
     sphere(u,v,siteDir);
     const z=f.R/Math.max(.05,siteDir.dot(m.up));
     const x=z*siteDir.dot(m.east),y=z*siteDir.dot(m.north);
     const ix=Math.floor(x/a.spacing),iy=Math.floor(y/a.spacing);
     const slot=(i,j)=>p.id+':'+i+','+j;
     for(let q=ix-1;q<=ix+1;q++)for(let r=iy-1;r<=iy+1;r++){
       const prev=occupied.get(slot(q,r));
       if(prev&&(prev.x-x)**2+(prev.y-y)**2<a.spacing**2)return;
     }
     if(stone){
       const width=p.card[0]*age;
       const radius=Math.min(.36*width,.85*size);
       // Suppress intersecting bases across species and repeated silhouettes.
       for(const old of candidates){
         if(!old.radius0)continue;
         const min=radius+old.radius0+(old.p===p?.85*size:0);
         if((old.x-x)**2+(old.y-y)**2<min*min)return;
       }
     }
     const o={x,y,p,size,range,tint:(.87+rnd()*.26)*(stone?1:.86+.24*s.wet),
       hue:(rnd()-.5)*.084,angle:rnd()*pgTau,phase:rnd()*pgTau,aspect:.87+.26*rnd(),chance:rnd(),
       rise:s.biome==='shelf'?-.07*size:stone?-.06*size:-Math.min(.13,.05*size)};
     if(stone){
       o.radius0=Math.min(.36*p.card[0]*age,.85*size);
       o.aspect=.62+.65*rnd();o.stretch=.71+.58*rnd();
     }
     const safe=p.category==='formations'?Math.max(3,.72*p.card[0]*age):stone?size*1.3:.21*size;
     if(size>1&&Math.hypot(x-this.landing.x,y-this.landing.y)<safe+1.6)return;
     occupied.set(slot(ix,iy),o);candidates.push(o);
   };
   const base=[[235,13,6,23,.19],[0,9,16,8,1.3],[0,0,24,4,3]][band];
   let coverIndex=0,coverRange=0;
   for(const layer of [4,2,1,3,0]){
     if(!layer)coverIndex=candidates.length;
     const group=groups[layer],total=totals[layer];
     const multiplier=layer===4?rules.relief:layer===3?rules.stone:rules.cover[layer];
     // The cell supplies candidates only. Substrate and slope tests are
     // applied at each exact site, including the edge of a dry basin.
     const cluster=layer<3?.58+.52*ecology:1.28;
     let count=Math.floor(base[layer]*this.density*multiplier*cluster*pgClamp(total)*(s.biome==='shelf'?.052:1)+rnd());
     while(count>0){
       const target=rnd()*total;
       let idx=0;
       while(group[idx][0]<target)idx++;
       const p=group[idx][1],cx=rnd(),cy=rnd();
       const n=Math.min(count,1+Math.floor(rnd()*p.spawn.cluster));
       for(let k=0;k<n;k++)place(p,cx,cy,k);
       // Почвопокровные спутники выбираются из пригодных местных видов.
       if(layer===2&&groups[0].length&&s.wet>.41&&!band){
         const mate=groups[0][(p.slot+i+j)%groups[0].length][1];
         if(!mate.spawn.collision)companions.push([mate,cx,cy]);
       }
       count-=n;
     }
   }
   // Сохраняем исходную последовательность для столкновений на всех пресетах.
   for(const [mate,cx,cy] of companions)for(let k=1;k<=3;k++)place(mate,cx,cy,k);
   if(renderTier.cover>1&&!band&&groups[0].length){
     const n=Math.floor((candidates.length-coverIndex)*(renderTier.cover-1));
     for(let i=0;i<n;i++){
       const p=groups[0][Math.floor(rnd()*groups[0].length)][1];
       if(!p.spawn.collision)place(p,rnd(),rnd(),0);
     }
   }
   for(let k=coverIndex;k<candidates.length;k++)coverRange=Math.max(coverRange,candidates[k].range);
   const obstacles=candidates.filter(o=>o.p.spawn.collision&&(!band||o.p.id<0));
   return {center,candidates,biome:s.biome,coverIndex,coverRange,i,j,obstacles};
 }
 anchor(o){
   const {map:m,point,vec,norm,up}=this;
   let l=m.last;
   while(l.depth&&(Math.abs(o.x/l.step-l.ix-m.N/2)>m.N/2-1||
     Math.abs(o.y/l.step-l.iy-m.N/2)>m.N/2-1))l=m.levels[l.depth-1];
   if(l.morph===1&&o.anchorOrigin===l.origin){
     if(!o.valid)return false;
     point.copy(o.point);norm.copy(o.normal);up.copy(point).normalize();
     return true;
   }
   o.anchorOrigin=l.morph===1?l.origin:null;o.valid=false;
   m.read(l,o.x,o.y,point);up.copy(point).normalize();
   const x=pgClamp(o.x/l.step-l.ix,0,m.N-.00001),y=pgClamp(o.y/l.step-l.iy,0,m.N-.00001);
   const a=Math.floor(x),b=Math.floor(y),k=b*(m.N+1)+a,u=x-a,v=y-b;
   const high=u+v>1,field=t=>l.fields[4*(high?k+m.N+2:k)+t]*Math.abs(1-u-v)+
     l.fields[4*(k+1)+t]*(high?1-v:u)+l.fields[4*(k+m.N+1)+t]*(high?1-u:v);
   const s=this.site(up,point.length()-m.f.R,field(0),field(3));
   if(!this.accepts(o.p.spawn,s))return false;
   const step=Math.min(l.step*.32,.5);
   m.read(l,o.x+step,o.y,vec).sub(point);
   m.read(l,o.x,o.y+step,norm).sub(point);
   norm.crossVectors(vec,norm).normalize();
   const slope=norm.dot(up);
   if(slope<o.p.spawn.slopeCos)return false;
   if(o.p.id>=0){
     const patch=this.rules.patch,phase=m.f.sd;
     const cover=pgNoise(point.x/patch+phase,point.y/patch,point.z/patch);
     if(o.chance>sstep(.59,.93,slope)*(.085+.915*sstep(.18,.67,cover)))return false;
     norm.lerp(up,.81).normalize();
   }else{
     const f=m.f,r=this.rules,big=o.p.category==='formations';
     const span=Math.max(9,r.patch)*(big?4.7:1.5);
     const x=point.x/span,y=point.y/span,z=point.z/span;
     const weathering=pgClamp(.5*s.wet+.5*sstep(165,355,s.temp));
     const joint=pgNoise(x+f.sd,y,z);
     const patch=pgNoise(2.4*x,2.4*y+f.sd,2.4*z,2);
     const belt=1-sstep(.042,.23,Math.abs(joint-.51+.29*(patch-.5)));
     const talus=sstep(.009,.17,1-slope)*(1-s.wet*.6);
     const rock=sstep(.12,.77,patch+.14*s.high-.23*weathering);
     let abundance=big?.1+.72*belt*rock+.17*s.high:.13+.47*rock+.41*talus+.17*belt;
     if(big||o.size>1.1){
       // The same analytic landforms used by the local clipmap. Read
       // them once per anchored rock, never per pixel or per frame.
       const d=this.substrate??={};
       SurveyField.sample(f,up,d);
       const rim=f.crater*Math.abs(terrainKernel.bowl(point.x/756,point.y/756+f.sd,point.z/756));
       const arid=f.titan||r.mode==='dry'||r.mode==='salt';
       const outcrop=.31*d.ridge+.37*d.canyon+.7*rim;
       abundance+=outcrop*(big?1:.6);
       if(arid)abundance*=1-.69*d.dune*(1-d.canyon);
       if(s.biome==='shore'||s.biome==='basin')abundance*=big?.5:.84;
       if(s.biome==='vent')abundance+=.29;
     }
     if(o.chance>abundance)return false;
     // Fit the base to the actual morphed triangles. Bury the exposed
     // foot, reject unsupported ledges rather than balancing on a peak.
     const radius=o.radius0*.78;
     let gap=0,buried=0;
     for(let j=0;j<4;j++){
       const x=o.x+(j===0?radius:j===1?-radius:0);
       const y=o.y+(j===2?radius:j===3?-radius:0);
       let level=l;
       while(level.depth&&(Math.abs(x/level.step-level.ix-m.N/2)>m.N/2-1||
                           Math.abs(y/level.step-level.iy-m.N/2)>m.N/2-1))level=m.levels[level.depth-1];
       const offset=m.read(level,x,y,vec).sub(point).dot(norm);
       gap=Math.max(gap,-offset);buried=Math.max(buried,offset);
     }
     if(gap+buried>.53*o.size*o.aspect)return false;
     o.rise=-(gap+.105*o.size*o.aspect)/Math.max(.5,slope);
   }
   o.valid=true;o.biome=s.biome;
   if(l.morph===1){
     (o.point??=V3()).copy(point);(o.normal??=V3()).copy(norm);
   }
   return true;
 }
 blocks(from,to,agl){
   if(!this.group.visible||agl>65)return false;
   const {R}=this.map.f;
   this.vec.subVectors(to,from).multiplyScalar(R);
   const length=this.vec.lengthSq();
   if(length<1e-10)return false;
   for(const o of this.solids){
     if(agl>o.top)continue;
     const a=this.point.copy(from).multiplyScalar(R).sub(o.center);
     const t=pgClamp(-a.dot(this.vec)/length);
     if(t>0&&a.addScaledVector(this.vec,t).lengthSq()<o.radius**2)return true;
   }
   return false;
 }
 update(dir,dist,agl,dt){
   const m=this.map,f=m.f,scale=m.u.distScale.value;
   this.group.visible=this.ready&&this.density>0&&!SurveyField.cloudDeck(f.b);
   if(!this.group.visible)return;
   this.landing??={x:m.x,y:m.y};
   this.solids.length=0;
   this.origin.copy(dir).multiplyScalar(dist);
   this.group.position.copy(this.origin).multiplyScalar(1/f.R);
   C.updateMatrixWorld();f.b.grp.updateMatrixWorld(true);
   m.view.multiplyMatrices(C.projectionMatrix,C.matrixWorldInverse).multiply(f.b.mesh.matrixWorld);
   m.view.scale(this.vec.setScalar(1/f.R));m.frustum.setFromProjectionMatrix(m.view);
   const sorted=this.sorted;
   sorted.length=0;
   const low=visualTier()===0,high=visualTier()===2;
   const radius=[6,8,10,12][renderTier.level];
   this.prepareCells(dir,radius);
   const start=performance.now();
   for(const {i,j,key,grid} of this.cellQueue){
       let c=this.cells.get(key);
       if(!c){
         if(performance.now()-start>(low?.65:1.35))continue;
         c=this.cell(i,j,grid);c.grid=grid;this.cells.set(key,c);c.age=0;
       }
       c.age=Math.min(1,c.age+dt*3);
       if(!c.candidates.length)continue;
       c.distance=c.center.distanceTo(this.origin);
       if(c.distance<52+grid.width*1.35)for(const o of c.obstacles){
         const reach=24+o.size*o.p.spawn.collision;
         if(Math.abs(o.x-m.x)>reach||Math.abs(o.y-m.y)>reach)continue;
         if(!this.anchor(o))continue;
         o.center??=V3();
         o.center.copy(this.up).multiplyScalar(f.R);
         o.top=o.size*(o.p.id<0?o.aspect:1)+.12;o.radius=o.size*o.p.spawn.collision+.19;
         this.solids.push(o);
       }
       if(!m.frustum.intersectsSphere(this.sphere.set(c.center,grid.width*1.35+38)))continue;
       if(c.distance<grid.width*(radius+1))sorted.push(c);
   }
   sorted.sort((a,b)=>a.distance-b.distance);
   for(const p of this.pools)p.count=0;
   this.deadline=performance.now()+(low?1.1:2.5);
   let newSites=[110,180,270,420][renderTier.level];

   const triangles=[61000,156000,334000,590000][renderTier.level]*scale;
   const budget=[triangles*.44,triangles,triangles*.66];
   const allowance=low?[280,350,240]:renderTier.level===3?[2450,4250,2100]:high?[1660,3010,1550]:[660,1090,635];
   const step=pgClamp(dt,.001,.05),frame=++this.frame;
   for(const cell of sorted)for(let index=0;index<cell.candidates.length;index++){
     if(index===cell.coverIndex&&cell.distance>cell.coverRange+cell.grid.width)break;
     const o=cell.candidates[index],p=o.p,stone=p.id<0;
     const band=cell.grid.index,lane=stone?2:p.layer?1:0;
     if(!stone&&!p.spawn.collision&&o.phase>pgTau*renderTier.cover)continue;
     const range=Math.min(o.range*scale*renderTier.lod,cell.grid.width*(radius-.95));
     if(cell.distance>range+cell.grid.width*1.1)continue;
     const dx=o.x-m.x,dy=o.y-m.y,dz=agl-o.rise;
     const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
     // Keep all stone sizes approaching the observer. Fade the overlapping
     // non-colliding vegetation streams in the outer belts only.
     const startBand=stone?0:band===2?270:band===1?42:0;
     if(d>range||d<startBand*scale*.72)continue;
     const clearance=stone?1:sstep(.035,.095,d/o.size);
     const thin=stone||p.layer?1:1-sstep(.86,1.,o.chance+.70*sstep(3.,14.,d));
     const mask=thin*clearance*(1-sstep(.60,1,d/range))*sstep(0,1,cell.age)*
       (startBand?sstep(startBand*.72,startBand*1.1,d/scale):1);
     if(mask<.001)continue;
     const fresh=o.last!==frame-1;
     if(fresh){o.fade=0;o.coverage=0}
     // Spread first-time terrain queries over frames, without delaying
     // collision checks, moving terrain or objects already in view.
     if(fresh&&o.anchorOrigin===undefined&&d>24&&newSites--<=0)continue;
     if((!allowance[lane]&&!o.fade)||!this.anchor(o))continue;
     // Проверяем индивидуальные границы до списания бюджета видимости.
     if(d>Math.max(16,o.size*2)&&!m.frustum.intersectsSphere(this.sphere.set(this.point,o.size+p.card[0]*o.size/p.height+1)))continue;
     const active=allowance[lane]>0;
     if(active)allowance[lane]--;
     o.fade=pgClamp(o.fade+(active?1:-1)*step*3.4);
     const coverage=Math.min(mask*sstep(0,1,o.fade),o.coverage+step*3.4);
     if(coverage<.001){o.last=frame;o.coverage=coverage;continue}
     const root=this.point.sub(this.origin).addScaledVector(this.up,o.rise);
     this.q.setFromUnitVectors(FieldModels.Y,this.norm).multiply(this.spin.setFromAxisAngle(FieldModels.Y,o.angle));
     const unit=o.size/p.height,support=stone?1:this.support*(1-.15*this.uvStress);
     this.vec.set(unit*support,unit*(stone?o.aspect:1),unit*(stone?o.stretch:o.aspect)*support);
     this.matrix.compose(root,this.q,this.vec);
     const hue=o.hue+(stone?0:.32*(.5-f.sun));
     this.color.setRGB(o.tint*(1+hue),o.tint*(1-.3*hue),o.tint*(1-hue));
     if(!stone)this.color.multiplyScalar(1-.38*this.uvStress);
     const draw=(level,lo,hi)=>{
       if(hi-lo<.0001)return;
       if(level===2&&p.triangles.length<3)level=3;
       const mesh=this.pool(p,level);
       if(!mesh||mesh.count>=mesh.instanceMatrix.count)return;
       const k=mesh.count++,attr=mesh.geometry.attributes;
       mesh.setMatrixAt(k,this.matrix);mesh.setColorAt(k,this.color);
       const luminescent=!stone&&this.luminous;
       attr.transition.setXYZ(k,lo,hi,Math.max(p.spawn.glow,luminescent?.19:0));
       if(level===3){
         const card=p.billboard||p.card;
         attr.growth.setXYZW(k,card[0]*this.vec.x,card[1]*this.vec.y,p.slot,1);
       }
       else attr.growth.setXYZW(k,o.phase,stone?-1:p.spawn.flex,0,1);
     };
     const metric=d/(Math.max(.35,Math.sqrt(o.size),stone?.62*o.size:0)*renderTier.lod);
     const last=p.triangles.length-1,limit=this.cards?3:last;
     let goal=metric<(o.goal===0?5.8:4.7)?0:metric<(o.goal<=1?14:11)?1:metric<(o.goal===3?24:29)?2:3;
     goal=Math.min(limit,goal);
     if(goal>last)goal=limit;
     while(goal<limit&&budget[lane]<p.triangles[goal]&&(d>2.6||goal<last))goal=goal<last?goal+1:limit;
     if(goal<3&&!this.pool(p,goal)){
       if(!this.cards)continue;
       goal=3;
     }
     if(goal<3)budget[lane]-=p.triangles[goal];
     o.last=frame;o.coverage=coverage;
     if(fresh||o.lod==null)o.lod=goal;
     o.goal=goal;
     o.lod+=pgClamp(goal-o.lod,-step*4,step*4);
     const level=Math.floor(o.lod),cut=coverage*(1-sstep(0,1,o.lod-level));
     draw(level,0,cut);
     if(level<3)draw(level+1,cut,coverage);
   }
   for(const p of this.pools){
     p.visible=!!p.count;if(!p.visible)continue;
     for(const a of [p.instanceMatrix,p.instanceColor,p.geometry.attributes.growth,p.geometry.attributes.transition]){
       a.updateRange.count=a.itemSize*p.count;a.needsUpdate=true;
     }
   }
 }
 dispose(){
   for(const mesh of this.pools){
     mesh.dispose?.();mesh.geometry.dispose();
   }
   this.disposed=true;this.cards?.dispose();this.mat.dispose();this.shadow.dispose();
   this.cache.clear();this.cells.clear();this.map.root.remove(this.group);
   this.group.clear();this.shadow.scene.clear();
   this.sorted.length=this.pools.length=this.solids.length=0;
 }
}
