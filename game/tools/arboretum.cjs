// Author the runtime GLBs. Inputs are the normalized CC0 scans, our
// morphologies and the static catalogue. This tool is never shipped as JS
// on a game page. One scene per species for offline inspection.
const T=require('../lib/three.min.js'),fs=require('fs');
const {catalog,alien,stones}=require('../js/species.js');
const V3=(...xyz)=>new T.Vector3(...xyz),Y=V3(0,1,0),renderTier={level:3};
const pgClamp=x=>Math.min(1,Math.max(0,x)),pgTau=2*Math.PI;
const SurveyField={random(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}};
 function make(f,p,lod){
   const rng=SurveyField.random(f.seed^Math.imul(p.id+38,7717));
   const phase=pgTau*rng(),angle=i=>phase+i*2.399963;
   const positions=[],colors=[],traits=[],indices=[],uv=[];
   const fine=lod===0,far=lod===2,shape=p.shape,r=p.width;
   const leaf=new T.Color(p.rgb||0xf9f3ea);
   const bark=new T.Color(shape==='birch'?0xada692:0x544232);
   const tip=leaf.clone().lerp(new T.Color(0xd7ca73),.23);
   function vertex(v,c,tissue,u,vv){
     const idx=positions.length/3,ao=.69+.31*Math.sqrt(pgClamp(v.y));
     positions.push(v.x,v.y,v.z);colors.push(ao*c.r,ao*c.g,ao*c.b);
     traits.push(tissue,0,0);uv.push(u,vv);return idx;
   }
   function join(i,j,k,l){indices.push(i,j,k,k,j,l)}
   const radial=(a,x,y)=>V3(x*Math.cos(a),y,x*Math.sin(a));
   // Tapered stems, with the same junctions and crotches at each LOD.
   function stem(a,b,base,end,sides){
     const d=b.clone().sub(a).normalize(),q=new T.Quaternion().setFromUnitVectors(Y,d);
     for(let j=0;j<=sides;j++){
       const t=j/sides,phi=pgTau*t;
       const n=radial(phi,1+.067*Math.sin(phi*3+a.y*19),0).applyQuaternion(q);
       const i=vertex(a.clone().addScaledVector(d,-.27*base).addScaledVector(n,base),bark,0,t,a.y);
       vertex(b.clone().addScaledVector(n,end),bark,0,t,b.y);
       if(j)join(i-2,i-1,i,i+1);
     }
   }
   // A folded blade with a raised midrib, pointed tip and a curved spine.
   function blade(o,a,len,lift,width,bow,c,segments,thin=false){
     const side=radial(a+1.57,1,0);
     for(let j=0;j<=segments;j++){
       const t=j/segments,v=o.clone().add(radial(a+.18*t,len*t,lift*t+bow*Math.sin(Math.PI*t)));
       const span=width*(thin?.035+(1-t)**.65:.017+Math.sin(Math.PI*t)**.77);
       const left=vertex(v.clone().addScaledVector(side,-span),c,1,0,t);
       if(fine)vertex(v.clone().addScaledVector(Y,.32*span),tip,.88,.5,t);
       vertex(v.addScaledVector(side,span),c,1,1,t);
       if(j&&fine){join(left-3,left-2,left,left+1);join(left-2,left-1,left+1,left+2)}
       if(j&&!fine)join(left-2,left-1,left,left+1);
     }
   }
   if(p.id===-1||p.id===-2||shape==='rye'||shape==='clover'||shape==='sapling'){
     function scan(name){
       const file=fs.readFileSync('assets/sources/'+name+lod+'.mesh');
       const count=file.readUInt32LE(0),idx=file.readUInt32LE(4),off=positions.length/3;
       const data=new Float32Array(file.buffer,file.byteOffset+8,count*9);
       for(let i=0;i<data.length;i+=9){
         const v=V3(data[i],data[i+1],data[i+2]);
         const tint=new T.Color(data[i+3],data[i+4],data[i+5]);
         vertex(v,tint,data[i+8],data[i+6],data[i+7]);
       }
       const ids=new Uint32Array(file.buffer,file.byteOffset+8+count*36,idx);
       for(const k of ids)indices.push(k+off);
     }
     if(shape==='sapling'){
       scan('stem');scan('limbs');
       const file=fs.readFileSync('assets/sources/buds.mesh'),buds=new Float32Array(file.buffer,file.byteOffset,file.length/4);
       const samples=[renderTier.level<2?980:3100,306,48][lod];
       for(let k=0;k<samples;k++){
         const i=k*6,pt=V3(buds[i],buds[i+1],buds[i+2]),a=angle(k);
         const tint=new T.Color(buds[i+3],buds[i+4],buds[i+5]).lerp(leaf,.46);
         const reach=[renderTier.level<2?.04:.024,.057,.118][lod]*(.84+.37*rng());
         blade(pt,a,reach,reach*(rng()-.6),reach*.47,reach*.32,tint,fine?3:2);
       }
     }else scan(p.id===-1?'moon_rock_01':p.id===-2?'rock_07':shape==='rye'?'grass_medium_01':'nettle_plant');
   }else if(p.id>=16){
     // Closed, lobed photosynthetic chambers with ribs and a constricted
     // waist. Stalks follow a logarithmic phyllotactic spiral.
     function organ(o,a,span,height,width,c,flutes){
       const sides=fine?14:far?6:9,steps=fine?8:far?4:5;
       for(let j=0;j<=steps;j++){
         const t=j/steps,m=Math.sin(Math.PI*t);
         const axis=o.clone().add(radial(a+t*.44,t*span,t*height));
         const rad=width*(.022+Math.pow(Math.max(m,0),.66)*(.66+.63*t));
         for(let l=0;l<=sides;l++){
           const phi=l*pgTau/sides;
           const rib=1+.22*Math.cos(flutes*phi-4*t);
           const q=axis.clone().add(radial(phi,rad*rib,.19*rad*Math.cos(phi*3)));
           const shade=c.clone().lerp(tip,.68*t*t).multiplyScalar(rib*.91);
           const k=vertex(q,shade,.85,l/sides,t);
           if(j&&l)join(k-sides-2,k-1,k-sides-1,k);
         }
       }
     }
     const large=p.layer===2,swirl=shape==='helix'||shape==='coil';
     const base=V3(0,-.045,0),orchid=new T.Color(0xe4ac61);
     if(large||swirl){
       for(let k=0;k<(large?3:1);k++){
         const seg=fine?15:far?4:8;
         let last=base;
         for(let j=1;j<=seg;j++){
           const t=j/seg,v=radial(angle(k)+5*t,.072*Math.sin(t*Math.PI),t*.96);
           stem(last,v,.027*(1.12-t)+.003,.026*(1.12-t),fine?7:4);
           last=v;
         }
       }
     }
     const count=far?6:p.branches;
     for(let i=0;i<count;i++){
       const t=i/count,a=angle(i),height=.52+.43*t;
       const o=large||swirl?radial(angle(i%3)+5*height,.07*Math.sin(height*Math.PI),height*.96):base;
       const span=r*(1-.64*t)*(.9+.15*rng()),lift=large?.04+.17*t:.18+.61*t;
       const end=o.clone().add(radial(a,span,lift));
       if(['flute','vessel','lantern','sail'].includes(shape)){
         if(large){
           const elbow=o.clone().lerp(end,.58).add(radial(a+1.6,.024,.044));
           stem(o,elbow,.012,.007,fine?7:4);
           stem(elbow,end,.007,.003,fine?5:3);
           for(let j=0;j<(fine?13:far?3:7);j++){
             const A=a+j*2.39,bud=elbow.clone().lerp(end,(j+.23)/(fine?13:far?3:7));
             blade(bud,A,.087,.052-.047*Math.sin(A),.018,.024,leaf,fine?4:2);
             if(fine&&j%3===0)organ(bud,A,.027,-.058,.014,tip,3);
           }
         }
         organ(large?end:o,a,large?.032:span*.85,large?-.116:lift+.14,large?.032:.076,leaf,4);
         if(!far&&shape!=='flute')blade(end,a,.081,.041,.016,.018,orchid,3);
       }else{
         const n=fine?13:far?3:6;
         let last=o;
         for(let j=1;j<=n;j++){
           const u=j/n;
           const v=o.clone().add(radial(a+u*(swirl?2.16:.66),span*u,lift*u+.11*Math.sin(3.14*u)));
           stem(last,v,(1.31-u)*.014,.013*(1.18-u),fine?5:3);
           for(let k of [-1,1])blade(v,a+k*1.25+u,.122*(1.3-.68*u),.068,.022*(far?2.65:1),.041,leaf,fine?4:2);
           last=v;
         }
         if(!far&&large)organ(last,a,.018,.062,.019,orchid,3);
       }
     }
   }else if(p.id<0){
     const geo=new T.IcosahedronGeometry(1,fine?renderTier.level>1?4:2:1),a=geo.attributes.position;
     const rough=f.titan?.038:.068+.042*(-p.id);
     for(let i=0;i<a.count;i++){
       const v=V3().fromBufferAttribute(a,i);
       v.multiplyScalar(.94+rough*Math.sin((3-p.id)*v.x+4*v.z+phase)*Math.cos(3*v.y+phase));
       if(p.id===-3&&!f.titan)v.y=Math.min(.52,v.y);
       v.y=v.y*(f.titan?.47:.54-.11*p.id)+.21;
       indices.push(vertex(v,leaf,0,v.x,v.z));
     }
     geo.dispose();
   }else if(p.layer===0||shape==='rush'){
     const grass=['rush','rye','fescue'].includes(shape);
     const count=fine?p.branches:far?6:Math.ceil(.69*p.branches);
     for(let i=0;i<count;i++){
       const a=angle(i),reach=r*(.25+.84*rng()),lift=.32+.68*rng();
       const root=radial(a,(grass?1.08:.56)*Math.sqrt(rng()),-.082);
       const span=grass?.034:shape==='clover'?.13:.052;
       blade(root,a,reach,lift,span*(fine?1:far?2.45:1.55),reach*.47,leaf,fine?5:far?1:2,grass);
       if(shape==='bracken'&&fine){
         for(let j=1;j<=6;j++){
           const t=j/7,base=root.clone().add(radial(a+.18*t,reach*t,lift*t+reach*.47*Math.sin(Math.PI*t)));
           for(const sign of [-1,1])blade(base,a+sign*1.12,.18*(1-.63*t),.046,.023,.025,leaf,2);
         }
       }
       if(shape==='aster'&&fine&&i<3){
         const flower=root.clone().add(radial(a+.18,reach,lift));
         for(let j=0;j<7;j++)blade(flower,j*.898,.052,.02,.018,.017,new T.Color(0xffcf63),2);
       }
     }
   }else{
     const pine=p.family==='boreal',shrub=p.layer===1;
     const joints=fine?10:far?2:5;
     const radius=shrub?.025:pine?.014:shape==='oak'?.023:.015;
     const trunk=t=>radial(phase+t,.03*t+.016*Math.sin(t*5),t-.022);
     for(let j=0;j<joints;j++){
       const t=j/joints,u=(j+1)/joints;
       stem(trunk(t),trunk(u),radius*(1.12-t),radius*(1.12-u),fine?11:far?3:6);
     }
     if(fine)for(let i=0;i<6;i++)stem(trunk(.086),radial(angle(i),radius*3,-.025),radius*.72,.004,6);
     const count=far?Math.min(10,p.branches):p.branches;
     for(let i=0;i<count;i++){
       const t=(i+.35)/count,a=angle(i);
       const base=trunk((pine?.16:shrub?.06:.32)+(pine?.79:shrub?.7:.54)*t);
       const len=r*(pine?1.14-t:.65+.33*Math.sin(t*3.14))*(.81+.34*rng());
       const elbow=base.clone().add(radial(a-.14,len*.52,pine?-.04:.081));
       const end=base.clone().add(radial(a,len,pine?-.018:.15+.055*Math.sin(i+phase)));
       if(far)stem(base,end,radius*.48,.002,3);
       else{
         stem(base,elbow,radius*.57,radius*.35,fine?6:3);
         stem(elbow,end,radius*.36,.003,fine?5:3);
       }
       const sprays=fine?(renderTier.level>1?6:4):far?1:renderTier.level>1?4:3;
       for(let j=0;j<sprays;j++){
         const az=a+2.4*j,root=far?base:elbow.clone().lerp(end,(j+.36)/sprays);
         const bud=far?end:root.clone().add(radial(az,.092+.029*Math.cos(i+j),pine?.025:.083));
         if(!far)stem(root,bud,.0047,.0019,fine?4:3);
         const leaves=fine?[6,9,13,21][renderTier.level]:far?(renderTier.level>1?8:5):renderTier.level>1?8:5;
         for(let l=0;l<leaves;l++){
           const q=(l+.32)/leaves,A=az+2.4*l;
           const node=root.clone().lerp(bud,far?.34+.66*q:q);
           const size=(.83+.17*Math.sin(13.*i+7.*l+phase))*
             (fine?(renderTier.level>1?.051:.064):far?.123:.074);
           const lift=(shape==='willow'?-.81:pine?-.48:.4+.53*Math.cos(A))*size;
           blade(node,A,size*(1.16+.38*Math.sin(i+l)),lift,size*(pine?.29:.46),size*.38,
             l%4?leaf:tip,fine?(renderTier.level>1?4:3):!far&&renderTier.level>1?3:2);
         }
       }
     }
   }
   const geo=new T.BufferGeometry();
   for(const [key,arr,m] of [['position',positions,3],['pigment',colors,3],['tissue',traits,3],['uv',uv,2]])
     geo.setAttribute(key,new T.Float32BufferAttribute(arr,m));
   geo.setIndex(indices);geo.computeVertexNormals();return geo;
 }
// Contract each connected leaf around its attachment. For bark, draw
// tapered segments toward their central axes. Adjacent LODs can grow
// together without stippling either the shadow map or the colour pass.
function pivotData(geometry){
 const {position,tissue}=geometry.attributes,a=position.array,n=position.count;
 const root=Int32Array.from({length:n},(_,i)=>i);
 function find(i){
   while(root[i]!==i){root[i]=root[root[i]];i=root[i]}
   return i;
 }
 const faces=geometry.index.array;
 for(let j=0;j<faces.length;j+=3){
   const r=find(faces[j]);
   root[find(faces[j+1])]=r;root[find(faces[j+2])]=r;
 }
 const groups=new Map(),output=new Float32Array(a.length);
 for(let i=0;i<n;i++){
   const k=find(i);
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(i);
 }
 for(const ids of groups.values()){
   const stem=tissue.getX(ids[0])<.3;
   const center=V3(),axis=V3(),q=V3();
   for(const i of ids)center.add(q.fromArray(a,i*3));
   center.divideScalar(ids.length);
   if(stem){
     // Principal axis of each woody segment.
     axis.set(.31,1,.75);
     for(let step=0;step<5;step++){
       const r=V3();
       for(const i of ids){q.fromArray(a,i*3).sub(center);r.addScaledVector(q,q.dot(axis))}
       axis.copy(r).normalize();
     }
   }
   for(const i of ids){
     const t=q.fromArray(a,i*3).sub(center).dot(axis);
     q.copy(center).addScaledVector(axis,t).toArray(output,3*i);
   }
 }
 return output;
}
function write(name,items,lods){
 const g={asset:{version:'2.0',generator:'Ceti / Arboretum'},scene:0,scenes:[],nodes:[],meshes:[],accessors:[],bufferViews:[],buffers:[],
   materials:[{doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.78}}]};
 const bin=[];let len=0;
 function add(arr,type,n,componentType,extra={}){
   const bufferView=g.bufferViews.length;
   const data=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength);
   g.bufferViews.push({buffer:0,byteOffset:len,byteLength:data.length,target:type==='SCALAR'?34963:34962});
   const pad=(4-data.length%4)%4;
   bin.push(data,Buffer.alloc(pad));len+=data.length+pad;
   return g.accessors.push({bufferView,type,count:arr.length/n,componentType,...extra})-1;
 }
 for(const item of items)for(const level of lods){
   const geo=make({seed:3217,titan:false},item,level),a=geo.attributes;
   geo.computeBoundingBox();
   const n=a.position.count,rgba=new Uint8Array(n*4),nor=new Int8Array(n*4);
   for(let j=0;j<n;j++){
     for(let k=0;k<3;k++){
       rgba[4*j+k]=Math.round(255*pgClamp(a.pigment.array[j*3+k]));
       nor[4*j+k]=Math.round(127*a.normal.array[j*3+k]);
     }
     rgba[4*j+3]=255; nor[4*j+3]=Math.round(127*a.tissue.array[j*3]);
   }
   const attrs={POSITION:add(a.position.array,'VEC3',3,5126,{min:geo.boundingBox.min.toArray(),max:geo.boundingBox.max.toArray()}),
     COLOR_0:add(rgba,'VEC4',4,5121,{normalized:true}),
     _FRAME:add(nor,'VEC4',4,5120,{normalized:true}),
     TEXCOORD_0:add(a.uv.array,'VEC2',2,5126)};
   if(item.id<0&&level===0){
     // Store each fine vertex's nearest point on the lower-resolution
     // sample set. No duplicate draws or screen-door blend on stones.
     const coarse=make({seed:3217,titan:false},item,1);
     const low=coarse.attributes.position.array,high=a.position.array;
     const target=new Float32Array(high.length),normal=new Float32Array(high.length);
     for(let i=0;i<high.length;i+=3){
       let best=Infinity,index=0;
       for(let j=0;j<low.length;j+=3){
         const d=(low[j]-high[i])**2+(low[j+1]-high[i+1])**2+(low[j+2]-high[i+2])**2;
         if(d<best){best=d;index=j}
       }
       target.set(low.subarray(index,index+3),i);
       normal.set(coarse.attributes.normal.array.subarray(index,index+3),i);
     }
     attrs._PARENT=add(target,'VEC3',3,5126);
     attrs._COARSE=add(normal,'VEC3',3,5126);
   }else if(item.id>=0)attrs._PARENT=add(pivotData(geo),'VEC3',3,5126);
   const indices=add(geo.index.array,'SCALAR',1,geo.index.array.BYTES_PER_ELEMENT===4?5125:5123);
   const id=g.nodes.length,key=item.shape+'-'+level;
   g.meshes.push({name:key,primitives:[{attributes:attrs,indices,material:0}]});
   g.nodes.push({name:key,mesh:id});g.scenes.push({name:key,nodes:[id]});
 }
 g.buffers.push({byteLength:len});
 const json=JSON.stringify(g),meta=Buffer.from(json+' '.repeat((4-Buffer.byteLength(json)%4)%4));
 const u32=(...nums)=>Buffer.from(new Uint32Array(nums).buffer);
 fs.writeFileSync('assets/models/'+name+'.glb',Buffer.concat([u32(0x46546c67,2,28+meta.length+len,meta.length,0x4e4f534a),meta,u32(len,0x004e4942),...bin]));
 console.log(name,g.meshes.length,len);
}
for(const [name,items] of [['grove',catalog],['alien',alien],['geology',stones]]){
 write(name,items,[1,2]);write(name+'-near',items,[0]);
}

renderTier.level=1;write('grove-compact',catalog,[0]);
