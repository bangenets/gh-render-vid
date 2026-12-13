// Koreografi tiang pancang mengikuti VO. Dunia/karakter/camera Polyfork tetap;
// cerita dimainkan di zona konstruksi dunia itu.
import * as THREE from 'three';
import {SHOTS,clamp,easeOut,mix,poseWeight,shotAt,smoother,span,track} from './timeline';
import type {PoseName,World} from './world';
import type {Props} from './props';
interface PoseSpan{name:PoseName;t0:number;t1:number;wave?:boolean}
const pickPose=(t:number,spans:PoseSpan[])=>{
  let best:PoseSpan|null=null,bestK=0;
  for(const s of spans){const k=poseWeight(t,s.t0,s.t1);if(k>bestK){bestK=k;best=s;}}
  if(!best)return{name:null as PoseName|null,k:0,waveOsc:0};
  return{name:best.name as PoseName|null,k:bestK,waveOsc:best.wave?Math.sin(t*7)*0.35*Math.min(1,bestK):0};
};
const bounce=(t:number,k:number)=>Math.abs(Math.sin(t*5.2))*0.07*Math.min(1,k);
export function applyChoreo(t:number,w:World,p:Props,camera:THREE.PerspectiveCamera){
  const shot=shotAt(t),S=SHOTS[shot],u=smoother(span(t,S.t0,S.t1));
  camera.fov=S.fov;
  camera.position.set(mix(S.cam0[0],S.cam1[0],u),mix(S.cam0[1],S.cam1[1],u),mix(S.cam0[2],S.cam1[2],u));
  camera.lookAt(mix(S.look0[0],S.look1[0],u),mix(S.look0[1],S.look1[1],u),mix(S.look0[2],S.look1[2],u));
  camera.updateProjectionMatrix();
  w.waterTex.offset.x=(t*0.018)%1;
  // elemen cerita jembatan lama disembunyikan; jembatan GLB tetap bagian dunia
  w.plankSouth.visible=false;w.plankNorth.visible=false;w.cracks.visible=false;
  w.archPieces.forEach(a=>{a.group.visible=false;});
  w.deckGroup.visible=false;w.bridgeGLB.visible=true;
  w.arrows.beban.visible=false;w.arrows.tumpuanL.visible=false;w.arrows.tumpuanR.visible=false;
  w.labels.beban.visible=false;w.labels.tumpuanL.visible=false;w.labels.tumpuanR.visible=false;
  w.splash.points.visible=false;(w.splash.ring.material as THREE.MeshBasicMaterial).opacity=0;
  w.foreground.forEach((g,i)=>{g.visible=i===S.fg;});
  w.chickens.forEach((c,i)=>{c.rotation.z=Math.max(0,Math.sin(t*2.4+i*2.1))*0.12;c.position.y=Math.abs(Math.sin(t*3.1+i))*0.02;});
  w.mandor.root.visible=true;w.pekerja.root.visible=true;w.pekerja2.root.visible=t>=19;
  w.anak.root.visible=true;w.istri.root.visible=t<19||t>=46;

  // ---- props mengikuti blok VO ----
  // fondasi dangkal: tegak -> menekan -> miring ambles (12.17-19.19)
  const tilt=smoother(span(t,15.31,18.6));
  p.shallow.rotation.z=0.30*tilt;p.shallow.position.y=-0.34*tilt;
  p.shallow.visible=t<34.83;
  // rig bor: penyelidikan 19.19-22.87, auger berputar+turun
  p.drill.visible=t>=18.6&&t<29.11;
  const drillK=span(t,19.19,22.6);
  p.auger.rotation.y=t*7;p.auger.position.y=1.9-0.75*smoother(drillK);
  // tiang: ditanam 22.87-26.15, ujung berhenti di lapisan keras
  p.piles.forEach((pile,i)=>{
    const k=smoother(span(t,22.87+i*0.55,25.6+i*0.55));
    pile.visible=t>=22.5;pile.position.y=mix(3.75,1.72,k);
  });
  p.cap.visible=t>=26.15;
  p.cap.position.y=mix(3.6,2.62,smoother(span(t,26.15,27.4)));
  // panah beban 29.11-30.83, gesekan 30.83-34.83
  const loadK=easeOut(span(t,29.11,30.2)),fricK=easeOut(span(t,30.83,32.2));
  p.loadArrows.visible=loadK>0.01&&t<39.93;p.loadArrows.scale.setScalar(Math.max(0.001,loadK));
  p.fricArrows.visible=fricK>0.01&&t<39.93;p.fricArrows.scale.setScalar(Math.max(0.001,fricK));
  // rangka gedung tumbuh jawaban->penutup (bukan saat kentledge)
  const towerK=smoother(span(t,34.83,42.5));
  p.tower.visible=t>=34.83&&!(t>=39.93&&t<46.11);
  p.tower.scale.y=Math.max(0.02,towerK);
  // kentledge uji beban pengaman 39.93-46.11
  p.kentledge.visible=t>=39.93&&t<46.11;
  p.kentledge.position.y=mix(4.6,2.79,smoother(span(t,39.93,41.6)));
  // label pendukung hanya shot mekanisme/jawaban
  p.labels[0].visible=t>=4.31&&t<19.19;
  p.labels[1].visible=t>=26.15&&t<46.11;
  p.labels[2].visible=t>=22.87&&t<34.83;

  // excavator bekerja saat mekanisme
  const ex=w.excavator,dig=span(t,19.19,29.11);
  const digCycle=dig>0&&dig<1?Math.sin(dig*Math.PI*7):0;
  const exMove=smoother(span(t,19.19,21));
  ex.wrap.position.set(-1.5*exMove,0,-0.7*exMove);ex.wrap.rotation.y=0.08*exMove;
  if(ex.turntable)ex.turntable.rotation.y=-0.3*smoother(span(t,19.19,20.2))+0.1*digCycle;
  if(ex.boom)ex.boom.rotation.x=0.15*digCycle;
  if(ex.dipper)ex.dipper.rotation.x=-0.2*digCycle;
  if(ex.bucket)ex.bucket.rotation.x=0.28*Math.sin(dig*Math.PI*7+1.2);

  // ---- aktor ----
  { // mandor: jalan masuk, menunjuk site, sinyal, cheer penutup
    const x=track(t,[[0,-2.15],[3,0.7],[12.17,0.8],[19.19,0.6],[29.11,1.2],[39.93,1.2],[46.11,-1.15],[53,-1.15]]);
    const z=track(t,[[0,5.5],[3,4.2],[19.19,4.25],[29.11,4.35],[46.11,4.0],[53,4.0]]);
    const ry=track(t,[[0,0.9],[3,0.55],[19.19,0.75],[29.11,1.15],[46.11,0.35],[53,0.35]]);
    const walkW=clamp(span(t,0,0.25)*(1-span(t,2.4,2.9)));
    const pose=pickPose(t,[
      {name:'point',t0:1.85,t1:12.0},{name:'signal',t0:12.3,t1:18.9,wave:true},
      {name:'signal',t0:19.3,t1:22.7,wave:true},{name:'point',t0:22.95,t1:34.6},
      {name:'point',t0:35,t1:39.7},{name:'signal',t0:40,t1:45.9,wave:true},
      {name:'cheer',t0:46.3,t1:53}]);
    w.mandor.setState({x,z,ry,walkW,y:bounce(t,pose.name==='cheer'?pose.k:0),
      phase:t<3?t*1.05:t*0.45,pose:pose.name,poseK:pose.k,waveOsc:pose.waveOsc});
  }
  { // pekerja 1 di site
    const x=track(t,[[0,5.9],[19.19,4.6],[29.11,4.7],[46.11,1.4],[53,1.4]]);
    const z=track(t,[[0,-0.9],[19.19,-2.5],[46.11,3.9],[53,3.9]]);
    const pose=pickPose(t,[{name:'carry',t0:19.3,t1:29},{name:'point',t0:29.2,t1:39.7},
      {name:'carry',t0:40,t1:45.9},{name:'cheer',t0:46.3,t1:53}]);
    w.pekerja.setState({x,z,ry:t<46?-0.7:-0.45,walkW:0,y:bounce(t,pose.name==='cheer'?pose.k:0),
      phase:t*0.45+0.7,pose:pose.name,poseK:pose.k,waveOsc:pose.waveOsc});
  }
  { // pekerja 2 sisi lain site
    const pose=pickPose(t,[{name:'carry',t0:19.3,t1:34.6},{name:'cheer',t0:46.3,t1:53}]);
    w.pekerja2.setState({x:t<46?8.3:2.15,z:t<46?-2.35:4.1,ry:t<46?-2.2:-0.6,walkW:0,
      y:bounce(t,pose.name==='cheer'?pose.k:0),phase:t*0.45+1.9,pose:pose.name,poseK:pose.k,waveOsc:pose.waveOsc});
  }
  { // anak di jembatan dunia, cheer penutup
    const pose=pickPose(t,[{name:'wave',t0:0.3,t1:4.1,wave:true},{name:'cheer',t0:46.3,t1:53}]);
    w.anak.setState({x:0.05,y:1.06+bounce(t,pose.name==='cheer'?pose.k:0),z:0.1,ry:0.4,walkW:0,
      phase:t*0.5,pose:pose.name,poseK:pose.k,waveOsc:pose.waveOsc});
  }
  { // istri kampung, wave pembuka+penutup
    const pose=pickPose(t,[{name:'wave',t0:0.6,t1:4.1,wave:true},{name:'wave',t0:46.3,t1:53,wave:true}]);
    w.istri.setState({x:t<46?-3.45:-2.35,z:t<46?-3.35:3.8,y:bounce(t,pose.k*0.6),ry:0.4,walkW:0,
      phase:t*0.45+1.1,pose:pose.name,poseK:pose.k,waveOsc:pose.waveOsc});
  }
}
