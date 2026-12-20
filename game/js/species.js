// Family, mesh, mature height, moisture optimum, pigment, crown radius and branching.
const PlantKeys=(()=>{
 const families=[
  ['forest','oak',12,.56,0x53752e,.39,11],
  ['forest','birch',15,.64,0x74a347,.23,13],
  ['forest','ash',9,.73,0x486626,.31,12],
  ['boreal','fir',16,.54,0x255039,.25,17],
  ['boreal','larch',10,.43,0x477441,.28,14],
  ['forest','hazel',2.4,.62,0x57742b,.44,8],
  ['marsh','willow',8,.86,0x7d983e,.37,10],
  ['marsh','rush',.88,.84,0x839449,.38,16],
  ['carpet','fescue',.28,.48,0x6a8733,.59,19],
  ['carpet','rye',.43,.56,0x859e3b,.39,17],
  ['carpet','clover',.19,.67,0x557729,.54,12],
  ['fern','bracken',.75,.78,0x4a772d,.65,9],
  ['arid','yucca',.68,.22,0x819254,.66,16],
  ['arid','sage',1.25,.25,0x88854c,.47,8],
  ['collector','agave',.47,.16,0x638365,.81,13],
  ['heliophyte','aster',.42,.51,0x8c983e,.5,9],
  ['forest','pinna',6.5,.58,0x288e87,.44,9],
  ['forest','lantern',11,.72,0x91465b,.35,11],
  ['boreal','helix',8,.37,0x476797,.44,15],
  ['arid','vessel',1.8,.18,0xb36a44,.37,9],
  ['fern','fan',.73,.72,0x4ca691,.64,10],
  ['carpet','coil',.36,.51,0x6774ae,.39,11],
  ['carpet','flute',.29,.37,0x477152,.41,14],
  ['marsh','sail',2.1,.86,0x557c78,.32,9],
  ['forest','sapling',4.1,.58,0x659545,.33,12]
 ].map(([family,shape,height,moist,rgb,width,branches],id)=>({
    id,family,shape,height,moist,rgb,width,branches,layer:height<.8?0:height<4.5?1:2
 }));
 const stones=[-1,-2,-3,-4].map(id=>({id,family:'stone',shape:'stone'+(-id),height:.2,layer:0}));
 const catalog=families.filter(p=>p.id<16||p.shape==='sapling');
 const alien=families.filter(p=>p.id>=16&&p.shape!=='sapling');
 return {catalog,alien,stones};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PlantKeys;

// Общие операции над кривыми и поверхностями. Код также загружается как
// отдельный рабочий поток, без DOM, WebGL и состояния симуляции.
const FieldGrowth=(()=>{
 const tau=2*Math.PI,{sin,cos,sqrt,abs,min,max,pow}=Math;
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
 const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],mix=(a,b,t)=>add(a,mul(sub(b,a),t));
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=a=>mul(a,1/(sqrt(a[0]**2+a[1]**2+a[2]**2)||1));
 const step=(p,a,r,y=0)=>[p[0]+r*cos(a),p[1]+y,p[2]+r*sin(a)];
 const O=[0,0,0],Y=[0,1,0];
 function random(seed){
   return ()=>{let x=seed=seed+0x9e3779b9|0;x=Math.imul(x^x>>>16,0x7feb352d);x=Math.imul(x^x>>>15,0x846ca68b);return ((x^x>>>16)>>>0)/4294967296};
 }
 const rgb=c=>[c>>16,(c>>8)&255,c&255];
 // Одно кольцо на сечение, повтор первой вершины замыкает шов UV.
 class Skin{
   constructor(lod){
     this.lod=lod;this.p=[];this.n=[];this.c=[];this.uv=[];this.t=[];this.idx=[];
   }
   sheet(rows,cols,fn,color,tissue,loop=true,facet=false){
     const first=this.t.length,w=cols+1;
     for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
       const u=j/cols,v=i/rows,[pos,ao=1]=fn(u,v,j,i);
       this.p.push(...pos);this.uv.push(u,v);this.t.push(tissue);
       const tint=typeof color==='function'?color(u,v):color;
       for(let s=0;s<3;s++)this.c.push(min(255,max(0,tint[s]*ao)));
       this.c.push(255);
       const k=first+i*w+j;
       if(j&&i&&(!facet||j%2))this.idx.push(k-w-1,k-w,k,k-w-1,k,k-1);
     }
     const at=i=>[this.p[i*3],this.p[i*3+1],this.p[i*3+2]];
     for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
       const k=first+i*w+j;
       const a=at(j?k-1:loop?k+cols-1:k),b=at(j<cols?k+1:loop?k-cols+1:k);
       const dx=facet?sub(j%2?at(k):b,j%2?a:at(k)):sub(b,a);
       const dy=sub(at(i<rows?k+w:k),at(i?k-w:k));
       let n=unit(cross(dx,dy));
       if(!n[0]&&!n[1]&&!n[2])n=Y;
       this.n.push(...n);
     }
   }
   // Параллельный перенос поперечного сечения вдоль квадратичного сплайна.
   tube(p,q,r,s,c,bend=O,tissue=0,sides=8,flute=0){
     const d=sub(q,p),rows=this.lod===2?1:this.lod?2:5;
     const cols=max(3,Math.round(sides*[1,.63,.36][this.lod]));
     let x=abs(unit(d)[1])>.87?[1,0,0]:Y,z,mid;
     this.sheet(rows,cols,(u,v,j)=>{
       if(!j){
         const axis=unit(add(d,mul(bend,4-8*v)));
         z=unit(cross(axis,x));x=unit(cross(z,axis));
         mid=add(mix(p,q,v),mul(bend,4*v*(1-v)));
       }
       const a=tau*u,rad=(r+(s-r)*v)*(1+flute*sin(a*5+v*3));
       return [add(mid,add(mul(x,rad*cos(a)),mul(z,rad*sin(a)))),.66+.39*v+.07*cos(a*3+v)];
     },c,tissue);
   }
   loft(p,r,h,profile,c,tissue=0,lobes=5,flute=.07,flat=1,lean=O,facets=0){
     const n=facets||[max(16,lobes*3),10,5][this.lod];
     let rows=profile;
     if(this.lod===2&&profile.length>5)rows=profile.filter((a,i)=>!(i%2)||i===profile.length-1);
     this.sheet(rows.length-1,facets?2*n-1:n,(u,v,j,i)=>{
       const [y,s,shade]=rows[i],a=facets?tau*Math.floor((j+1)/2)/n:u*tau;
       const k=r*max(.0005,s)*(1+flute*cos(a*lobes+.72*y)+.037*sin(3*a+5*y));
       return [add(add(p,mul(lean,y)),[cos(a)*k,h*y,-sin(a)*k*flat]),shade*(.94+.08*cos(a*lobes+.72*y))];
     },c,tissue,!facets,!!facets);
   }
   pod(p,r,h,c,t=210,lobes=5){
     const n=[9,5,3][this.lod],profile=[];
     for(let i=0;i<=n;i++)profile.push([i/n,sqrt(max(0,1-(2*i/n-1)**2)),.58+.57*i/n]);
     this.loft(p,r,h,profile,c,t,lobes,.115);
   }
   leaf(p,a,l,h,w,c,arch=.28,twist=.26,tooth=0){
     const rows=[10,5,2][this.lod],cols=[4,2,2][this.lod];
     this.sheet(rows,cols,(u,v,j,i)=>{
       const b=a+twist*v,f=sin(Math.PI*v),side=2*u-1;
       const root=step(p,b,l*v,h*v+l*arch*f);
       const width=w*(.002+pow(max(f,0),.74))*(1+tooth*cos(i*2.7));
       const y=width*(.33*abs(side)-.15*sin(3*v)*side+.12*abs(side)*sin(13*v));
       return [step(root,b+1.57,side*width,y),(.63+.45*v+.22*(j===cols/2)+.07*sin(i*2))];
     },c,244,false);
   }
   finish(h,span=0,stone=false){
     let top=.001,wide=.001;
     for(let i=0;i<this.p.length;i+=3){
       top=max(top,this.p[i+1]);wide=max(wide,Math.hypot(this.p[i],this.p[i+2]));
     }
     const sy=h/top,sx=stone?span*.46/wide:span?min(sy*1.7,span*.475/wide):sy;
     for(let i=0;i<this.p.length;i+=3){
       this.p[i]*=sx;this.p[i+1]*=sy;this.p[i+2]*=sx;
       const n=unit([this.n[i]/sx,this.n[i+1]/sy,this.n[i+2]/sx]);
       for(let j=0;j<3;j++)this.n[i+j]=Math.round(127*n[j]);
     }
     return {position:new Float32Array(this.p),normal:new Int8Array(this.n),uv:new Float32Array(this.uv),
       tissue:new Uint8Array(this.t),pigment:new Uint8Array(this.c),index:this.t.length>65535?new Uint32Array(this.idx):new Uint16Array(this.idx)};
   }
 }
 const pigment={
   airless:[0x373745,0x665557,0x937269,0xd4b798,0x696367,0xc0b9ad],
   ammonia:[0x242d46,0x4b527a,0x73bca7,0xe9cd75,0x536478,0xbbe5b8],
   azure:[0x584139,0x257b7b,0x6cd4b2,0xf88169,0xa7885c,0xfff1bd],
   beltsea:[0x342d35,0x306147,0x7baa39,0xe7a44d,0x755749,0xe6bc98],
   brine:[0x513441,0x73304b,0xcc5e59,0xfacd8d,0xaf7c74,0xf8daba],
   copper:[0x552a27,0x126862,0x47bc9d,0xeb8551,0x88412e,0x56b6a2],
   desert:[0x58362d,0x7a854a,0xd1ba63,0xfb8942,0xa56c41,0xefc683],
   earth:[0x47301f,0x47752f,0x93bc42,0xf9c64b,0x85796a,0xd6b788],
   frozen:[0x323545,0x3d5069,0x73a7cb,0xc48792,0x6c8eae,0xc6e5fc],
   glacial:[0x394150,0x275859,0x78a89a,0xc55f41,0x8398aa,0xd9f1f3],
   hothouse:[0x533425,0x813e2d,0xb99a37,0xfacf61,0x875d43,0xe1bf89],
   indigo:[0x252438,0x35467f,0x5996c5,0xcba571,0x404c69,0x9caebe],
   ink:[0x241c29,0x482842,0x834956,0xd39277,0x393042,0x926c67],
   io:[0x493125,0x845122,0xbf8a26,0xf4c552,0x994727,0xefcb59],
   island:[0x613b26,0x11775a,0x8acc6c,0xf6875e,0x635449,0xffbf8b],
   jade:[0x353e26,0x126348,0x5bc771,0xd9d75b,0x776c4b,0xd9ce86],
   lacustrine:[0x5c402c,0x67843b,0xc2c95a,0xe4a6ce,0x917657,0xd8d1b1],
   lava:[0x412328,0x722f22,0xb05226,0xde9b4e,0x332c32,0x95523b],
   locked:[0x362038,0x4e2557,0x963a61,0xf89045,0x574551,0xb18784],
   marine:[0x493731,0x287f66,0x8abc52,0xf4b240,0x6f7372,0xddb074],
   martian:[0x413029,0x673f34,0xac7043,0xd9ba78,0x99462e,0xea9757],
   mixed:[0x21343f,0x255164,0x52af95,0xcfcd70,0x547889,0xbbe3cf],
   oceanic:[0x2f3c45,0x196d74,0x57cea6,0xffd060,0x53616c,0xcccdb6],
   olive:[0x493923,0x74761d,0xb7bf49,0xedda75,0x766641,0xc3a660],
   opal:[0x414241,0x337987,0x84c4be,0xf6d880,0xaa987c,0xfbeac9],
   purple:[0x312438,0x642c67,0xb45a98,0xee967a,0x524359,0xae839d],
   rose:[0x492538,0x9e3b61,0xe97593,0xf8ba71,0xbc7971,0xeed2ad],
   rust:[0x482731,0x813622,0xbc6938,0xe69560,0x813e32,0xd58c59],
   saffron:[0x643121,0xa45719,0xdeac2c,0xf3e06c,0x83502a,0xe8bf45],
   scarlet:[0x522743,0x9e2445,0xf46e62,0xf2ab69,0xb76862,0xfbd6a4],
   super_earth:[0x472d34,0x536b3d,0xc6cb57,0xfa9651,0x624f52,0xb69976],
   superoceanic:[0x2b2740,0x425a96,0x61c7c7,0xe77882,0x354558,0xa0d2cf],
   titan_like:[0x342625,0x63332a,0xbe7333,0xfad178,0x955a34,0xe7b972],
   venusian:[0x48302e,0x884037,0xd29839,0xe9cf80,0x7d5640,0xc8986b],
 };
 // Каждая запись в реестре задаёт собственный порядок роста. Первая
 // последовательность задаёт точки ветвления, вторая — органы на узлах.
 const systems={
   earth:'oak',airless:'antenna',ammonia:'cage',azure:'reef',beltsea:'curtain',brine:'salver',
   copper:'wires',desert:'cactus',frozen:'flake',glacial:'frost',hothouse:'hood',indigo:'whip',
   ink:'lantern',io:'sinter',island:'palm',jade:'steps',lacustrine:'reed',lava:'flue',
   locked:'sail',marine:'mangrove',martian:'lance',mixed:'goblet',oceanic:'bell',olive:'fern',
   opal:'veil',purple:'gills',rose:'bubble',rust:'staghorn',saffron:'sponge',scarlet:'aloe',
   super_earth:'shield',superoceanic:'float',titan_like:'sac',venusian:'chimney'
 };
 const shoots=[
   'rosette','mat','crown','tuft','spike','crust','fork','liana','hood','shelves',
   'antler','raft','barrel','sword','frond','fan','mace','runner','cup','needle',
   'wand','chain','plate','stilt','fir','parasol','trailing','screw','elder','colony'
 ];
 // Вегетативные и плодовые окончания задаются отдельно для каждой линии.
 const organs={
   earth:'lfpl',airless:'ndir',ammonia:'cbiv',azure:'htpb',beltsea:'vlfd',brine:'scdh',
   copper:'dibn',desert:'afnr',frozen:'inrd',glacial:'irsv',hothouse:'hsbv',indigo:'rdtv',
   ink:'dbvh',io:'tnci',island:'plfa',jade:'sclp',lacustrine:'lptr',lava:'ctnh',
   locked:'rvsl',marine:'plvd',martian:'anir',mixed:'chsi',oceanic:'vhbc',olive:'prlf',
   opal:'vhsp',purple:'shdt',rose:'bdlc',rust:'nrtp',saffron:'tcbr',scarlet:'arfs',
   super_earth:'sahn',superoceanic:'bvrd',titan_like:'bcav',venusian:'tias'
 };
 const registry={};
 for(const [world,habit] of Object.entries(systems)){
   const glyph=organs[world],line=Object.keys(registry).length;
   registry[world]=shoots.map((shoot,i)=>({
     habit,shoot,terminal:glyph[(i+line)%4],bud:glyph[(i*3+(i>>2)+1)%4],
     count:[7,9,7,13,6,9,5,6,3,7,5,5,4,11,7,9,4,6,5,14,9,5,8,7,11,9,8,12,8,5][i],
     twist:1.75+((line*13+i*19)%27)*.041,order:2+(i+line)%3
   }));
 }
 function plant(world,slot,seed,lod,p){
   const g=new Skin(lod),rand=random(seed),rule={...registry[world][slot]};
   const [wood,green,light,fruit]=pigment[world].map(rgb);
   const accent=rule.habit==='lantern'||world==='indigo'?[84,255,215]:fruit;
   const fine=lod===0,near=lod!==2,leaf=(...args)=>g.leaf(...args);
   const count=rule.count,twist=rule.twist,phase=rand()*tau,order=rule.order;
   const hue=()=>mix(green,light,.12+rand()*.78);
   const times=(n,fn)=>{for(let i=0;i<n;i++)fn(i,phase+i*tau/n,(i+.5)/n)};
   const stem=(a,b,r,s,bend=O,c=wood)=>g.tube(a,b,r,s,c,bend,0,10,.08);
   const line=(a,b,r,c,curve=O)=>g.tube(a,b,r,r*.18,c,curve,184,5);
   function cap(o,l,c,cup,veil){
     const profile=cup?[[0,.07,.45],[.26,.39,.66],[.66,.68,.85],[.94,1,1.12],[1,.93,1.25],[.92,.8,.82],[.49,.39,.31],[.42,.002,.18]]:
       [[0,.01,.46],[.07,.59,.56],[.12,.99,.96],[.19,1,1.17],[.53,.81,.94],[.93,.36,1.12],[1,.01,1.22]];
     g.loft(o,l,cup?l*1.52:l*.62,profile,c,222,7,.074,.92);
     if(near)times(fine?17:6,(i,a)=>{
       const end=step(o,a,l*.95,l*(cup?1.39:.08));
       line(o,end,l*.024,mix(c,light,.56),step(O,a+.7,l*.043,cup?0:-l*.07));
       if(veil&&i%2===0)line(end,step(end,a,l*.12,-l*(.6+.34*sin(i))),l*.014,light);
     });
   }
   function plume(o,a,l,c){
     const tip=step(o,a,l,l*.16);
     line(o,tip,l*.022,c,[0,l*.29,0]);
     times([10,6,3][lod],(i,b,t)=>{
       const root=step(o,a,l*t,l*(.16*t+1.16*t*(1-t)));
       for(const side of [-1,1])leaf(root,a+side*1.09,l*(.08+.22*sin(t*3)),l*.09,l*(near?.039:.105),mix(c,light,t*.54),.21,side*.26);
     });
   }
   function organ(kind,o,a,l,c){
     const tip=step(o,a,l*.36,l*.69);
     switch(kind){
       // Листовые розетки на концах побегов с разным наклоном пластинок.
       case 'w':{
         const n=[13,7,4][lod];
         times(n,(i,b,t)=>{
           const rot=a+i*2.39996,reach=l*(.54+.33*sin(3*t));
           const q=step(o,rot,reach*.32,l*(t-.35)*.38);
           if(fine)line(o,q,l*.023,wood);
           leaf(fine?q:o,rot,reach*(fine?.78:1),l*(t-.48)*.7,l*(near?.16:.33),
             mix(green,light,.12+.71*t),.17,.23,.09);
         });break}
       case 'l':case 'a':case 'n':case 'r':
         leaf(o,a,l*(kind==='n'?.34:.9),l*(kind==='a'?.8:kind==='n'?1:.27),l*({l:.21,a:.25,n:.043,r:.109})[kind],c,.32,kind==='r'?.81:.09,.1);
         if(fine&&kind==='a')line(o,step(o,a+.09,l*.89,l*.82),l*.016,light,[0,l*.17,0]);
         break;
       case 'f':
         times(7,(i,b)=>leaf(o,b,l*.43,l*.13,l*.13,i%2?accent:mix(accent,light,.4),.15));
         g.pod(o,l*.125,l*.24,light);break;
       case 'p':plume(o,a,l,c);break;
       case 's':case 'h':case 'c':cap(o,l*.54,c,kind==='c',kind==='h');break;
       case 'i':g.loft(o,l*.16,l,[[0,.75,.54],[.7,1,.91],[.78,.96,1.23],[1,.01,1.45]],mix(c,[186,232,255],.51),155,3,.04,.5,sub(tip,o).map((x,i)=>i===1?0:x),6);break;
       case 't':
         g.loft(o,l*.17,l,[[0,.78,.46],[.43,.68,.8],[.8,1,.94],[.98,1.36,1.24],[1,1.13,1.2],[.93,.94,.55],[.61,.39,.14]],c,190,8,.08,.88,[l*.24*cos(a),0,l*.24*sin(a)]);break;
       case 'b':g.pod(o,l*.34,l*.72,c,220,7);break;
       case 'v':
         line(o,step(o,a,l*.18,-l),.022*l,c,step(O,a+.81,.12*l));
         if(near)times(5,(i,b,t)=>leaf(step(o,a,l*.18*t,-l*t),b,l*.14,-l*.19,l*.043,c));break;
       case 'd':
         line(o,tip,l*.037,c);
         times(near?5:3,(i,b,t)=>g.pod(mix(o,tip,t),l*(.06+.04*t),l*.17,mix(c,accent,t)));break;
     }
   }
   const shoot=rule.shoot;
   if(world==='earth'){
     const tips=['lf','bb','wl','nn','nl','ll','wl','vl','hl','sl','br','lb','na','al','pl','wl','lf','ll','cl','nn','fl','dv','sl','wl','nn','wl','wv','wl','wl','wl'][slot];
     rule.terminal=tips[0];rule.bud=tips[1];
   }
   const tree=p.spawn.layer===2,creeper=['mat','crust','runner','raft'].includes(shoot);
   const slender=['tuft','needle','spike','wand','mace'].includes(shoot);
   const width=creeper?.82:slender?.23:tree?.39:.49;
   const joint=(tree?.49:slender?.68:creeper?.12:.29)*(.84+.31*rand());
   const root=step(O,phase,.029,joint),crown=step(root,phase+.84,.037,1-joint);
   const thickness=tree?.048:slender?.014:.036;
   const end=(p,a,l,k=rule.terminal)=>organ(k,p,a,l,hue());
   function fork(o,a,l,depth,fan){
     const u=step(o,a,l*.52,l*.63);
     stem(o,u,.074*l,.042*l,step(O,a+.79,l*.075));
     if(depth===0){end(u,a,l*1.67);return}
     const b=fan?phase: a+twist;
     fork(u,b,l*.72,depth-1,fan);fork(u,b+(fan?Math.PI:2.68),l*.68,depth-1,fan);
     if(fine&&depth===1)end(u,a,l*.74,rule.bud);
   }
   function props(n,r,y){
     times(n,(i,a)=>stem(step(O,a,r,-.024),y,.017,.031,step(O,a,r*.18,.069)));
   }
   function spirals(n,r,dy,l,k){
     times(n,(i,b,t)=>{
       const a=phase+i*twist,q=mix(root,crown,t),e=step(q,a,r*(1-.38*t),dy);
       stem(q,e,.015,.006,step(O,a+.81,.026,.033));
       end(e,a,l*(1-.29*t),k);
     });
   }
   function axis(r=thickness){stem(O,root,r*1.32,r);stem(root,crown,r,.008)}
   // Форма опоры, число осей, плоскость ветвления и распределение почек
   // задаются независимо для каждого мира.
   switch(rule.habit){
     case 'oak':
       if(tree||shoot==='fork'||shoot==='fan'){
         props(6,.19,root);stem(O,root,.082,.046);
         times(shoot==='colony'?5:4,(i,a)=>fork(root,a,.32,near?2:1,false));
       }else if(shoot==='hood'||shoot==='shelves'){
         axis();times(shoot==='hood'?1:4,(i,a,t)=>cap(mix(root,crown,t),width*(1-.4*t),mix(wood,fruit,.38),false,true));
       }else if(shoot==='frond')times(6,(i,a)=>plume(O,a,.67,hue()));
       else if(slender||creeper||shoot==='rosette'||shoot==='sword'){
         times(count,(i,a,t)=>leaf(step(O,a,.07),a,width*(.49+t),.28+.57*(1-t),slender?.028:.096,hue(),.32,.19,.09));
         if(['wand','spike','mace','rosette'].includes(shoot)){axis(.012);end(crown,phase,.25,'f')}
       }else{axis();spirals(6,width*.37,.09,.26,'l')}
       break;
     case 'antenna':
       times(3,(i,a)=>{const u=step(O,a,width*.53,.45+i*.21);stem(O,u,.046,.017);end(u,a,.31,'i');
         if(near)times(order,(j,b,t)=>line(mix(O,u,t),step(u,b,.19,-.1),.008,light))});break;
     case 'cage':
       times(order+3,(i,a)=>{stem(O,crown,.023,.009,step(O,a,width));end(step(mix(O,crown,.5),a,width),a,.18,'i')});
       end(crown,phase,.38,'c');break;
     case 'reef':
       times(order+1,(i,a,t)=>fork(step(O,a,.046),a,.33+.17*t,near?2:1,false));break;
     case 'curtain':
       props(4,width,root);stem(root,crown,.044,.023);
       times(7,(i,a)=>{const tip=step(crown,a,width,-.05);stem(crown,tip,.02,.007,[0,.13,0]);end(tip,a,.77,'v')});break;
     case 'salver':
       axis(.071);times(order,(i,a,t)=>cap(mix(root,crown,t),width*(.95-.52*t),hue(),true,false));break;
     case 'wires':
       times(3,(i,a)=>{let q=O;
         times(8,(j,b,t)=>{const u=step(O,a+t*8,width*.29,t);line(q,u,.023,green);q=u;if(j%2)end(u,b,.26,'d')})});break;
     case 'cactus':
       g.loft(O,.191,.91,[[0,.54,.52],[.21,.91,.72],[.72,1,.97],[.94,.76,1.12],[1,.01,1.25]],green,70,11,.16);
       times(order,(i,a,t)=>{const q=step(O,a,.32,.24+.34*t);
         g.tube(step(O,a,.13,q[1]),q,.084,.073,green,[0,-.04,0]);g.pod(q,.091,.31,green);end(step(q,a,0,.29),a,.15,'f')});
       if(fine)times(11,(i,a)=>times(7,(j,b,t)=>line(step(O,a,.168,t*.77),step(O,a,.224,t*.77+.051),.006,fruit)));
       break;
     case 'flake':
       stem(O,root,.04,.019);
       times(6,(i,a)=>{const v=step(root,a,.42,.31);line(root,v,.031,light);
         times(order,(j,b,t)=>{for(const sign of [-1,1])end(mix(root,v,t),a+sign*1.21,.22*(1-.41*t),'i')})});break;
     case 'frost':stem(O,root,.053,.031);fork(root,phase,.43,near?3:2,true);break;
     case 'hood':
       axis(.056);cap(crown,width,mix(light,fruit,.38),false,true);
       times(3,(i,a,t)=>cap(step(O,a,.14,.12*t),.24,hue(),false,false));break;
     case 'whip':
       times(5,(i,a,t)=>{const e=step(O,a,width,.56+.42*t);
         line(O,e,.026,hue(),step(O,a+1.57,.23));end(e,a,.24,'d')});break;
     case 'lantern':
       axis(.022);g.pod(root,.142,.25,light);
       times(6,(i,a,t)=>{const e=step(crown,a,.31,-t*.47);
         line(crown,e,.017,green,step(O,a,.1,.22));g.pod(e,.063,.17,accent);end(e,a,.21,'v')});break;
     case 'sinter':
       times(3,(i,a,t)=>{const u=step(O,a,.2);
         g.loft(u,.099,.6+.43*t,[[0,1.3,.54],[.28,.6,.77],[.36,1.1,1.22],[.55,.62,.62],[.87,.85,1],[1,.03,1.3]],hue(),94,5,.23,1,step(O,a,.18),7)});break;
     case 'palm':
       stem(O,crown,.075,.038,step(O,phase,.077));times(near?8:4,(i,a,t)=>plume(crown,a,width*(.82+.6*t),hue()));
       if(fine)times(14,(i,a,t)=>g.pod(mix(O,crown,t),.074-.033*t,.06,wood,0));break;
     case 'steps':
       axis();times(6,(i,a,t)=>{const q=mix(O,crown,t);cap(step(q,a,.07),width*(.86-.43*t),hue(),false,false)});break;
     case 'reed':
       times(6,(i,a,t)=>{const q=step(O,a,width*.47,.52+.48*t);line(O,q,.021,green);
         g.pod(q,.036,.21,fruit);leaf(O,a,width,.54,.04,hue(),.56)});break;
     case 'flue':
       g.loft(O,.25,.82,[[0,1,.53],[.5,.57,.67],[.76,.81,.82],[1,.68,1.31],[.96,.5,1.23],[.59,.23,.15]],wood,0,9,.17);
       times(7,(i,a)=>end(step(O,a,.165,.67),a,.39,'t'));break;
     case 'sail':
       stem(O,crown,.037,.014);
       times(order+4,(i,a,t)=>leaf(mix(O,crown,t),phase+t*.47,.58*(1-t*.54),.18,.159,hue(),.23,-.33,.16));break;
     case 'mangrove':
       if(tree){
         props(shoot==='stilt'?11:6,.41,root);
         const branches=shoot==='elder'?7:5;
         times(branches,(i,a,t)=>{
           const r=.21+.16*rand(),u=step(root,a,r,.14+.32*t);
           stem(root,u,.037,.014,step(O,a+.79,.057));
           end(u,a,.36,'w');
           for(let j=0;j<3;j++){
             const b=a+j*2.39,v=step(u,b,.087,.036+.063*rand());
             stem(u,v,.013,.004);end(v,b,.25,'w');
           }
           if(i%2===0)end(u,a,.41,'v');
         });
       }else if(creeper||shoot==='hood'||shoot==='shelves'){
         times(4,(i,a,t)=>{
           const q=step(O,a,.26*t,.07+.08*t);
           stem(O,q,.023,.011);cap(q,.19,hue(),shoot==='hood',shoot==='shelves');
         });
       }else if(shoot==='liana'||shoot==='chain'){
         let last=O;
         times(9,(i,a,t)=>{
           const q=step(O,a,.12,t*.87);
           stem(last,q,.02,.014);end(q,a,.29,i%2?'l':'v');last=q;
         });
       }else{
         times(6,(i,a,t)=>{const q=step(O,a,.19,t*.36);
           line(O,q,.022,wood);end(q,a,.37,shoot==='frond'?'p':'l')});
       }
       break;
     case 'lance':
       times(7,(i,a,t)=>{const q=step(O,a,width*t,.98-.54*t);stem(O,q,.038,.007);end(q,a,.34,'a')});break;
     case 'goblet':
       times(order+1,(i,a,t)=>{const q=step(O,a,width*t,.55-.34*t);stem(O,q,.062,.025);cap(q,.23,hue(),true,true)});break;
     case 'bell':
       cap(root,.58,light,false,true);times(9,(i,a,t)=>line(step(root,a,.44),step(root,a,.22,-.27*t),.013,green,step(O,a+.6,.11)));
       g.pod(step(root,phase,0,.24),.22,.19,fruit);break;
     case 'fern':
       axis(.031);spirals(near?8:4,.13,.06,.46,'p');break;
     case 'veil':
       stem(O,crown,.029,.052);cap(crown,width,light,false,true);
       times(6,(i,a)=>{const v=step(crown,a,width*.92);line(root,v,.012,light,step(O,a,.18,-.21))});break;
     case 'gills':
       axis(.065);times(5,(i,a,t)=>{const q=step(mix(root,crown,t),a,.093);cap(q,width*.63,hue(),false,i%2===0)});break;
     case 'bubble':
       times(5,(i,a,t)=>{const q=step(O,a,width*.67,.13+.37*t);stem(O,q,.043,.028);g.pod(q,.15,.31,hue());end(q,a,.35,'l')});break;
     case 'staghorn':
       for(const side of [-1,1]){
         const a=phase+side*1.57,q=step(O,a,width,.75);
         stem(O,q,.063,.013,step(O,a,.09));times(5,(i,b,t)=>end(add(mix(O,q,t),step(O,a,.36*t*(1-t))),a,.34*t,'n'));
       }break;
     case 'sponge':
       g.pod(O,.31,.42,green,160,9);
       times(9,(i,a,t)=>end(step(O,a,.26*t,.17),a,.47+.41*(1-t),'t'));break;
     case 'aloe':
       times(15,(i,b,t)=>leaf(O,i*twist,width*t,.91-.68*t,.08+.056*t,hue(),.59,.29,.25));
       if(near){stem(O,crown,.019,.009);end(crown,phase,.31,'f')}break;
     case 'shield':
       props(6,.49,root);cap(root,.66,green,false,false);cap(step(root,phase,.13,.21),.39,light,false,false);break;
     case 'float':
       g.pod(root,.43,.58,light,226,11);times(5,(i,a)=>{const u=step(root,a,.23,.05);end(u,a,.57,'v');end(u,a,.38,'b')});break;
     case 'sac':
       times(3,(i,a,t)=>{const q=step(O,a,.21*t,.34);line(O,q,.037,green);g.pod(q,.19,.49,hue(),211,4);end(q,a,.39,'a')});break;
     case 'chimney':
       axis(.12);spirals(order+3,.17,.13,.37,'t');end(crown,phase,.57,'t');break;
   }
   // Видовая ветвь растёт от общей корневой точки. Её узлы образуют
   // собственную последовательность спороносных и вегетативных органов.
   const basal=step(O,phase+.2,.08,.07);
   if(world==='earth'&&shoot==='tuft'){
     times([21,13,7][lod],(i,a,t)=>{
       const q=step(O,a,.18*t),l=.19+.21*rand();
       leaf(q,a,l,.71-.38*t,.017+.009*t,hue(),.17,.39);
       if(fine&&i%4===0)line(q,step(q,a,.146,.78),.008,light);
     });
     return g.finish(p.height,p.card[0]);
   }
   const length=tree?.28:slender?.14:.24;
   const node=(i,a,t,q,k=rule.bud,scale=1)=>{
     if(i%3===0&&i!==0&&rand()<.133)return;
     const l=length*scale*(.86+.25*rand());
     end(q,a,l,k);
     if(fine&&i%3===0)end(q,a+2.4,l*.46,rule.terminal);
   };
   const spike=(y,bend=0)=>{
     const tip=step(basal,phase,bend,y);
     stem(O,tip,thickness*.82,.006);return tip;
   };
   const ring=(n,r,h,y=0)=>{
     times(n,(i,a,t)=>{
       const q=step(O,a,r*(.73+.26*t),h+(i%2)*y);
       if(h||r)line(O,q,.018,green);
       node(i,a,t,q,i%2?rule.bud:rule.terminal);
     });
   };
   switch(shoot){
     case 'rosette':ring(count,.06,.02);break;
     case 'mat':times(count,(i,a,t)=>node(i,a,t,step(O,a,.53*sqrt(t)),'b',.81));break;
     case 'crown':{const q=spike(.77,.03);times(4,(i,a)=>{const u=step(q,a,.29,.12);stem(q,u,.024,.009);node(i,a,1,u,rule.bud,1.31)});break}
     case 'tuft':ring(count,.18,.27,.15);break;
     case 'spike':{const q=spike(.88,.16);times(count,(i,a,t)=>node(i,a,t,mix(O,q,.6+.4*t)));break}
     case 'crust':times(count,(i,a,t)=>node(i,a,t,step(O,i*twist,.36*sqrt(t)),rule.terminal,.55+t*.34));break;
     case 'fork':fork(O,phase,.27,near?2:1,false);break;
     case 'liana':case 'chain':{
       let prev=O;
       times(count+3,(i,a,t)=>{
         const q=step(O,a*1.12,.137,shoot==='chain'?.31*sin(t*3.14):t*.82);
         line(prev,q,.021,green);node(i,a,t,q,shoot==='chain'?'d':rule.bud,.71);prev=q;
       });break}
     case 'hood':{const q=spike(.48,.23);cap(q,.29,hue(),false,true);end(q,phase,.27);break}
     case 'shelves':case 'plate':{
       const tip=spike(shoot==='plate'?.36:.7);
       times(count,(i,a,t)=>node(i,i*twist,t,mix(O,tip,t),i%2?rule.terminal:'s',1.31-.53*t));break}
     case 'antler':for(const side of [-1,1])fork(O,phase+side*1.57,.28,near?2:1,true);break;
     case 'raft':ring(count,.38,0);times(5,(i,a)=>g.pod(step(O,a,.16),.15,.12,light));break;
     case 'barrel':g.pod(O,.23,.55,green,112,11);ring(count,.19,.24,.1);break;
     case 'sword':ring(count,.24,.16);break;
     case 'frond':times(4,(i,a)=>plume(O,a,.37,hue()));break;
     case 'fan':times(count,(i,a,t)=>{const q=step(O,phase,(t-.5)*.81,.53-.21*abs(t-.5));stem(O,q,.014,.006);node(i,a,t,q)});break;
     case 'mace':times(count,(i,a,t)=>{const q=step(O,a,.21,.56+.26*t);line(O,q,.02,green);g.pod(q,.054,.14,hue());node(i,a,t,q)});break;
     case 'runner':{let last=O;times(count,(i,a,t)=>{const q=step(O,phase+.21*sin(a),.83*t,.025);line(last,q,.023,wood);node(i,a,t,q);last=q});break}
     case 'cup':ring(count,.22,.19);cap(spike(.29),.23,accent,true,false);break;
     case 'needle':ring(count,.14,.42,.3);break;
     case 'wand':{const q=spike(.85);times(count,(i,a,t)=>node(i,a,t,mix(O,q,t),rule.terminal,.64+t*.47));break}
     case 'stilt':props(count,.35,root);end(spike(.78),phase,.35);break;
     case 'fir':case 'screw':{
       const tip=spike(.88);
       times(count,(i,a,t)=>{
         const b=i*twist,u=mix(O,tip,t),r=shoot==='fir'?.31*(1-t):.21,v=step(u,b,r,.04);
         stem(u,v,.018,.006);node(i,b,t,v,rule.terminal,shoot==='fir'?1.21-t:.73);
       });break}
     case 'parasol':{const q=spike(.67);times(count,(i,a,t)=>{const v=step(q,a,.34,.06);stem(q,v,.02,.006);node(i,a,t,v)});break}
     case 'trailing':{const q=spike(.72);times(count,(i,a,t)=>{const v=step(q,a,.34,-.09);stem(q,v,.022,.005);end(v,a,.51,'v');node(i,a,t,v)});break}
     case 'elder':props(9,.41,root);fork(spike(.39),phase,.39,near?2:1,false);break;
     case 'colony':times(count,(i,a,t)=>{const q=step(O,a,.28,.24+.34*t);stem(O,q,.024,.008);node(i,a,t,q,rule.bud,1.05+t*.3)});break;
   }
   return g.finish(p.height,p.card[0]);
 }
 // Угол напластования, гранность, протяжённость трещин, выветривание.
 const seams={
   airless:[.68,7,3,.32],ammonia:[.22,8,7,.13],azure:[.09,12,4,.27],beltsea:[.21,6,6,.18],
   brine:[.32,4,8,.06],copper:[.60,6,5,.11],desert:[.13,9,7,.31],earth:[.16,7,5,.23],
   frozen:[.61,6,4,.06],glacial:[.76,5,8,.1],hothouse:[.04,11,6,.27],indigo:[.72,6,7,.12],
   ink:[.24,5,4,.22],io:[.43,8,3,.37],island:[.35,6,8,.14],jade:[.05,9,6,.24],
   lacustrine:[.06,10,7,.23],lava:[.81,6,4,.21],locked:[.47,5,6,.17],marine:[.29,8,4,.23],
   martian:[.18,7,8,.29],mixed:[.58,4,7,.11],oceanic:[.23,12,5,.31],olive:[.14,9,4,.31],
   opal:[.10,10,8,.16],purple:[.80,5,5,.12],rose:[.34,4,5,.09],rust:[.52,7,6,.21],
   saffron:[.21,8,4,.36],scarlet:[.23,4,7,.13],super_earth:[.08,5,4,.15],
   superoceanic:[.02,6,8,.19],titan_like:[.11,9,5,.28],venusian:[.39,5,3,.24]
 };
 function stone(world,slot,seed,lod,p){
   const g=new Skin(lod),rand=random(seed),[dip,sides,faults,wear]=seams[world];
   const [,,,ore,stoneBase,light]=pigment[world].map(rgb),k=slot-30;
   const rock=mix(stoneBase,ore,.06+.19*rand());
   const ice=mix(light,[171,226,255],.76),salt=mix(light,[255,246,199],.57);
   const count=3+(k+faults)%6,phase=rand()*tau;
   const times=(n,fn)=>{for(let i=0;i<n;i++)fn(i,phase+i*2.39996,(i+.5)/n)};
   const stoneTone=t=>mix(rock,light,.12+.53*t);
   function shard(o,r,h,a,lean,c,n=sides,point=.01){
     const rows=[[0,.94,.46],[.14,1,.69],[.69,.96,.93],[.8,1,1.05],[.91,point>.1?.89:.54,1.16],[1,point,1.34]];
     g.loft(o,r,h,rows,c,0,4,.04,k===7?.31:.93,step(O,a,lean),n);
     if(!lod)for(let j=0;j<3;j++){
       const q=step(o,j*tau/3,r*.91,h*.14),top=step(q,a,lean*.57,h*.57);
       g.tube(q,top,.009*r,.023*r,light,O,0,3);
     }
   }
   function block(o,r,h,tilt,c,flat=1,crystal=false){
     const n=lod===0?23:lod===1?9:4,m=lod===0?31:lod===1?12:6;
     const a=rand()*tau,fracture=rand()*.29,rot=phase+k*.13;
     const skew=(rand()-.5)*.51,top=.44+rand()*.31;
     const edge=2.3+rand()*2.9,banded=['mars','martian','desert','rust','venusian','super_earth'].includes(world);
     const palette=mix(c,light,.32);
     g.sheet(n,m,(u,v)=>{
       const b=tau*u,y=2*v-1,theta=b+rot;
       const joints=1-.066*abs(sin(theta*sides*.5))-.035*cos(7*theta+a);
       const bedding=v+.18*dip*cos(theta)+.013*sin(theta*5);
       const strip=cos(bedding*tau*faults);
       const erosion=sin(5*theta+3*v+a)+.43*sin(theta*11-v*13)+.18*sin(theta*19+v*21);
       const form=pow(max(.00001,1-pow(abs(y),crystal?7:edge)),.29);
       const shear=1.-.22*max(0,cos(theta+a)+.43*y)+.076*sin(3*theta+3*v);
       const notch=pow(max(0,cos(2*theta+a)),17)*fracture;
       const seam=pow(max(0,cos((v+.04*cos(3*theta))*12+a)),14);
       const radius=r*form*shear*joints*(1+wear*.32*erosion+.022*strip-notch-.068*seam);
       const height=h*(v-.12+.038*form*sin(theta*3+phase)+form*tilt*cos(theta)+.019*erosion*form);
       const pt=add(o,[cos(b)*radius+v*h*(dip*.19+skew),min(height,h*top+.17*radius*sin(b)),-sin(b)*radius*flat]);
       const fractureTone=banded?.094:.037;
       return [pt,(.41+.53*v)*(.84+fractureTone*strip+.11*erosion)];
     },(u,v)=>mix(c,palette,(banded?1:.26)*pow(.5+.5*cos(tau*faults*(v+.18*dip*cos(tau*u+rot))),5)),0);
   }
   function stairs(o,r,h,layers,c){
     times(layers,(i,a,t)=>{
       const width=r*(1-.65*t)*(1+.11*cos(i*2));
       const q=step(o,phase,.16*t,h*i/layers-.045);
       g.loft(q,width,h/layers*1.14,[[0,.96,.56],[.46,1,.72],[.87,1.03,1.04],[1,.93,1.17],[1,.001,1.15]],
         mix(c,light,.33*t),0,5,.13,.73,step(O,a,.03),sides);
     });
   }
   function caldera(o,r,h,inside,c){
     g.loft(o,r,h,[[0,1,.47],[.23,.84,.68],[.54,.63,.77],[.78,.53,.96],[.97,.45,1.23],[1,.39,1.31],
       [.94,.35,.72],[.61,.29,.45],[inside,.17,.22],[inside,.01,.23]],c,0,sides,.123);
     times(faults+2,(i,a,t)=>block(step(o,a,r*.73),.15*r,.22*h*(.8+t),.09,stoneTone(t)));
   }
   function arch(n){
     times(n,(i,a,t)=>{
       const angle=t*Math.PI;
       block([.54*cos(angle),.83*sin(angle)-.17,.063*sin(t*9)],.18+.04*sin(angle),.36,.1,stoneTone(t),1.27);
     });
   }
   function crystals(o,n,r,c){
     times(n,(i,a,t)=>shard(step(o,a,r*.64*sqrt(t)),r*(.13+.14*(1-t)),r*(1.9-t)*(.66+.51*rand()),a,r*.56*t,mix(c,light,.37*t),sides));
   }
   if([2,7,13,17,18,24,28,32,39,45,54].includes(k)){
     const frost=[13,24,28].includes(k)||world==='frozen'||world==='glacial';
     crystals(O,k===24?2:count+3,.52,frost?ice:mix(ore,light,.65));
     if(k===17||k===28)crystals(O,7,.29,frost?ice:ore);
   }else if(k===6||k===36){
     // Открытая порода, полосы халцедона и обращённые к полости кристаллы.
     const rows=[17,10,6][lod];
     g.sheet(rows,rows*2,(u,v)=>{
       const b=u*tau,a=v*4.85+.049,r=.48+.048*sin(b*5)*sin(3*a);
       return [[r*sin(a)*cos(b),.52+r*sin(a)*sin(b),r*cos(a)*.71],.87+.13*cos(a*15)];
     },(u,v)=>mix(rock,salt,.4+.29*sin(v*54)),0);
     times(count+6,(i,a,t)=>{
       const q=[cos(a)*.31,.48+sin(a)*.29,.19];
       g.tube(q,[q[0]*.44,.45+sin(a)*.14,.36+t*.11],.074,.003,mix(light,ore,t),O,0,6,.03);
     });
   }else if([8,27,34,41,51].includes(k)||world==='lava'&&k%6===1){
     times(count+4,(i,a,t)=>{
       const q=step(O,a,.44*sqrt(t));
       shard(q,.143,.94-.49*t+.19*rand(),phase,dip*.13,stoneTone(t*.67),6,.81);
     });
   }else if([31,35,38,43,48,53,59].includes(k)){
     caldera(O,.65,k===31?.23:.89,.15+.17*rand(),mix(rock,ore,.1));
     if(k===43||k===59)caldera(step(O,phase,.32),.39,.51,.22,rock);
   }else if([4,11,21,23,33,40,44,47,50,55].includes(k)||world==='brine'&&k%5===1){
     stairs(O,.66,.85,3+(k+faults)%6,['brine','rose','scarlet'].includes(world)?salt:k===21?ice:rock);
   }else if(k===30||k===58)arch(k===30?13:9);
   else if([0,3,10,12,14,15,22,26,42,46,49,52,56,57].includes(k)){
     times(count+4,(i,a,t)=>{
       const r=.11+.146*(1-t);
       const o=k===49?[t-.5,0,.26*sin(6*t)]:step(O,a,.6*sqrt(t));
       block(o,r,r*(1.9-.76*t),.12,k===46?ice:stoneTone(rand()),k===15?.32:.87);
     });
   }else{
     block(O,.56,.94,.08+.14*dip,stoneTone(.18),.56+.37*rand(),k%3===0);
     times(count,(i,a,t)=>block(step(O,a,.39),.13+.12*t,.17+.25*t,.16,stoneTone(t)));
     if(k===9||k===19||k===37)crystals(step(O,phase,.21,.6),6,.24,ore);
   }
   if(lod===0)times(7+count,(i,a,t)=>{
     const q=step(O,a,.44+.1*t,-.017);
     shard(q,.022+.037*t,.065+.08*t,a,.042,mix(rock,light,t),5,.72);
   });
   return g.finish(p.height,p.card[0],true);
 }
 // Растеризатор ортографических проекций в рабочем потоке. Координаты
 // нормали в базисе карточки. Глубина измеряется в долях ширины.
 function bake(m,p,atlas){
   const {position,normal,pigment,index}=m,{size,views,width,paint,relief}=atlas;
   const xy=new Float32Array(position.length),nrm=new Float32Array(position.length);
   const zbuf=new Float32Array(size*size);
   for(let view=0;view<views;view++){
     const a=tau*view/views,s=sin(a),c=cos(a),slot=p.slot*views+view;
     const origin=(slot%32+Math.floor(slot/32)*width)*size;
     zbuf.fill(-1);
     for(let i=0;i<position.length;i+=3){
       xy[i]=size*(.5+(c*position[i]-s*position[i+2])/p.card[0])-.5;
       xy[i+1]=size*(.045+position[i+1]/p.card[1])-.5;
       xy[i+2]=.5+(s*position[i]+c*position[i+2])/p.card[0];
       nrm[i]=c*normal[i]-s*normal[i+2];nrm[i+1]=normal[i+1];nrm[i+2]=s*normal[i]+c*normal[i+2];
     }
     for(let i=0;i<index.length;i+=3){
       const A=index[i],B=index[i+1],C=index[i+2],a=3*A,b=3*B,d=3*C;
       const x0=xy[a],y0=xy[a+1],x1=xy[b],y1=xy[b+1],x2=xy[d],y2=xy[d+1];
       const l=max(1,Math.ceil(min(x0,x1,x2))),r=min(size-2,max(x0,x1,x2));
       const bot=max(1,Math.ceil(min(y0,y1,y2))),top=min(size-2,max(y0,y1,y2));
       if(l>r||bot>top)continue;
       const det=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);
       if(abs(det)<1.e-7)continue;
       for(let y=bot;y<=top;y++)for(let x=l;x<=r;x++){
         const v=((x-x0)*(y2-y0)-(y-y0)*(x2-x0))/det;
         const w=((y-y0)*(x1-x0)-(x-x0)*(y1-y0))/det,u=1-v-w;
         if(min(u,v,w)<-.000001)continue;
         const z=xy[a+2]*u+xy[b+2]*v+xy[d+2]*w,k=y*size+x;
         if(z<=zbuf[k])continue;
         zbuf[k]=z;
         const dst=4*(origin+y*width+x);
         for(let j=0;j<3;j++){
           paint[dst+j]=pigment[A*4+j]*u+pigment[B*4+j]*v+pigment[C*4+j]*w;
           relief[dst+j]=128+(det<0?-1:1)*(nrm[a+j]*u+nrm[b+j]*v+nrm[d+j]*w);
         }
         paint[dst+3]=255;relief[dst+3]=min(255,max(0,255*z));
       }
     }
   }
 }
 return {registry,plant,stone,bake};
})();
if(typeof module!=='undefined'&&module.exports)module.exports.FieldGrowth=FieldGrowth;
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data})=>{
   const {id,seed,entries,views,size}=data,transfer=[],models=[];
   const width=32*size,height=4*views*size;
   const atlas={width,height,views,size,paint:new Uint8ClampedArray(width*height*4),relief:new Uint8ClampedArray(width*height*4)};
   transfer.push(atlas.paint.buffer,atlas.relief.buffer);
   for(const p of entries){
     const make=p.category==='flora'?FieldGrowth.plant:FieldGrowth.stone;
     if(!make)continue;
     const key=seed^Math.imul(0x7f4a7c15,p.slot+1);
     const levels=[0,1,2].map(lod=>make(id,p.slot,key,lod,p));
     for(const m of levels)for(const v of Object.values(m))transfer.push(v.buffer);
     let span=0;
     for(const m of levels)for(let i=0;i<m.position.length;i+=3)
       span=Math.max(span,Math.hypot(m.position[i],m.position[i+2]));
     p.card=[span*2.15,p.height*1.094];
     FieldGrowth.bake(levels[1],p,atlas);
     models.push([p.slot,levels,p.card]);
     if(p.slot%10===9)self.postMessage({progress:p.slot+1});
   }
   self.postMessage({models,atlas},transfer);
 };
}
