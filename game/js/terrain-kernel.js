// All functions here are pure with respect to the body snapshot and noise
// lattice. This file runs both in the game and inside the 4K atlas worker.
function makeTerrainKernel(noiseData){
 const pgTau=2*Math.PI;
 function pgClamp(x,a=0,b=1){return Math.max(a,Math.min(x,b))}
 function sstep(a,b,x){x=pgClamp((x-a)/(b-a));return x*x*(3-2*x)}
function pgNoise(x,y,z,channel=0){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=noiseData;
  x-=i;y-=j;z-=k;x*=x*(3-2*x);y*=y*(3-2*y);z*=z*(3-2*z);
  const u=(i+37*k)&255,v=(j+17*k)&255,
    l=4*u+channel,r=4*((u+1)&255)+channel,b=v*1024,t=((v+1)&255)*1024;
  return ((1-z)*((1-y)*((1-x)*a[b+l]+x*a[b+r])+y*((1-x)*a[t+l]+x*a[t+r]))+
    z*((1-y)*((1-x)*a[b+l+1]+x*a[b+r+1])+y*((1-x)*a[t+l+1]+x*a[t+r+1])))/255;
}
// One continental field for both the orbital atlas and simulation cells.
// Class-specific water inventory is applied afterwards by the sea solver.
function pgElev(p,sd,tv,i=0){
  const f=1.84+.62*(Math.floor(tv/20)%4)+.39*(Math.floor(tv/80)%3),w=.69+.22*(Math.floor(tv/5)%4);
  let x=p.x??p[i],y=p.y??p[i+1],z=p.z??p[i+2];
  switch(tv%6){
    case 1:x*=.58;y*=.8;z*=.58;break;
    case 2:x*=.59;y*=1.81;z*=1.12;break;
    case 3:x*=1.71;y*=1.32;z*=1.71;break;
    case 4:x*=1.78;y*=.68;z*=.75;break;
    case 5:{const X=x;x+=.21*Math.sin(y*4.9);y+=.21*Math.sin(z*4.9);z+=.21*Math.sin(X*4.9);break}
  }
  x=x*f+sd;y=y*f+sd;z=z*f+sd;
  const a=x*1.23,b=y*1.23,c=z*1.23;
  x+=w*(pgNoise(a,b,c)-.5);y+=w*(pgNoise(a,b,c,2)-.5);z+=w*(pgNoise(c+9,a,b)-.5);
  let base=0,amp=.49,belts=0;
  for(let j=0;j<7;j++){
    base+=amp*(pgNoise(x,y,z)-.5);
    if(j<4){
      const ridge=1-Math.abs(2*pgNoise(x,y,z,2)-1);
      belts+=amp*ridge*ridge*ridge;
    }
    const nx=1.62*y+1.215*z,ny=-1.62*x+.729*y-.972*z;
    z=-1.215*x-.972*y+1.296*z;x=nx;y=ny;amp*=.54;
  }
  return .5+base*(1+.14*Math.floor(tv/80))+(.085+.028*(tv%5))*(belts-.4);
}
function worldRelief(b,x,y,z){

 if(b.martian){
   const a=b.island,u=x*a.x+y*a.y+z*a.z,v=(x*a.z-z*a.x)/Math.hypot(a.x,a.z);
   const m=b.u.province.value,w=pgNoise(3*x+b.u.sd.value,3*y,3*z)-.5;
   const fault=pgNoise(11*x,11*y+b.u.sd.value,11*z,2)-.5;
   const d=u+.38*w+.095*fault+.054*Math.sin(6*v+b.u.ecology.value.z);
   switch(m.x){
     case 1:{
       const valley=1-sstep(.002,.066+.042*fault,Math.abs(d));
       const branch=1-sstep(.002,.031,Math.abs(d-.23*w-.06));
       return m.y*(.14*d-(.24+.19*sstep(-.5,.4,v))*Math.max(valley,.61*branch));
     }
     case 2:{const r=1-Math.abs(u)+.045*w;return m.y*(.59*(1-sstep(0,.17,r))-.22*(1-sstep(.001,.014,r))-.09)}
     case 3:return m.y*(.22*d+.12*w+.065*fault);
     case 4:return m.y*(.09-.34*(1-sstep(.09,.45,Math.abs(d))));
     case 5:return m.y*(.39*Math.abs(y)+.29*w-.19);
     case 6:{const r=u+.14*w+.034*fault;return m.y*(.16*(1-sstep(0,.074,Math.abs(r-.78)))-.28*sstep(.76,.92,r))}
   }
 }
 if(b.ocean){
   // Work in a tilted, body-fixed Cartesian frame. Shape a few large
   // provinces, then let the same fractal coastline cut through all of them.
   const a=b.island,r=Math.hypot(a.x,a.z),sd=b.u.sd.value;
   const u=x*a.x+y*a.y+z*a.z,v=(x*a.z-z*a.x)/r,w=(y-u*a.y)/r;
   const shelf=pgNoise(2.4*u+sd,2.4*v,2.4*w)-.5;
   const fold=pgNoise(4.3*w,4.3*u+sd,4.3*v,2)-.5;
   const channel=pgNoise(6.7*v+sd,3*u+1.6*fold,2*w+shelf)-.5;
   const axis=u+.41*shelf+.17*fold;
   switch(b.ocean.shape){
     case 1:{ // A broken volcanic rim around one lagoon
       const rim=Math.abs(axis-.7);
       return .19*(1-sstep(.0,.17,rim))+.18*channel-.09*sstep(.77,1,axis);
     }
     case 2:return .21*shelf+.28*fold+.13*v;
     case 3:return -.19*(1-sstep(0,.14,Math.abs(channel)))+.17*shelf;
     case 4:return -.38*(1-sstep(0,.24,Math.abs(axis)))+.11*fold;
     case 5:return .33*channel+.15*fold-.21*Math.abs(w+.4*shelf);
     case 6:return .29*fold-.26*(1-sstep(0,.28,Math.abs(shelf+.17*channel)));
     case 7:return .36*(1-sstep(.0,.21,Math.abs(axis)))-.24*Math.abs(v)+.15*channel;
     case 8:return .28*shelf+.16*channel+.09*w;
     case 9:return .27*Math.abs(fold)+.18*channel+.13*u;
     case 10:return .31*channel+.19*axis;
     case 11:return .51*sstep(.39,1,Math.abs(axis))+.13*fold;
     case 12:return .16*(sstep(-.4,-.23,axis)+sstep(.3,.48,axis)-1)+.14*shelf;
   }
 }
 if(b.variant==='beltsea')return .39*Math.abs(y);
 if(b.variant==='locked')return -.32*x;
 if(b.variant==='ammonia'){
   const a=b.island;
   return .86*sstep(.77,1,x*a.x+y*a.y+z*a.z);
 }
 return 0;
}
 function bowl(x,y,z){
   const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
   const a=pgNoise(i,j,k),b=pgNoise(i,j,k,2),c=pgNoise(i+13,j+13,k+13);
   const d=pgNoise(i+13,j+13,k+13,2);
   const X=x-i-.32-.36*a,Y=y-j-.32-.36*b,Z=z-k-.32-.36*c;
   const r=Math.sqrt(X*X+Y*Y+Z*Z)/(.09+.2*d);
   return (.55*(1-sstep(0,.16,Math.abs(r-.88)))-.72*(1-sstep(.48,.89,r)))*sstep(.17,.65,b);
 }
 // Continuous habitat axes are stored per texel, not assigned per planet.
 // Adjacent cells share the same rain shadows, coasts and elevation bands.
 function habitat(f,p,bed,climate){
   const lat=Math.abs(p.y),alt=Math.max(0,bed)/f.scale;
   const high=sstep(.024,.19,alt+.079*(climate-.5));
   const rainBelt=.14*Math.cos(lat*10.4)-.13*lat;
   const marine=f.water*(1-sstep(0,.026,Math.abs(bed)/f.scale));
   const wet=pgClamp(.43+.28*(f.moisture-.5)+1.85*(climate-.49)+rainBelt+.23*marine-.23*high);
   const chill=pgClamp(.84*lat+.39*high+.32*(.5-climate));
   return {wet:f.b.name==='Earth'&&f.b.fx?climate:wet,high,chill};
 }
 function macro(f,p){
   const {b,sd,tv,scale,titan,water,level}=f;
   const x=p.x,y=p.y,z=p.z;
   const e=pgElev(p,sd,tv)-.5+worldRelief(b,x,y,z);
   // One source for the physical elevation and the regional climate.
   let a=x*4.6+sd*1.77,h=y*4.6+sd*1.77,c=z*4.6+sd*1.77;
   let climate=0,amp=.51;
   for(let i=0;i<5;i++){
     climate+=amp*pgNoise(a,h,c);
     const k=1.62*h+1.215*c,l=-1.62*a+.729*h-.972*c;
     c=-1.215*a-.972*h+1.296*c;a=k;h=l;amp*=.5;
   }
   let bed=e-(water>.001?level:0);
   if(titan){
     const u=f.lake,lat=Math.abs(y),r=1.55+5.4*u.y;
     let i=x*r+sd,j=y*r+sd,k=z*r+sd;
     const s=.84*(pgNoise(1.6*i,1.6*j,1.6*k)-.5);
     j+=.84*(pgNoise(1.6*i,1.6*j,1.6*k,2)-.5);i+=s;k+=s;
     bed=.64*pgNoise(i,j,k)+.21*pgNoise(i,j,k,2)+.15*climate+.36*e-
        .22*((lat-.48)*(1-u.z)+(.45-lat)*u.z)-level;
     const m=2.9+2.7*b.u.biosphere.value.w;
     i=x*m+sd;j=y*m+sd;k=z*m+sd;
     const warp=.78*(pgNoise(i*1.93,j*1.93,k*1.93)-.5);
     j+=.78*(pgNoise(i*1.93,j*1.93,k*1.93,2)-.5);i+=warp;k+=warp;
     const trunk=Math.abs(pgNoise(i,j,k)-.51);
     const seam=Math.min(trunk,Math.abs(pgNoise(i,j,k,2)-.43)+.13*sstep(.04,.21,trunk));
     const coast=pgNoise(x*39+sd,y*39+sd,z*39+sd)-.5;
     const arm=Math.abs(pgNoise(x*51+.34*coast,y*51,z*51)-.48);
     bed+=.091*coast+.046*(pgNoise(x*129+sd,y*129+sd,z*129+sd)-.5);
     bed-=.045*(1-sstep(.005,.046,arm))*(1-sstep(.004,.064,Math.abs(bed)));
     // Polar drainage. Tributaries converge into the main valleys where
     // they meet the lake margin. Dune trains die away in wet basins.
     const channel=1-sstep(.002,.022,seam);
     const branches=(1-sstep(.001,.028,arm))*(1-sstep(.04,.16,seam));
     bed-=.112*(channel+.58*branches)*(1-sstep(.045,.17,bed));
     bed-=.056*sstep(.66,.97,lat);
     const wind=161*(.69*x+.34*y+.19*z)+8*climate+2*warp;
     bed+=.019*(.5+.5*Math.cos(wind))**3*(1-sstep(.3,.72,lat))*sstep(.001,.09,bed);
     climate+=.12*channel+.085*branches;
   }
   if(!b.fx&&(b.kind==='rock'||b.kind==='ocean')){
     // Warp a second, oblique ridge field in 3D. A slowly varying
     // envelope breaks the ranges into massifs and eroded foothills.
     const warp=pgNoise(7*x+sd,7*y,7*z)-.5;
     const bend=pgNoise(13*y,13*z+sd,13*x,2)-.5;
     const fold=pgNoise(5*x+sd+warp,5*y+.6*bend,5*z-warp,2)-.5;
     const chain=sstep(.32,.68,climate-.25*warp)*(1-sstep(.01,.19,Math.abs(fold)));
     const coast=water*(1-sstep(.018,.12,Math.abs(bed)));
     const relief=.052*chain+.023*coast;
     let i=21*x+sd+2.7*warp,j=21*y+2.1*bend,k=21*z-1.6*warp+1.3*bend;
     let gain=1;
     for(let octave=0;octave<4;octave++){
       const rock=pgNoise(i,j,k)-.5,cut=pgNoise(i,j,k,2)-.5;
       // Low saddles divide the offshore ridges into islands. Valleys
       // carved across the shelf become inlets when the sea rises.
       const peak=1-2*Math.abs(rock);
       bed+=gain*(relief*(peak*peak-.32)+.067*coast*cut);
       const I=1.62*j+1.215*k+.78*cut,J=-1.62*i+.729*j-.972*k+.84*rock;
       k=-1.215*i-.972*j+1.296*k-.71*cut;i=I;j=J;gain*=.61;
     }
     bed+=chain*sstep(-.05,.14,bed)*.082;
     climate-=.062*chain;
   }
   if(b.martian){
     // A sparse population of older, eroded impact basins. Distances
     // are chords on the unit sphere, so the rims stay round at any pole.
     const a=b.island,province=b.u.province.value;
     const axis=x*a.x+y*a.y+z*a.z;
     const distance=Math.sqrt(Math.max(0,2-2*Math.abs(axis)));
     const radius=(axis>0?.125:.065)*(.76+.78*province.z);
     if(distance<1.6*radius){
       const age=pgNoise(32*x,32*y+sd,32*z)-.5;
       const t=distance/radius+.085*age;
       const rim=1-sstep(.0,.24,Math.abs(t-1));
       const floor=1-sstep(.55,.99,t);
       const peak=1-sstep(.0,.22,t);
       const depth=province.x===6?.31:province.x===2?.06:.17;
       bed+=depth*(.51*rim-floor+.43*peak);
       climate+=.19*rim-.21*floor;
     }
   }
   if(!titan&&f.crater>.02){
     // Crater rims and floors are part of the actual map, so both
     // spacecraft and walkers encounter the very same basins.
     const r=6.2*b.u.strata.value.y;
     bed+=f.crater*(b.martian?.26:.078)*(bowl(x*r+sd,y*r+sd,z*r+sd)+.63*bowl(x*18+sd,y*18+sd,z*18+sd));
   }
   // Ridged bedrock broken up by a second, oblique erosion field. This
   // extends the large continents down to roughly the 4K sampling scale.
   const folded=pgNoise(32*x+sd,32*y,32*z,2)-.5;
   let u=69*x+1.9*folded+sd,v=69*y-1.6*folded,w=69*z+1.2*folded;
   let ridges=0,scree=0,gain=1;
   for(let j=0;j<4;j++){
     const n=1-Math.abs(2*pgNoise(u,v,w)-1);
     ridges+=gain*(n*n-.52);
     scree+=gain*(pgNoise(u,v,w,2)-.5);
     const X=1.62*v+1.215*w,Y=-1.62*u+.729*v-.972*w;
     w=-1.215*u-.972*v+1.296*w;u=X;v=Y;gain*=.57;
   }
   const alpine=sstep(-.02,.16,bed+.1*folded);
   bed+=(.004+.023*alpine)*ridges+.009*scree;
   climate+=.09*scree+.047*ridges;
   if(!titan&&f.crater>.02){
     // Small impact populations supplement the sparse large basins.
     bed+=f.crater*(.028*bowl(x*44+sd,y*44,z*44)+.011*bowl(x*91,y*91+sd,z*91));
   }
   return {bed:bed*scale*(titan?.48:1),climate};
 }
 function allocate(w,unit=1,rows=w/2){
   return {w,unit,data:new Uint8Array(4*w*rows),paint:new Uint8Array(4*w*rows)};
 }
 function write(g,k,h,moist,night=0){
   const n=pgClamp(Math.round(h/g.unit)+32768,0,65535);
   g.data[k]=n>>8;g.data[k+1]=n&255;g.data[k+2]=pgClamp(moist)*255;g.data[k+3]=night;
 }
 // The preview and full chart use the very same body-fixed kernel.
 function painter(f,w,rows=w/2){
   const grid=allocate(w,Math.max(.025,f.scale/30000),rows),p={x:0,y:0,z:0};
   grid.level=f.titan||f.water>.001?f.level:0;
   grid.label='Рельеф · '+w+' × '+w/2;
   function row(j,out=j){
     const lat=Math.PI*(.5-(j+.5)*2/w),r=Math.cos(lat);
     for(let i=0;i<w;i++){
       const lon=pgTau*((i+.5)/w-.5),k=(out*w+i)*4;
       p.x=r*Math.cos(lon);p.y=Math.sin(lat);p.z=-r*Math.sin(lon);
       const {bed,climate}=macro(f,p);
       write(grid,k,bed,climate);
       const {wet,chill}=habitat(f,p,bed,climate);
       // G is a linearly filterable elevation proxy for distant pixels.
       // Retain full signed metres in data.rg for terrain and close-ups.
       grid.paint[k]=Math.round(255*wet);grid.paint[k+1]=pgClamp(Math.round(128+240*bed/f.scale),0,255);
       grid.paint[k+2]=Math.round(255*chill);grid.paint[k+3]=grid.data[k+2];
     }
   }
   return {grid,row};
 }
 return {pgNoise,pgElev,worldRelief,bowl,macro,habitat,allocate,write,painter};
}
