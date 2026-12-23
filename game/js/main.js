(()=>{
// Orthographic plates. Coordinates are normalized to the radius of the main body.
// Pure function so the same renderer works in a worker and on the main thread.
function* renderPlates({w,h,seed,type},send){
 let state=seed;
 function rand(){
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return state/4294967296;
 }
 const {abs,sqrt,pow,exp,cos,sin,min,max,PI,floor}=Math;
 const sat=x=>max(0,min(1,x)), smooth=x=>x*x*(3-2*x);
 const noise=new Float32Array(512*512);
 for(let i=0;i<noise.length;i++)noise[i]=rand()*2-1;
 function n(x,y){
  const u=floor(x),v=floor(y),a=smooth(x-u),b=smooth(y-v);
  const i=u&511,j=(u+1)&511,k=(v&511)*512,l=((v+1)&511)*512;
  return (noise[i+k]*(1-a)+noise[j+k]*a)*(1-b)+(noise[i+l]*(1-a)+noise[j+l]*a)*b;
 }
 function fb(x,y,oct=7,p=.56){
  let s=0,a=.6;
  for(let i=0;i<oct;i++){
   s+=n(x,y)*a;
   const tmp=x*1.63+y*1.25+21;
   y=y*1.63-x*1.25+37;x=tmp;a*=p;
  }
  return s;
 }
 const portrait=w<=h, unit=min(w,h), ratio=w/h;
 const rogue=type===11,stellar=type>=7&&!rogue,ring=type===0||type===2,disk=type===9;
 const r=portrait?min(.49*w,h*.295):min(w*(.31+rand()*.04),h*(.49+rand()*.075));
 const cx=w*(portrait?.72:.77+rand()*.035),cy=h*(portrait?.245:.5+rand()*.055);
 const angle=-.28-rand()*.23,cs=cos(angle),sn=sin(angle);
 const tilt=.13+rand()*.095;
 const la=(portrait?.29:.49)+rand()*.29,lx=-cos(la),ly=-sin(la),lz=rogue?-1.27:-.33-rand()*.25;
 const sunX=stellar?w*(portrait?.56:.71):cx+r*lx*1.008;
 const sunY=stellar?h*(portrait?.207:.36):cy+r*ly*1.008;
 const moonX=rand(),moonY=rand(),moonSize=rand(),satSize=rand();
 const variant=state;
 const sky=new Uint8ClampedArray(w*h*4);
 const slope=.38+rand()*.38,offset=rand()*.38+.12;
 // A warped galactic plane with cold emitting clouds, filamentary dust and unresolved stars.
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
    if(!x&&!(y%4))yield;
  const a=(x-sunX)/unit,b=(y-sunY)/unit;
  const u=a-b*slope,v=b+a*slope-offset;
  const f=fb(u*2.7,v*3.2,5);
  const d=abs(v+.25*f+.22*fb(a*1.8,b*2.2,4));
  const mask=1/(1+d*d*11);
  const g=fb(u*5+f*.9,v*9+f,8,.64);
  const dust=fb(u*8+23+g*.39,v*13+2+f*.5,7,.64);
  const clouds=max(0,(.72+g*.88+f*.5)*(1.08-dust*.5));
  const fine=rand(), speck=pow(fine,15);
  const light=mask*clouds*clouds*(.87+.34*speck);
  const gold=light*max(0,dust+.3);
  const depth=mask*(6+22*speck)+rand()*3;
  sky[k]=2+depth*.58+light*13+gold*19;
  sky[k+1]=4+depth*.79+light*22+gold*10;
  sky[k+2]=9+depth+light*34+gold*5;
  // Fine, cool dust behind the lenses. Reuse the sky noise and preserve the seed.
  const trail=portrait?y/h-.77+.19*x/w:y/h-.86+.87*x/w;
  const veil=mask*.35+1/(1+85*(trail+.14*f+.08*g)**2);
  const scatter=veil*max(0,.82+g*1.1+f*.42-dust*.73)*(.62+.48*speck);
  sky[k]+=scatter*24;sky[k+1]+=scatter*53;sky[k+2]+=scatter*86;
  sky[k+3]=255;
 }
 function star(x,y,radius,mag,red,green,blue,spike){
  const reach=radius*(spike?20:4);
  for(let j=max(0,floor(y-reach));j<min(h,y+reach);j++){
   for(let i=max(0,floor(x-reach));i<min(w,x+reach);i++){
    const dx=(i-x)/radius,dy=(j-y)/radius,d=dx*dx+dy*dy;
    const glow=mag*(exp(-d*1.5)+.19/(1+d*.7)+(spike?.13*exp(-abs(dx*dy)*2-sqrt(d)*.15):0));
    const k=(j*w+i)*4;
    sky[k]+=glow*red;sky[k+1]+=glow*green;sky[k+2]+=glow*blue;
   }
  }
 }
 for(let i=0;i<w*h/170;i++){
  const x=rand()*w,y=rand()*h;
  const s=pow(rand(),7),c=rand();
  star(x,y,(.27+.54*s)*max(1,unit/950),30+s*185,1.14-c*.45,.93,.76+c*.45,false);
 }
 for(let i=0;i<29;i++)star(rand()*w,rand()*h,(.7+rand()*.8)*max(1,unit/850),220+rand()*200,.83,.92,1.1,true);
 send('skyPlate',sky);
 state=variant;

 const body=new Uint8ClampedArray(w*h*4);
 function* flare(x,y,size,red,green,blue,power,core){
  const extent=size*1.35;
  for(let j=max(0,floor(y-extent));j<min(h,y+extent);j++){
   if(!(j%4))yield;
   for(let i=max(0,floor(x-extent));i<min(w,x+extent);i++){
    const dx=(i-x)/size,dy=(j-y)/size,d=sqrt(dx*dx+dy*dy);
    if(d>1.35)continue;
    const q=d+.0001,streak=.007/(.012+abs(dy)*42+dx*dx*6);
    const strength=power*(.011/(q+.004)+.38*exp(-q*13)+.18*exp(-q*4)+streak)*sat(1.35-d);
    let white=core?max(0,1.03-d/core)*15:0;
    if(type===8&&d<core*3.5){
     const u=dx/core,v=dy/core;
     const corona=fb(u*3,v*3,6,.64);
     const surface=d/core-.048*corona;
     white=max(0,1.1-surface)*2.1+(.31+.21*corona)*exp(-abs(1-surface)*4);
    }
    const k=(j*w+i)*4;
    // Screen a colored aureole over the already composited plate.
    const a=body[k+3]/255,b=sat((strength+white)*.84);
    if(b<.004)continue;
    const opacity=a+(1-a)*b;
    body[k]=(body[k]*a+(red*strength+white*.8)*255)/opacity;
    body[k+1]=(body[k+1]*a+(green*strength+white*.8)*255)/opacity;
    body[k+2]=(body[k+2]*a+(blue*strength+white*.8)*255)/opacity;
    body[k+3]=opacity*255;
   }
  }
 }
 const ringBands=new Float32Array(8192);
 for(let i=0;i<8192;i++){
  const a=i/3072;
  const gap=(a>1.608&&a<1.665)||(a>1.89&&a<1.907)||(a>2.005&&a<2.01);
  const value=a<1.14?0:a<1.31?.16:a<1.61?.83:a<1.93?.56:a<2.05?.36:a<2.065?.9:a>2.22&&a<2.227?.5:0;
  ringBands[i]=value*(gap?.09:1)*(.87+fb(a*36,30,7,.74)*.42+rand()*.12);
 }
 // Integrate over the pixel footprint so the Cassini-like gaps stay smooth at grazing angles.
 const cumulative=new Float32Array(8193);
 for(let i=0;i<8192;i++)cumulative[i+1]=cumulative[i]+ringBands[i];
 function bandAt(rad,footprint){
  const center=rad*3072,half=Math.max(.6,footprint*1536);
  const a=floor(center-half),b=floor(center+half);
  return (cumulative[b]-cumulative[a])/(b-a);
 }
 const gasHue=rand(),phase=rand()*150;
 // Projected sphere with surface coordinates that compress toward the limb.
 function* globe(plate,X,Y,R,kind,moon=false){
  const edge=moon?1.07:1.32;
  const bounds=!moon&&ring?2.45:edge;
  const gas=!moon&&kind<=2,ocean=!moon&&(kind===3||kind===6),lava=!moon&&kind===5;
  const hot=kind===4||lava||kind===0&&gasHue<.65;
  const red=hot?1:.32,green=hot?.61:.64,bl=hot?.33:1;
  for(let j=max(0,floor(Y-bounds*R));j<min(h,Y+bounds*R);j++){
   if(!(j%4))yield;
   for(let i=max(0,floor(X-bounds*R));i<min(w,X+bounds*R);i++){
    const x=(i-X)/R,y=(j-Y)/R,k=(j*w+i)*4;
    const d2=x*x+y*y,d=sqrt(d2),limb=1-d;
    const u=x*cs+y*sn,v=-x*sn+y*cs;
    const ndl=x*lx+y*ly;
    const glare=sat(.5+.5*ndl/max(.01,d));
    let rr=0,gg=0,bb=0,alpha=0;
    if(d<1){
     const z=sqrt(1-d2),sun=ndl+z*(moon?-.26:lz);
     const sunlit=pow(max(0,sun+.08),.67);
     let light=sunlit;
     const a=1/(z+.68),U=u*a+phase,V=v*a+phase;
     const grain=rand()-.5;
     let albedo=0,cloud=0,heat=0;
     if(gas){
      const lat=Math.asin(v*sqrt(1-tilt*tilt)-z*tilt);
      const eddy=fb(U*7,lat*19,6);
      const flow=lat+.046*eddy+.014*fb(U*28,lat*55,5,.65);
      const belt=fb(U*1.6,flow*11,5,.57);
      const filament=fb(U*6+eddy,flow*94,5,.64);
      albedo=.69+.43*belt+.18*filament+.075*eddy+.025*grain;
      cloud=sat((albedo-.52)*1.8);
      // The inclined ring plane attenuates incident starlight.
      if(ring&&v>0){
       const den=(-lx*sn+ly*cs)-lz*tilt;
       const t=(z*tilt-v)/den;
       const dist=Math.hypot(u+t*(lx*cs+ly*sn),(z+lz*t));
       if(t>0&&dist<2.23)light*=1-.64*(ringBands[floor(dist*3072)]||0);
      }
      rr=albedo*(hot?248:kind===1?98:165)+cloud*24;
      gg=albedo*(hot?169:kind===1?187:198)+cloud*40;
      bb=albedo*(hot?104:239)+cloud*(hot?90:25);
     }else{
      const scale=moon?6:8;
      const base=fb(U*scale,V*scale,8,.64);
      const detail=moon?fb(U*14+base*.45,V*14,4,.56):fb(U*42+base*.45,V*42,6,.68);
      const fine=moon?n(U*R,V*R):n(U*560,V*560);
      const relief=detail*.22+fine*.055+grain*.082;
      albedo=.58+base*.29+relief;
      if(ocean){
       const land=sat((base+detail*.24-.19)*22);
       const vapor=fb(U*10+base,V*15+base*.8,8,.68);
       cloud=sat((vapor+detail*.4-.055)*1.92);
       const spec=pow(max(0,ndl*.86+z*.51),44);
       rr=23+land*albedo*116+cloud*207+spec*104;
       gg=65+land*albedo*99+cloud*185+spec*108;
       bb=119+land*albedo*32+cloud*145+spec*120;
      }else{
       albedo*=sat(.79+(moon?2.45:1.75)*relief);
       if(!moon)albedo+=.09*fb(U*3,V*5,6);
       // Multiple sizes of impact basins, with opposing lit rims and dark inner walls.
       if(!lava){
        for(let band=moon?4:9;band<100;band*=3){
         const px=U*band,py=V*band,ix=floor(px),iy=floor(py);
         const area=n(ix,iy);
         if(area<-.32)continue;
         const dx=px-ix-.5+.18*n(ix+11,iy),dy=py-iy-.5+.18*n(ix,iy+91);
         const radius=.066+.161*abs(area);
         const dist=sqrt(dx*dx+dy*dy)/radius;
         if(dist>1.45)continue;
         const side=(dx*.56+dy*.82)/radius;
         albedo+=side*(exp(-pow((dist-.77)*6,2))*.28-exp(-pow((dist-1.09)*9,2))*.21)-.09*sat((1-dist)*4);
        }
       }
       rr=(moon?235:hot?252:168)*albedo;
       gg=(moon?222:hot?157:179)*albedo;
       bb=(moon?211:hot?99:202)*albedo;
       if(lava){
        const fault=abs(base+.12*detail+.022*fine);
        heat=(exp(-fault*42)+.17*exp(-fault*9))*sat(1.7*detail+.52);
       }
      }
     }
     const night=moon?.035:rogue?.11:.038+.042*glare;
     const air=moon?0:pow(1-z,3)*(.16+.96*glare*glare);
     const bright=moon?0:exp(-limb*110)*(.16+glare*.97);
     const fill=moon?.53:1;
     rr=rr*(light*1.22+night*.44)+fill*3+air*(red*145+52)+bright*201+heat*445;
     gg=gg*(light*1.19+night*.56)+fill*5+air*(green*154+63)+bright*208+heat*123;
     bb=bb*(light*1.17+night*.88)+fill*9+air*(bl*175+64)+bright*214+heat*28;
     const line=exp(-limb*R*.85)*glare*glare*(moon?82:169);
     rr+=line;gg+=line;bb+=line;
     alpha=moon?sat(limb*R+.5):1;
    }else if(d<edge&&!moon){
     const a=(d-1);
     alpha=sat((exp(-a*175)*.85+exp(-a*30)*.46+exp(-a*10)*.17)*(.22+glare*glare));
     const white=exp(-a*330)*145;
     rr=red*196+white;gg=green*215+white;bb=bl*241+white;
    }
    if(!moon&&ring&&(d>=1||v>0)){
     const rad=sqrt(u*u+v*v/(tilt*tilt));
     if(rad<2.235&&rad>1.13){
      const band=bandAt(rad,sqrt(u*u+v*v/tilt**4)/(rad*R));
      const along=u*(lx*cs+ly*sn)+v*lz/tilt;
      const shade=along>0?1:.14+.86*smooth(sat((rad*rad-along*along-.95)*6));
      const lit=(.32+.92*band)*shade*(.85+.22*glare);
      const a=sat(band*1.28),out=a+alpha*(1-a);
      if(out>0){
       const f=a/out;
       rr=rr*(1-f)+lit*(hot?242:207)*f;
       gg=gg*(1-f)+lit*(hot?207:220)*f;
       bb=bb*(1-f)+lit*(hot?173:233)*f;
       alpha=out;
      }
     }
    }
    if(alpha>0){
     const back=plate[k+3]/255*(1-alpha),total=alpha+back;
     plate[k]=(rr*alpha+plate[k]*back)/total;
     plate[k+1]=(gg*alpha+plate[k+1]*back)/total;
     plate[k+2]=(bb*alpha+plate[k+2]*back)/total;
     plate[k+3]=total*255;
    }
   }
  }
 }
 if(!stellar){
  yield* globe(body,cx,cy,r,type);
  if(rogue){
   // Faint polar aurora, with no central host star.
   for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
    if(!i&&!(j%4))yield;
    const x=(i-cx)/r,y=(j-cy)/r,d=x*x+y*y;
    if(d>=1)continue;
    const z=sqrt(1-d),u=x*cs+y*sn,v=-x*sn+y*cs;
    const lat=v*.94-z*.34;
    if(lat>-.47)continue;
    const lon=Math.atan2(u,z),f=fb(lon*4,2,4);
    const dist=lat+.76+.087*f;
    const energy=exp(-abs(dist)*(dist>0?135:33))*(.83+.58*fb(lon*74,lat*2,4))*sat(z*6);
    body[k]+=energy*24;body[k+1]+=energy*149;body[k+2]+=energy*123;
   }
  }else yield* flare(sunX,sunY,r*.91,1,.62,.34,.88,.014);
 }else{
  const s=min(unit*.46,w*.33),X=sunX,Y=sunY;
  if(type===7||disk){
   const ang=disk?-.29:.39,sa=sin(ang),ca=cos(ang);
   for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
    if(!x&&!(y%4))yield;
    const dx=(x-X)/s,dy=(y-Y)/s;
    const u=dx*ca+dy*sa,v=-dx*sa+dy*ca,d=sqrt(u*u+v*v);
    if(d>1.9)continue;
    const warp=disk?.23:0;
    const lens=warp*exp(-u*u*5)*(v<0?1.26:-.94);
    const z=v+lens,rad=sqrt(u*u+z*z*36);
    const gas=fb(rad*32,u*4+v,6,.69);
    const flow=(.84+.28*gas+.2*n(rad*250,u))*exp(-rad*2.15)*sat((rad-warp)*16);
    const ribbon=exp(-abs(z)*40)*exp(-abs(u)*2)*(.73+.2*gas);
    const photon=disk?exp(-abs(d-.223)*165):0;
    const jet=disk?0:exp(-abs(u)/(.004+abs(v)*.043))*exp(-abs(v)*1.52)*(1+.5*fb(u*80,v*12));
    let f=(flow*2+ribbon+photon+jet*2)*sat((1.85-d)*2);
    if(disk&&d<.218&&v<.09){body[k+3]=255;continue}
    const a=sat(f*2.4);
    if(a>0){
     body[k]=255*f*(disk?2.4:.77)/a;body[k+1]=255*f*(disk?1.22:1.6)/a;body[k+2]=255*f*(disk?.55:2.7)/a;body[k+3]=255*a;
    }
   }
   if(!disk)yield* flare(X,Y,s,.59,.86,1.4,1.45,.029);
  }else if(type===8){
   yield* flare(X-.17*s,Y+.13*s,s,1,.48,.19,2.1,.111);
   yield* flare(X+.37*s,Y-.2*s,s*.69,.45,.72,1.3,1.7,.088);
   if(rand()<.45)yield* flare(X+.04*s,Y-.39*s,s*.22,1,.76,.62,1,.07);
  }else{
   // Distant spiral viewed at an inclination.
   for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
    if(!x&&!(y%4))yield;
    const u=(x-X)/s,v=(y-Y)/s;
    const a=u*.9-v*.44,b=(u*.44+v*.9)*2.65,d=sqrt(a*a+b*b);
    if(d>1.6)continue;
    const dust=fb(a*9,b*9,8,.72);
    const arm=sin(Math.atan2(b,a)*2+11*Math.log(.25+d)+dust*1.2);
    const f=sat((1.55-d)*2)*exp(-d*2.7)*max(0,.84+.5*arm+dust*.63+rand()*.51);
    body[k]=145+110*exp(-d*4);body[k+1]=174+64*exp(-d*4);body[k+2]=245;body[k+3]=255*f;
   }
   yield* flare(X,Y,s,1,.72,.48,.96,.027);
  }
  // An orbital foreground, with the local horizon below the distant event.
  const R=portrait?w*1.62:w*1.17;
  yield* globe(body,w*1.06,h*(portrait?.49:.70)+R,R,type===9?4:3);
 }
 send('worldPlate',body);
 const near=new Uint8ClampedArray(w*h*4);
 const mx=portrait?.17*w:w*(.422+moonX*.04);
 const my=h*(portrait?.34:.59+moonY*.12);
 if(type===6)yield* globe(near,cx-r*.6,cy-r*.28,r*.155,4,true);
 else yield* globe(near,mx,my,unit*(.033+moonSize*.034),4,true);
 if(!stellar)yield* globe(near,portrait?w*.17:w*.482,portrait?h*.172:h*.17,unit*(.009+.011*satSize),4,true);
 send('nearPlate',near);
}
const el=id=>document.getElementById(id);
const menu=el('launch'),home=el('homeOrbit'),sub=el('subView'),loading=el('departure');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const seed=crypto.getRandomValues(new Uint32Array(1))[0];
const types=['Кольцевой гигант','Ледяной гигант','Экзопланета с кольцами','Мир-океан','Каменистая планета','Вулканический мир','Транзит спутника','Пульсар','Кратная система','Аккреционный диск','Спиральная галактика','Планета-странник'];
const catalog=['Эридан','Велара','Эфира','Лира','Тейя','Орион','Элион','Мира','Нереида','Альциона','Астерия','Кассия'];
const type=[0,0,1,2,2,3,11,4,5,6,7,8,9,10][seed%14];
el('objectName').textContent=catalog[(seed>>>8)%catalog.length]+' – '+(10+(seed>>>16)%90);
el('objectKind').textContent=types[type];
const source=renderPlates.toString()+`;
onmessage=({data:args})=>{
 const {w,h}=args;
 const send=(name,data)=>postMessage({name,data,width:args.w},[data.buffer]);
 const factor=Math.min(1,420/Math.max(w,h));
 if(factor<.72){
  const small={...args,w:Math.round(w*factor),h:Math.round(h*factor)};
  for(const _ of renderPlates(small,(name,data)=>postMessage({name,data,width:small.w},[data.buffer]))){}
 }
 for(const _ of renderPlates(args,send)){}
}`;
let job,timer,geometry='';
function redraw(){
 if(menu.hidden)return;
 const scale=Math.min(2,devicePixelRatio*1.04,Math.sqrt(2950000/(innerWidth*innerHeight)));
 const w=Math.max(1,Math.round(innerWidth*scale)),h=Math.max(1,Math.round(innerHeight*scale));
 if(geometry===w+'x'+h)return;
 geometry=w+'x'+h;
 job?.terminate();
 const args={w,h,seed,type};
 function paint(name,data,width=w){
  const c=el(name);
  c.width=width;c.height=data.length/(4*width);
  c.getContext('2d').putImageData(new ImageData(data,width),0,0);
  if(name==='nearPlate'&&width===w){job?.terminate();job=null}
 }
 function fallback(){
  job?.terminate();
  const task=renderPlates(args,paint);
  let id;
  job={terminate(){cancelAnimationFrame(id)}};
  function slice(){
   const end=performance.now()+5;
   do{if(task.next().done)return}while(performance.now()<end);
   id=requestAnimationFrame(slice);
  }
  id=requestAnimationFrame(slice);
 }
 try{
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{job=new Worker(url)}finally{URL.revokeObjectURL(url)}
  job.onmessage=e=>paint(e.data.name,e.data.data,e.data.width);
  job.onerror=fallback;
  job.postMessage(args);
 }catch{fallback()}
}
window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(redraw,180)});
redraw();
function drift(){el('observatory').classList.toggle('still',!el('drift').checked)}
function syncMotion(){el('drift').checked=!motion.matches;drift()}
motion.addEventListener('change',syncMotion);el('drift').onchange=drift;syncMotion();
function clock(){if(!menu.hidden)el('utc').textContent=new Date().toISOString().slice(11,19)}
clock();setInterval(clock,1000);

let selected,game,entered,phase='home';
function reveal(node,focus){
 if(!motion.matches)node.animate([{opacity:0,translate:'-7px 0'},{opacity:1,translate:'0 0'}],{duration:225,easing:'ease-out'});
 focus.focus({preventScroll:true});
}
const actions=Array.from(home.querySelectorAll('[data-panel]'));
for(const button of actions)button.onclick=()=>{
 selected=button;
 for(const other of actions)el(other.dataset.panel).hidden=button!==other;
 el('subTitle').textContent=button.textContent;
 home.hidden=true;sub.hidden=false;reveal(sub,el('subTitle'));
};
function back(){sub.hidden=true;home.hidden=false;reveal(home,selected)}
el('backHome').onclick=back;
function guard(e){
 if(phase==='game')return;
 if(e.key==='Escape'&&!sub.hidden)back();
 e.stopImmediatePropagation();
}
window.addEventListener('keydown',guard,true);
function progress(pct,label){
 el('loadStep').textContent=label;
 el('loadPct').textContent=pct+'%';
 el('loadFill').style.transform='scaleX('+pct/100+')';
}
// Let each major loading milestone paint before continuing synchronous engine work.
const paintFrame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function boot(){
 const scripts=[
  "js/icons.js",
  "lib/three.min.js",
  "lib/BasisTextureLoader.js",
  "lib/CopyShader.js",
  "lib/LuminosityHighPassShader.js",
  "lib/EffectComposer.js",
  "lib/RenderPass.js",
  "lib/ShaderPass.js",
  "lib/UnrealBloomPass.js",
  "js/config.js",
  "js/core.js",
  "js/backdrop.js",
  "js/data.js",
  "js/thermal.js",
  "js/atlas.js",
  "js/map-worker.js",
  "js/maps.js",
  "js/lighting.js",
  "js/atmosphere.js",
  "js/clouds.js",
  "js/planets.js",
  "js/star-shaders.js",
  "js/state.js",
  "js/pg-topology.js",
  "js/terrain-kernel.js",
  "js/pg-state.js",
  "js/pg-sim.js",
  "js/pg-render.js",
  "js/pg-jobs.js",
  "js/bodies.js",
  "js/debris.js",
  "js/collisions.js",
  "js/physics.js",
  "js/orientation.js",
  "js/kinetic-state.js",
  "js/particle-pool.js",
  "js/impacts.js",
  "js/tides.js",
  "js/rings.js",
  "js/particles.js",
  "js/ring-render.js",
  "js/kinetic-tools.js",
  "js/material.js",
  "js/continuum.js",
  "js/streams.js",
  "js/grains.js",
  "js/aggregates.js",
  "js/clock.js",
  "js/stars.js",
  "js/nova.js",
  "js/systems.js",
  "js/selection.js",
  "js/camera.js",
  "js/input.js",
  "js/terrain.js",
  "js/species.js",
  "js/scatter.js",
  "js/controls.js",
  "js/actions.js",
  "js/brush.js",
  "js/tools.js",
  "js/panels.js",
  "js/shortcuts.js",
  "js/photo.js",
  "js/render.js",
  "js/settings.js",
  "js/ui.js"
];
 let error;
 const capture=e=>{error=e.error||new Error(e.message)};
 window.addEventListener('error',capture);
 try{
  // Overlap local fetches only. Preserve the classic scripts' exact
  // evaluation order and stop before evaluating a failed dependency.
  const hints=[];
  for(const [i,src] of scripts.entries()){
   while(hints.length<Math.min(i+6,scripts.length)){
    const hint=document.createElement('link');
    hint.rel='preload';hint.as='script';hint.href=scripts[hints.length];
    document.head.append(hint);hints.push(hint);
   }
   if(i===2){progress(27,'Подготовка графики');await paintFrame()}
   if(i===Math.floor(scripts.length/2)){progress(51,'Подготовка физических моделей');await paintFrame()}
   if(i===scripts.length-1){progress(73,'Создание системы');await paintFrame()}
   const script=document.createElement('script');
   await new Promise((resolve,reject)=>{
    script.src=src;script.async=false;script.onload=resolve;
    script.onerror=()=>reject(new Error('Не удалось загрузить '+src));
    document.body.append(script);
   });
   script.remove();hints[i].remove();
   if(error)throw error;
  }

  if(!game)throw new Error('Не удалось запустить симуляцию');
 }finally{window.removeEventListener('error',capture)}
}
function enterGame(delay){
 el('settings').querySelector('.grp').prepend(el('mix'));
 menu.hidden=true;loading.hidden=true;
 document.body.classList.remove('opening');
 phase='game';
 game.resume(delay);screenAwake();
}
el('startOrbit').onclick=async()=>{
 if(phase!=='home')return;
 if(game){enterGame(performance.now()-entered);return}
 menu.hidden=true;
 if(job){job.terminate();job=null;geometry=''}
 phase='boot';
 loading.hidden=false;
 loading.querySelector('h2').focus();
 progress(8,'Загрузка симуляции');
 const start=performance.now();
 try{
  await paintFrame();
  await boot();
  await weatherReady;
  await window.loadObservatory(progress);
  progress(88,'Отрисовка орбиты');
  await paintFrame();
  phase='warm';
  game.warm();
  phase='boot';
  if(!motion.matches)await pause(Math.max(0,800-performance.now()+start));
  progress(100,'Система готова');
  if(!motion.matches)await pause(150);
  enterGame(0);
 }catch(error){
  console.error(error);
  phase='error';
  progress(0,/WebGL/i.test(String(error))?'Для симуляции нужен WebGL. Включите аппаратное ускорение в браузере.':'Не удалось запустить симуляцию. Перезагрузите страницу.');
  el('loadPct').hidden=true;
  el('reloadApp').hidden=false;
 }
};
el('reloadApp').onclick=()=>location.reload();
el('toHome').onclick=()=>{
 if(phase!=='game')return;
 game.pause();
 entered=performance.now();phase='home';
 document.body.classList.add('opening');
 el('soundOrbit').prepend(el('mix'));
 el('startLabel').textContent='Продолжить игру';
 menu.hidden=false;redraw();clock();reveal(home,el('startOrbit'));
};
window.cetiShell={
 connect(api){game=api},
 suspended(){return phase!=='game'&&phase!=='warm'},
 get active(){return phase!=='game'}
};

})();
/* ui-motion: fullscreen switch (hides the browser address bar) + smooth minimise of the info panel */
(()=>{
const de=document.documentElement,
req=de.requestFullscreen||de.webkitRequestFullscreen,
ex=document.exitFullscreen||document.webkitExitFullscreen,
isFs=()=>!!(document.fullscreenElement||document.webkitFullscreenElement),
sw=document.getElementById('fsw'),
toast=m=>{
 if(document.body.classList.contains('opening')){
  const note=document.getElementById('fsNote');note.textContent=m;note.hidden=false;
  clearTimeout(toast.timer);toast.timer=setTimeout(()=>note.hidden=true,6000);return;
 }
 say(m);clearTimeout(say.t);say.t=setTimeout(()=>document.getElementById('ts').hidden=true,6000)},
tip='Этот браузер не умеет скрывать адресную строку. На iPhone: «Поделиться» → «На экран “Домой”» — тогда игра откроется без неё',
full=document.getElementById('menuFull'),
sync=()=>{
 sw.checked=isFs();full.setAttribute('aria-pressed',String(sw.checked));
 full.title=sw.checked?'Выйти из полноэкранного режима':'На весь экран';
 full.setAttribute('aria-label',full.title);
 full.querySelector('path').setAttribute('d',sw.checked?'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5':'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5');
};
full.onclick=()=>{sw.checked=!isFs();sw.dispatchEvent(new Event('change'))};
sync();
sw.addEventListener('change',()=>{
if(!sw.checked){if(isFs()){try{const p=ex.call(document);p&&p.catch&&p.catch(()=>{})}catch(e){}}return}
if(!req){sw.checked=false;toast(tip);return}
try{const p=req.call(de,{navigationUI:'hide'});p&&p.catch&&p.catch(()=>{sw.checked=false;toast('Браузер не разрешил полноэкранный режим')})}catch(e){sw.checked=false;toast(tip)}
});
document.addEventListener('fullscreenchange',sync);document.addEventListener('webkitfullscreenchange',sync);

})();
// Sound is created only inside a user gesture. Independent gain buses allow silent UI or music.
(()=>{
 const $=id=>document.getElementById(id),pick=list=>list[Math.floor(Math.random()*list.length)];
 const syncRange=el=>el.style.setProperty('--progress',el.value+'%');
 const music=$('ambVol'),effects=$('uiVol'),toggle=$('themeSwitch');
 let ctx,pad,fx,previous=40;
 function volume(){
  for(const slider of [music,effects]){
   slider.previousElementSibling.value=slider.value+' %';
   syncRange(slider);
  }
  if(+music.value)previous=+music.value;
  toggle.setAttribute('aria-pressed',String(+music.value>0));
  toggle.title=+music.value?'Выключить музыку':'Включить музыку';
  if(!ctx)return;
  pad.gain.setTargetAtTime(music.value/100,ctx.currentTime,.065);
  fx.gain.setTargetAtTime(effects.value/100,ctx.currentTime,.012);
 }
 function gain(target,value){
  const node=ctx.createGain();node.gain.value=value;node.connect(target);return node;
 }
 function voice(bus,hz){
  const osc=ctx.createOscillator();osc.frequency.value=hz;osc.connect(bus);osc.start();return osc;
 }
 // Schedule overlapping phrases on the audio clock, independent of the WebGL frame rate.
 function score(){
  const delay=ctx.createDelay(2),filter=ctx.createBiquadFilter();
  delay.delayTime.value=.61;filter.frequency.value=1800;
  delay.connect(filter);filter.connect(gain(delay,.27));
  filter.connect(gain(pad,.32));
  const chords=[
   [38,45,53,60,64],[34,41,50,57,60],[41,48,55,57,64],[36,43,52,55,62],
   [31,43,50,58,65],[38,45,53,57,64],[34,41,53,60,62],[36,43,50,55,64]
  ];
  const motifs=[[2,3,4,3,1],[4,2,3,1,2],[1,3,2,4,3],[3,4,2,3,1]];
  function note(midi,at,attack,length,peak,pan,timbre='sine',cents=0){
   const osc=ctx.createOscillator(),env=ctx.createGain(),stereo=ctx.createStereoPanner();
   osc.type=timbre;osc.frequency.value=440*2**((midi-69)/12);osc.detune.value=cents;
   stereo.pan.value=pan;osc.connect(env);env.connect(stereo);stereo.connect(pad);stereo.connect(delay);
   env.gain.setValueAtTime(0,at);
   env.gain.linearRampToValueAtTime(peak,at+attack);
   env.gain.exponentialRampToValueAtTime(.00005,at+length);
   osc.start(at);osc.stop(at+length+.03);
   osc.onended=()=>{osc.disconnect();env.disconnect();stereo.disconnect()};
  }
  let bar=0,next=ctx.currentTime+.04,motif=pick(motifs);
  function schedule(){
   if(ctx.state==='closed')return;
   if(next<ctx.currentTime)next=ctx.currentTime+.04;
   while(next<ctx.currentTime+3){
    const chord=chords[bar%8],beat=.92+.05*Math.sin(bar*.46);
    if(bar%2===0)motif=pick(motifs);
    chord.forEach((key,i)=>{
     note(key,next+i*.11,1.3+i*.29,9.5,.117/(1+i*.36),Math.sin(i*4+bar)*.48);
     if(i>1)note(key,next+.2,2.1,8,.018,-.42,'triangle',4);
    });
    const steps=bar%4===3?[0,1.5]:bar%2?[.5,1.5,2,3.5]:[0,.75,1.5,2.5,3.25];
    steps.forEach((step,i)=>{
     const key=chord[motif[i]]+12,at=next+step*beat;
     note(key,at,.055,3.4,.066-i*.006,.55*Math.sin(bar+i*2));
     note(key+12,at,.022,1.15,.011,-.45);
    });
    if(bar%8>=3)for(let i=0;i<4;i++)note(chord[0]+12,next+beat*i,.07,.95,.044,0);
    bar++;next+=beat*4;
   }
  }
  schedule();setInterval(schedule,600);
 }
 function unlock(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  if(!ctx){
   ctx=new Audio();
   pad=gain(ctx.destination,0);fx=gain(ctx.destination,0);volume();
   score();
  }
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
 }
 function chime(click){
  if(!ctx||!+effects.value)return;
  const t=ctx.currentTime,d=click?.24:.13,bus=gain(fx,0);
  const tone=voice(bus,click?587.33:880);
  tone.frequency.exponentialRampToValueAtTime(click?880:988,t+.06);
  bus.gain.linearRampToValueAtTime(click?.105:.043,t+.009);
  bus.gain.exponentialRampToValueAtTime(.0001,t+d);
  tone.stop(t+d);
  tone.onended=()=>bus.disconnect();
 }
 toggle.onclick=()=>{music.value=+music.value?0:previous;volume()};
 for(const el of [music,effects])el.oninput=()=>{volume();unlock()};
 effects.onchange=()=>chime(true);
 document.addEventListener('click',e=>{
  unlock();
  if(e.target.closest('button,summary'))chime(true);
 },true);
 document.addEventListener('pointerover',e=>{
  const button=e.target.closest('button,summary');
  if(button&&e.pointerType==='mouse'&&!button.contains(e.relatedTarget))chime(false);
 });
 volume();
})();
