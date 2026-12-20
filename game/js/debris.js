/* js/debris.js - Debris particle system: typed buffers, trails, ember spawning, planetary rings
 * Defines: MAXD, DP/DV/DR/DC/DT/DM/DK/DQ, CL, nde, dg, DPts, tg, TLn, addD, delD, mkCl, split, room, ember, tracer, trailStep, trDraw, mkRing
 * Needs:   core.js, backdrop.js (GT), state.js
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
// debris: micro-fragments with own velocity, mass and temperature
const MAXD=MOB?6000:12000,DP=new Float64Array(MAXD*3),DV=new Float64Array(MAXD*3),DR=new Float32Array(MAXD*3),DC=new Float32Array(MAXD*3),DT=new Float64Array(MAXD),DM=new Float64Array(MAXD),DK=new Int32Array(MAXD).fill(-1),DQ=new Float64Array(MAXD*3),CL=new Map();let cid=0;
const dustSize=new Float32Array(MAXD);
const dg=new T.BufferGeometry();dg.setAttribute('position',new T.BufferAttribute(DR,3));dg.setAttribute('color',new T.BufferAttribute(DC,3));
dg.setAttribute('dustSize',new T.BufferAttribute(dustSize,1));
const DPts=new T.Points(dg,new T.PointsMaterial({size:3.2,opacity:.8,sizeAttenuation:false,vertexColors:true,map:GT,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));DPts.frustumCulled=false;S.add(DPts);
const surveyDust={value:new T.Vector2()};

DPts.material.onBeforeCompile=shader=>{
 shader.uniforms.nearSurvey=surveyDust;
 shader.vertexShader='uniform vec2 nearSurvey;\n'+shader.vertexShader;
 shader.vertexShader='attribute float dustSize;\n'+shader.vertexShader.replace('gl_PointSize = size;', 'float farDust=nearSurvey.x*smoothstep(nearSurvey.y,nearSurvey.y*8.+1.e-8,length(mvPosition.xyz)); gl_PointSize=size*dustSize*(1.-.94*farDust); vColor.rgb*=1.-farDust;');
};
const NTR=MOB?40:90,NH=18,TX=new Int32Array(NTR).fill(-1),TI=new Float32Array(NTR),TA=new Float32Array(NTR),TH=new Float64Array(NTR*NH*3),DI=new Int32Array(MAXD).fill(-1),DE=new Uint8Array(MAXD),EVN=FRACTURE.maxDebris;let nde=0;
const tg=new T.BufferGeometry(),TPo=new Float32Array(NTR*(NH-1)*6),TCo=new Float32Array(NTR*(NH-1)*6);tg.setAttribute('position',new T.BufferAttribute(TPo,3));tg.setAttribute('color',new T.BufferAttribute(TCo,3));
const TLn=new T.LineSegments(tg,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));TLn.frustumCulled=false;S.add(TLn);
function addD(p,v,t,m,c){if(nd>=MAXD)return;const k=nd*3;DE[nd]=0;DI[nd]=-1;DP[k]=p.x;DP[k+1]=p.y;DP[k+2]=p.z;DV[k]=v.x;DV[k+1]=v.y;DV[k+2]=v.z;DT[nd]=t;DM[nd]=m;pgxInitDust(nd);if(c)bindClump(c,pgxDust,nd);nd++}
function delD(i){if(DE[i])nde--;{const ti=DI[i];if(ti>=0)TX[ti]=-1}const c0=CL.get(DK[i]);if(c0&&--c0.n<=0)CL.delete(c0.id);const l=--nd,k=i*3,e=l*3;pgxSwap(pgxDust,i,l);DP.copyWithin(k,e,e+3);DV.copyWithin(k,e,e+3);DT[i]=DT[l];DM[i]=DM[l];DE[i]=DE[l];DE[l]=0;DI[i]=DI[l];DI[l]=-1;if(i!==l&&DI[i]>=0)TX[DI[i]]=i}
function room(n){return Math.max(0,Math.min(n,EVN-nde,MAXD-nd))}
function ember(p,v,t,m,per){if(nd>=MAXD)return;const i=nd;addD(p,v,t,m);DE[i]=1;nde++;if(per&&Math.random()<.1)tracer(i,per)}
/*P:6G*/ // Histories live in the moving source frame. Otherwise the host's orbital
// velocity draws a luminous straight line through the entire screen.
const trailHead=new Uint16Array(NTR),pgxTraceCenter=Array(NTR).fill(null);
function tracer(i,per){
  for(let s=0;s<NTR;s++)if(TX[s]<0){
    trailHead[s]=0;TX[s]=i;if(i<MAXD)DI[i]=s;
    const pos=i<MAXD?DP:FRG.p,k=(i%MAXD)*3,o=s*NH*3;
    TI[s]=per/54;TA[s]=0;pgxTraceCenter[s]=null;
    for(let j=0;j<NH;j++){TH[o+j*3]=pos[k];TH[o+j*3+1]=pos[k+1];TH[o+j*3+2]=pos[k+2]}
    return
  }
}
function trailStep(dt){
  if(dt<=0)return;
  for(let s=0;s<NTR;s++){
    const i=TX[s];if(i<0){pgxTraceCenter[s]=null;continue}
    const f=i<MAXD?pgxDust:FRG,j=i%MAXD,b=f.owner[j]||f.source[j]||null,
      origin=b?b.pos:ZERO,k=j*3,o=s*NH*3,e=o+(NH-1)*3;
    if(pgxTraceCenter[s]!==b){
      pgxTraceCenter[s]=b;
      for(let z=o;z<=e;z+=3){TH[z]=f.p[k]-origin.x;TH[z+1]=f.p[k+1]-origin.y;TH[z+2]=f.p[k+2]-origin.z}
    }
    if((TA[s]+=dt)>=TI[s]){
      TA[s]=0;
      const head=o+trailHead[s]*3;trailHead[s]=(trailHead[s]+1)%NH;
      TH[head]=f.p[k]-origin.x;TH[head+1]=f.p[k+1]-origin.y;TH[head+2]=f.p[k+2]-origin.z;
    }
  }
}
function trDraw(o){
  if(!trOn||vm==='surf'){tg.setDrawRange(0,0);return}
  let v=0;
  for(let s=0;s<NTR;s++){
    const i=TX[s];if(i<0)continue;
    const f=i<MAXD?pgxDust:FRG,k=i%MAXD*3,q=pgClamp((f.T[i%MAXD]-480)/1760),
      b=pgxTraceCenter[s],origin=b?b.pos:ZERO;
    if(q<.03)continue;
    for(let j=0;j<NH-1;j++)for(let e=0;e<2;e++){
      const jj=j+e,w=v*3,hd=jj===NH-1,a=s*NH*3+(trailHead[s]+jj)%NH*3,t=jj/(NH-1),br=q*t*t*.37;
      TPo[w]=(hd?f.p[k]:TH[a]+origin.x)-o.x;
      TPo[w+1]=(hd?f.p[k+1]:TH[a+1]+origin.y)-o.y;
      TPo[w+2]=(hd?f.p[k+2]:TH[a+2]+origin.z)-o.z;
      TCo[w]=br;TCo[w+1]=br*(.28+.3*q);TCo[w+2]=br*(.06+.21*q*q);v++;
    }
  }
  tg.setDrawRange(0,v);tg.attributes.position.needsUpdate=tg.attributes.color.needsUpdate=true;
}
// ring = real orbiting particles, so passing massive bodies warp, tear and strip it through ordinary N-body gravity
function mkRing(b,n){/*P:6F*/return pgxSeedRing(b,n)}
