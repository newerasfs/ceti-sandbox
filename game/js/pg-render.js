/* js/pg-render.js — cell textures, closed displaced fans, LOD and inspection.
 * Defines: pgGeometryFor, pgGroundR, pgRelease, pgBind, pgLOD, pgPack, pgFlush, pgInfo
 * Needs: core, state, shaders-planet, pg-state. pg-jobs at call time.
 */
/*P:5C*/
const pgRay=new T.Ray(),pgA0=V3(),pgA1=V3(),pgA2=V3(),pgHit=V3(),pgLook=V3();
let pgNearestBody=null;
function pgLOD(){
  let best=Infinity;pgNearestBody=null;
  for(let i=0;i<B.length;i++){
    const b=B[i];
    if(!pgEligible(b)){if(b.pg)pgDetach(b);continue}
    if(!b.pg)pgAttach(b);
    const dist=C.position.distanceTo(b.pos)-b.vr;
    if(dist<best&&b!==sel){best=dist;pgNearestBody=b}
  }
}
function pgSetup(b,g){
  const t=g.topo,geo=g.geo=new T.BufferGeometry(),cap=R.capabilities;
  g.vtf=cap.maxVertexTextures>0&&!PGK.cpu;
  g.float=!PGK.bytes&&(cap.isWebGL2||R.extensions.has('OES_texture_float'));
  g.width=128;g.rows=Math.ceil(g.n/g.width);
  g.tex=[];
  for(let i=0;i<2;i++){
    const ArrayType=g.float?Float32Array:Uint8Array;
    const texture=new T.DataTexture(new ArrayType(g.width*g.rows*4),g.width,g.rows,T.RGBAFormat,g.float?T.FloatType:T.UnsignedByteType);
    texture.magFilter=texture.minFilter=T.NearestFilter;texture.generateMipmaps=false;texture.flipY=false;
    texture.needsUpdate=true;g.tex.push(texture);
  }
  g.vertexDirty=new Uint8Array(g.n);
  geo.setAttribute('position',new T.BufferAttribute(g.vtf?t.position:t.position.slice(),3));
  geo.setAttribute('normal',new T.BufferAttribute(t.position,3));
  geo.setAttribute('cellId',new T.BufferAttribute(t.cellId,1));
  geo.setAttribute('pgPair',new T.BufferAttribute(t.pair,2));
  geo.setAttribute('edgeDist',new T.BufferAttribute(t.edgeDist,1));
  if(!g.vtf)for(const name of ['weather','matter','paint'])
    geo.setAttribute(name,new T.BufferAttribute(new Float32Array(t.cellId.length*4),4));
  geo.setIndex(new T.BufferAttribute(t.index,1));
  geo.boundingSphere=new T.Sphere(V3(),1.06);
  // r128 caches the uniforms object on first draw. Keep the outgoing map
  // intact and give the incoming tier independent texture slots and opacity.
  const prev=g.previous;
  if(prev){
    b.u={...b.u,geology:{value:b.u.geology.value.clone()},pgA:{value:0},pgB:{value:0},
      pgSize:{value:new T.Vector2()},pgFade:{value:b.u.pgFade.value.clone()}};
    b.cm.material.uniforms.pgFade=b.mc.material.uniforms.pgFade=b.am.material.uniforms.pgFade=b.u.pgFade;
  }
  g.mat=spaceMaterial({uniforms:b.u,defines:{PG:1,...(g.vtf?{PG_VTF:1}:{}),...(!g.float?{PG_BYTE:1}:{})},
    vertexShader:VSP,fragmentShader:FS,extensions:{derivatives:true}});
  g.legacy=prev?prev.legacy:b.mesh.material;g.mix=0;g.packed=false;g.show=false;g.debug=PGK.debug;
  g.rowLo=g.rows;g.rowHi=0;g.vertexMin=g.n;g.vertexMax=0;
  pgAll(g);
}
function pgBind(b){
  const g=b.pg,u=b.u;
  if(g&&g.tex){
    u.pgA.value=g.tex[0];u.pgB.value=g.tex[1];u.pgDebug.value=PGK.debug;
    u.pgSize.value.set(g.width,g.rows);
    if(g.mat)g.mat.uniforms=u;
    if(g.legacy)g.legacy.uniforms=u;
  }
}
function pgDisposeView(g){
  g.geo.dispose();g.mat.dispose();g.tex[0].dispose();g.tex[1].dispose();
  g.geo=g.mat=g.tex=g.legacy=g.vertexDirty=null;
}
function pgEndBlend(b,g){
  if(g.under){
    b.mesh.remove(g.under);g.under=null;b.mesh.renderOrder=0;
    g.legacy.transparent=false;g.legacy.depthWrite=true;g.mat.transparent=false;
  }
  if(g.previous){pgDisposeView(g.previous);g.previous=null}
}
function pgRelease(b){
  const g=b.pg;
  b.mesh.geometry=SPH;b.mesh.material=g.legacy||g.previous?.legacy||b.mesh.material;
  pgEndBlend(b,g);
  if(g.geo)pgDisposeView(g);
  b.u.pgA.value=b.u.pgB.value=0;b.u.pgFade.value.set(1,1);
}
function pgGeometryFor(b,pq,rd=1/60){
  const walk=vm==='surf'&&sel===b,g=b.pg;
  if(!g)return walk?SG():SPH;
  const was=b.pgWanted||0,h=1-PGK.hysteresis;
  const high=walk||b===sel||b===pgNearestBody&&(PGK.top>1||!sel?.pg||sel.pgWanted!==2);
  b.pgWanted=walk||high&&pq>=PGK.pixels[2]*(was===2?h:1)?2:pq>=PGK.pixels[1]*(was>0?h:1)?1:0;
  // Start preparing before the planet is large enough to resolve the grid.
  // On a fast zoom-out, finish the tier handoff before fading to the distant sphere.
  const target=walk||(g.tier>0&&g.mix>0)?1:pgClamp((pq-4)/PGK.pixels[0]);
  g.show=target>0||g.mix>0||!!g.previous;
  if(!g.show)return SPH;
  if(!g.geo){pgSetup(b,g);g.show=true}
  if(g.debug!==PGK.debug||g.exag!==PGK.exaggeration){
    g.debug=PGK.debug;g.exag=PGK.exaggeration;pgAll(g);
  }
  pgBind(b);
  const step=Math.min(rd*3.5,.1);
  if(g.packed)g.mix+=pgClamp((g.previous?1:target)-g.mix,-step,step);
  if(!g.previous&&!g.mix){
    pgEndBlend(b,g);b.mesh.material=g.legacy;return SPH;
  }
  // Draw the outgoing surface once at full strength, then alpha-composite
  // the incoming one. Only the latter writes depth, so unequal relief cannot fight.
  if(g.mix<1&&!g.under){
    const base=g.previous;
    g.under=new T.Mesh(base?base.geo:SPH,base?base.mat:g.legacy);
    g.under.material.transparent=true;
    g.under.renderOrder=-2;g.mat.transparent=true;b.mesh.renderOrder=-1;
    b.mesh.add(g.under);
  }
  if(g.mix===1)pgEndBlend(b,g);
  else g.under.material.depthWrite=!g.packed;
  b.u.pgFade.value.x=sstep(0,1,g.mix);
  g.mat.visible=g.packed;b.mesh.material=g.mat;
  return g.geo;
}
function pgOffset(g,i){
  return pgClamp((g.h[i]+g.dh[i]+g.strainH[i]+g.wd[i])*PGK.exaggeration/(PGSC.earthKm*g.rE),-.055,.055);
}
function pgEdit(g,i){
  return (g.h[i]-(g.renderBase||g.base)[i]+g.dh[i]+g.strainH[i]-g.tide[i]-(g.runup?.[i]||0))/g.scale;
}
function pgPack(g,count){
  const t=g.topo,a=g.tex[0].image.data,b=g.tex[1].image.data,scale=g.float?1:255,
    end=Math.min(g.hi,g.lo+count);
  for(let i=g.lo;i<end;i++){
    if(!g.dirty[i])continue;
    const k=4*i,height=.5+pgOffset(g,i)/.11;
    a[k]=g.float?Math.log2(g.T[i])/14:Math.round(255*Math.log2(g.T[i])/14);
    a[k+1]=g.float?height:Math.round(255*height);
    // Interpolate geologic changes only. The shader reproduces the full
    // undeformed bed at its own resolution before applying the sea level.
    const delta=pgEdit(g,i);
    a[k+2]=g.float ? .5+delta : pgClamp(Math.round(delta*255)+128,0,255);
    a[k+3]=(g.ty[i]+2*(g.flags[i]&1)+4*g.ss[i]+32*Math.round(7*pgClamp(g.cm[3*i+1]*1.7+.3*g.cm[3*i+2])))*(scale/255);
    b[k]=scale*g.ice[i];b[k+1]=scale*g.mel[i];b[k+2]=scale*(g.debug===2?g.pl[i]/255:g.ig[i]);
    b[k+3]=(16*g.tag[i]+Math.round(g.glow[i]*15))*(scale/255);
    g.dirty[i]=0;g.rowLo=Math.min(g.rowLo,i>>7);g.rowHi=Math.max(g.rowHi,(i>>7)+1);
    if(!g.vtf){
      pgVertexMark(g,i);for(let j=t.off[i];j<t.off[i+1];j++)pgVertexMark(g,t.to[j]);
    }
  }
  if(end>=g.hi){g.lo=g.n;g.hi=0;g.initial=true}else g.lo=end;
}
function pgVertexMark(g,i){
  g.vertexDirty[i]=1;g.vertexMin=Math.min(g.vertexMin,i);g.vertexMax=Math.max(g.vertexMax,i+1);
}
function pgRadiusAt(g,v){
  const t=g.topo,a=g.tex[0].image.data;
  return 1+.11*((a[4*t.cellId[v]+1]+a[4*t.pair[2*v]+1]+a[4*t.pair[2*v+1]+1])/(g.float?3:765)-.5);
}
// Equivalent corner averages for devices without vertex texture fetch.
function pgCpuFields(g,v){
  const t=g.topo,{weather,matter,paint}=g.geo.attributes,k=4*v;
  const w=weather.array,m=matter.array,p=paint.array;
  w.fill(0,k,k+4);m.fill(0,k,k+4);p.fill(0,k,k+4);
  for(let j=0;j<3;j++){
    const i=j?t.pair[2*v+j-1]:t.cellId[v],s=g.ss[i],tag=g.tag[i];
    w[k]+=g.T[i]/3;
    w[k+1]+=g.tex[0].image.data[4*i+2]/(g.float?3:765);
    w[k+2]+=g.ice[i]/3;w[k+3]+=g.mel[i]/3;
    m[k]+=g.ig[i]/3;m[k+1]+=g.glow[i]/3;
    m[k+2]+=pgClamp(g.cm[3*i+1]*1.7+.3*g.cm[3*i+2])/3;
    m[k+3]+=(s===5?-.46:s===1?-.2:s===4?.18:0)/3;
    if(tag){
      for(let c=0;c<3;c++)p[k+c]+=(.5+.36*Math.cos(c*2+tag*1.7))/3;
      p[k+3]+=1/3;
    }
  }
}
function pgCpu(g,count){
  const t=g.topo,attr=g.geo.attributes.position,arr=attr.array,end=Math.min(g.vertexMax,g.vertexMin+count);
  const a=3*(g.vertexMin+t.off[g.vertexMin]),z=3*(end+t.off[end]);
  for(let i=g.vertexMin;i<end;i++)if(g.vertexDirty[i]){
    g.vertexDirty[i]=0;
    for(let v=i+t.off[i];v<i+1+t.off[i+1];v++){
      pgCpuFields(g,v);const r=pgRadiusAt(g,v);for(let j=v*3;j<v*3+3;j++)arr[j]=r*t.position[j];
    }
  }
  const u=attr.updateRange;
  if(u.count<0){u.offset=a;u.count=z-a}
  else {const last=Math.max(z,u.offset+u.count);u.offset=Math.min(a,u.offset);u.count=last-u.offset}
  attr.needsUpdate=true;
  for(const name of ['weather','matter','paint'])g.geo.attributes[name].needsUpdate=true;
  g.vertexMin=end;
  if(end===g.vertexMax){g.vertexMax=0;g.vertexMin=g.n}
}
// r128 DataTexture lacks update ranges. Upload complete dirty rows, restoring
// Three's active texture binding through its own GL state cache.
function pgFlush(g){
  if(g.rowLo>=g.rowHi||g.vertexMax)return;
  const gl=R.getContext(),y=g.rowLo,h=g.rowHi-y;
  for(let j=0;j<2;j++){
    const tex=g.tex[j],handle=R.properties.get(tex).__webglTexture;
    if(!handle){tex.needsUpdate=true;continue}
    R.state.activeTexture();R.state.bindTexture(gl.TEXTURE_2D,handle);
    const src=tex.image.data,start=y*g.width*4;
    if(R.capabilities.isWebGL2)gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,g.width,h,gl.RGBA,g.float?gl.FLOAT:gl.UNSIGNED_BYTE,src,start);
    else gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,g.width,h,gl.RGBA,g.float?gl.FLOAT:gl.UNSIGNED_BYTE,src.subarray(start,start+g.width*h*4));
    R.state.unbindTexture();
  }
  g.rowLo=g.rows;g.rowHi=0;if(g.initial)g.packed=true;
}
function pgPoint(g,i,v){
  if(!g.vtf)return v.fromArray(g.geo.attributes.position.array,3*i);
  return v.fromArray(g.topo.position,i*3).multiplyScalar(pgRadiusAt(g,i));
}
function pgGroundR(b,dirLocal){
  if(b.atlas?.grid&&!b.belts){
    const f=SurveyField.profile(b);
    return b.vr*(1+SurveyField.collisionHeight(f,dirLocal)/f.R);
  }
  const view=b.pg,g=view?.previous&&!view.packed?view.previous:view;
  if(!g||!g.packed)return b.vr;
  const t=g.topo,i=pgNearest(t,dirLocal);
  pgRay.direction.copy(dirLocal).normalize();
  for(let j=t.off[i];j<t.off[i+1];j++){
    const k=3*j;
    if(pgRay.intersectTriangle(pgPoint(g,t.index[k],pgA0),pgPoint(g,t.index[k+1],pgA1),
      pgPoint(g,t.index[k+2],pgA2),false,pgHit))return b.vr*pgHit.length();
  }
  return b.vr*pgRadiusAt(g,i+t.off[i]);
}
/*P:5G*/
function pgInfo(b,row){
  const g=b.pg;
  const dir=vm==='surf'?sl:g.marked?g.mark:loc(b,pgLook.copy(C.position).sub(b.pos).normalize(),pgLook);
  const i=pgSample(b,dir);
  return (b.kind==='cryo'?row('Плиты',g.plates):row('Суша · плиты',(g.land*100).toFixed(1)+'% · '+g.plates))+
    (b.kind==='cryo'?'':row('Уровень моря',g.sl.toFixed(2)+' км'))+
    row('Ячейка №'+i+' / '+g.n,b.kind==='cryo'?'Ледяная кора':g.ty[i]?'Суша':b.ocean?b.ocean.fluid:b.variant==='ammonia'?'Аммиак':b.variant==='mixed'?'Раствор аммиака':b.variant==='brine'?'Рассол':'Вода')+
    row('Температура · высота',g.T[i].toFixed(0)+' K · '+(g.h[i]+g.dh[i]).toFixed(2)+' км')+
    row('Целостность · плита',Math.round(g.ig[i]*100)+'% · '+(g.pl[i]||'—'));
}
