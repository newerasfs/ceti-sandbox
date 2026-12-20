function pgxMicro(b,dir,m,v,T,c,k){
  const g=b.pg,i=pgSample(b,dir),dh=g.dh[i],ig=g.ig[i],d=g.dmg[i],a=3*i,
    x=g.cm[a],y=g.cm[a+1],f=pgClamp(m/b.m*4*Math.PI/g.topo.area[i]);
  pgDeposit(b,dir,m,v,T,0);
  g.dh[i]=dh;g.dmg[i]=d;g.ig[i]=ig;
  g.cm[a]=x+(c[k]-x)*f;g.cm[a+1]=y+(c[k+1]-y)*f;g.cm[a+2]=Math.max(0,1-g.cm[a]-g.cm[a+1]);
  pgSurface(g,i);pgx.stats.micro++;
}
// First-arrival solution on the wet graph, with finite run-up on adjacent banks.
function pgxWave(b,c,H){
  const g=b.pg,t=g.topo;if(g.ty[c]||!b.water)return;
  const time=new Float32Array(g.n).fill(Infinity),amp=new Float32Array(g.n);
  let tail=1;g.queue[0]=c;time[c]=0;amp[c]=H;
  const step=t.gap*PGSC.radius(b)/(31557600*Math.sqrt(.00980665*PGSC.gravity(b)));
  for(let j=0;j<tail;j++){
    const i=g.queue[j];if(g.ty[i])continue;
    for(let k=t.off[i];k<t.off[i+1];k++){
      const z=t.to[k];if(time[z]!==Infinity)continue;
      time[z]=time[i]+step/Math.sqrt(Math.max(.12,g.wd[i]));
      amp[z]=amp[i]*.88*(g.ty[z]?1.45:1);g.queue[tail++]=z;
    }
  }
  g.runup=new Float32Array(g.n);g.surge={age:0,time,amp,step,last:0,end:time[g.queue[tail-1]]+step*8};
  for(let j=0;j<tail;j++)g.surge.end=Math.max(g.surge.end,time[g.queue[j]]+step*7);
}
function pgxSurge(b,h){
  const g=b.pg,w=g.surge;
  if(!w||!h)return;
  w.age+=h;
  if(w.age-w.last<w.step*.2)return;
  w.last=w.age;
  for(let i=0;i<g.n;i++){
    const a=(w.age-w.time[i])/w.step;
    g.runup[i]=a>=0&&a<6?w.amp[i]*Math.sin(a*2.7)*Math.exp(-a*.65):0;
  }
  if(w.age>=w.end){g.surge=g.runup=null;pgSolveSea(b)}
  else pgResolveTypes(b);
}
function pgxDiffuse(g,t,i,dt){
  if(!(g.pgxMix>0&&dt>0))return;
  const rate=Math.min(.09,dt/TSC.mix+.002*g.mel[i])*g.pgxMix;
  for(let j=t.off[i];j<t.off[i+1];j++){
    const k=t.to[j];if(k<i)continue;
    for(let a=0;a<3;a++){
      const x=3*i+a,y=3*k+a,d=rate*(g.cm[y]-g.cm[x]);
      g.cm[x]+=d;g.cm[y]-=d;
    }
  }
  if(i===g.n-1)g.pgxMix*=Math.exp(-dt/TSC.mix);
}
