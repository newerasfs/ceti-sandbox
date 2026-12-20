/* js/state.js - Shared mutable state: geometry, body list, flags, camera state, time uniform
 * Defines: SPH, B, TL, ZERO, SR, sel, fol, nd, paused, speed, trOn, thr, FR, cn, fc, vm, brush, sl, shd, yaw, pit, cam, TU, NV, GS
 * Needs:   core.js
 * (classic script: top-level const/let/function are shared globals across all js/*.js)
 */
const SPH=new T.SphereGeometry(1,128,96),B=[],TL=120,ZERO=V3();
let SR=[],sel=null,fol=null,nd=0,paused=false,speed=1,trOn=true,thr=false,FR=1,cn=0,fc=0,vm='free',brush=-1,sl=V3(0,1,0),shd=V3(1,0,0),yaw=0,pit=.15;
const cam={th:.7,ph:1.15,d:10,dg:10,t:V3(),o:V3(),f:null};
const TU={value:0};
let NV=null,GS=[];

const orbitTrailIndex=Uint16Array.from({length:2*TL},(_,i)=>i%TL);
