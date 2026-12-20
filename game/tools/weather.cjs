 const n=64,k=6,data=new Uint8Array(4*n*n*n);
 let state=51971;
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 const points=Float32Array.from({length:4*k*k*k},random);
 const fade=t=>t<=0?0:t*t*(3-2*t);
 const index=(x,y,z)=>4*((x+k)%k+k*((y+k)%k+k*((z+k)%k)));
 let ptr=0;
 for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const X=x*k/n,Y=y*k/n,Z=z*k/n,i=X|0,j=Y|0,l=Z|0;
   let d1=9,d2=9,value=0;
   for(let c=l-1;c<=l+1;c++)for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++){
     const m=index(a,b,c);
     const d=(X-a-points[m])**2+(Y-b-points[m+1])**2+(Z-c-points[m+2])**2;
     d2=Math.min(d2,Math.max(d1,d));d1=Math.min(d1,d);
     value+=points[m+3]*fade(1-Math.abs(X-a))*fade(1-Math.abs(Y-b))*fade(1-Math.abs(Z-c));
   }
   data[ptr++]=255*Math.max(0,1-Math.sqrt(d1));
   data[ptr++]=255*Math.min(1,2*(Math.sqrt(d2)-Math.sqrt(d1)));
   data[ptr++]=255*value;
   data[ptr++]=255*random();
 }
require('node:fs').writeFileSync('assets/textures/weather.rgba',data);
