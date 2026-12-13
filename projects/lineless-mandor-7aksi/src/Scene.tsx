import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {NOINK} from '../vendor/templates/bridge/ink';
import {TONE, twoTone} from '../vendor/templates/bridge/shade';
import {FPS, clamp, mix, smoother, spanProgress} from './timeline';
import {createStandingActor, perform} from './linelessCast';

// Lineless 3D: mandor 7 aksi, 5 detik 9:16. Dunia kode terkunci (nol drift).
// Logika: excavator diam sebelum sinyal; mandor berhenti di luar garis tali;
// galian di dalam area bertanda; verifikasi setelah galian.
const mat = (c: string) => twoTone(new THREE.MeshLambertMaterial({color: c}));
function box(w:number,h:number,d:number,c:string,x=0,y=0,z=0,ry=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=true;m.receiveShadow=true;return m;}
function cyl(rt:number,rb:number,h:number,c:string,x=0,y=0,z=0,seg=14){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat(c));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
function beam(c:string,r:number){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,1,8),mat(c));m.castShadow=true;return m;}
const UP=new THREE.Vector3(0,1,0),DIR=new THREE.Vector3(),MID=new THREE.Vector3();
function stretch(m:THREE.Mesh,a:THREE.Vector3,b:THREE.Vector3){DIR.subVectors(b,a);const l=Math.max(.001,DIR.length());MID.addVectors(a,b).multiplyScalar(.5);m.position.copy(MID);m.scale.set(1,l,1);m.quaternion.setFromUnitVectors(UP,DIR.normalize());}

interface World{root:THREE.Group;boom:THREE.Group;stick:THREE.Group;bucket:THREE.Group;soil:THREE.Mesh;dust:THREE.Mesh[];clouds:THREE.Group[]}
const LINE_Z=0.55; // garis tali pembatas; area galian z < LINE_Z

function buildWorld():World{
  const root=new THREE.Group();
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(70,46),mat('#d8bf96'));
  ground.rotation.x=-Math.PI/2;ground.position.set(0,0,-4);ground.receiveShadow=true;root.add(ground);
  const patch=(w:number,d:number,c:string,x:number,z:number)=>{const p=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat(c));p.rotation.x=-Math.PI/2;p.position.set(x,.012,z);p.receiveShadow=true;root.add(p);};
  patch(14,9,'#cbb086',0,-1.5);patch(16,3,'#b9a583',0,5.8);patch(5,3.4,'#b99b72',1.6,-2.2);
  const dig=new THREE.Mesh(new THREE.CircleGeometry(1.05,20),mat('#8a6a48'));
  dig.rotation.x=-Math.PI/2;dig.position.set(0.55,.02,-2.0);dig.scale.set(1.25,1,.8);dig.receiveShadow=true;root.add(dig);

  const posts:[number,number][]=[[-4.6,LINE_Z],[-2.3,LINE_Z],[0,LINE_Z],[2.3,LINE_Z],[4.6,LINE_Z],[-4.6,-3.8],[4.6,-3.8]];
  for(const [x,z] of posts){
    root.add(cyl(.035,.045,.78,'#7a5a3c',x,.39,z,8));
    root.add(box(.3,.18,.03,'#f2762e',x+.16,.68,z));
  }
  const rope=(a:[number,number],b:[number,number])=>{const r=beam('#f2762e',.022);stretch(r,new THREE.Vector3(a[0],.72,a[1]),new THREE.Vector3(b[0],.72,b[1]));root.add(r);};
  rope([-4.6,LINE_Z],[4.6,LINE_Z]);rope([-4.6,LINE_Z],[-4.6,-3.8]);rope([4.6,LINE_Z],[4.6,-3.8]);rope([-4.6,-3.8],[4.6,-3.8]);

  const board=new THREE.Group();
  board.add(box(.09,1.5,.09,'#7a5a3c',-.55,.75,0));board.add(box(.09,1.5,.09,'#7a5a3c',.55,.75,0));
  board.add(box(1.5,1.0,.07,'#f4f1e8',0,1.45,0));
  board.add(box(1.34,.2,.03,'#2e6e8e',0,1.78,.05));
  for(let i=0;i<3;i++)board.add(box(1.15,.07,.03,'#9db3bd',0,1.48-i*.22,.05));
  board.position.set(2.75,0,3.3);board.scale.setScalar(.85);board.rotation.y=-.32;root.add(board);

  const cone=(x:number,z:number)=>{const g=new THREE.Group();g.add(box(.42,.06,.42,'#d95f26',0,.03,0));g.add(cyl(.05,.2,.55,'#f2762e',0,.33,0));g.add(cyl(.115,.15,.14,'#f7f3ea',0,.34,0));g.position.set(x,0,z);root.add(g);};
  cone(-3.6,3.4);cone(2.2,4.6);cone(-4.8,.9);
  const pile=(x:number,z:number,r:number,h:number,c:string)=>{const p=new THREE.Mesh(new THREE.ConeGeometry(r,h,18),mat(c));p.position.set(x,h/2,z);p.castShadow=true;p.receiveShadow=true;root.add(p);};
  pile(-5.6,-1.6,1.3,1,'#e3cf9f');pile(5.9,-.4,1.1,.85,'#b6aa96');

  for(let x=-9;x<=9;x+=1.8)root.add(box(.08,1.5,.08,'#8a8f94',x,.75,-6.2));
  root.add(box(18.4,.08,.05,'#a7adb3',0,1.42,-6.2));root.add(box(18.4,.08,.05,'#a7adb3',0,.55,-6.2));
  const bgCols=['#a8c3d4','#bcd0da','#9fb8c8','#c4d6de'];
  ([[-10,-16,4.5,8],[-5,-18,5,11],[1,-17,4,7.5],[6.5,-18,5.5,12],[11.5,-16,4.5,9]] as [number,number,number,number][]).forEach(([x,z,w,h],i)=>{
    const b=box(w,h,3.5,bgCols[i%4],x,h/2,z);b.castShadow=false;root.add(b);
    for(let wy=1.4;wy<h-.8;wy+=1.5)for(let wx=-w/2+.8;wx<w/2-.4;wx+=1.15){const win=box(.62,.8,.06,'#e8f0f2',x+wx,wy,z+1.78);win.castShadow=false;win.receiveShadow=false;root.add(win);}
  });
  const tree=(x:number,z:number,s:number)=>{const g=new THREE.Group();g.add(cyl(.09*s,.13*s,1.1*s,'#7a5a3c',0,.55*s,0,8));
    const c1=new THREE.Mesh(new THREE.SphereGeometry(.85*s,14,12),mat('#5e9464'));c1.position.y=1.65*s;c1.castShadow=true;
    const c2=new THREE.Mesh(new THREE.SphereGeometry(.6*s,14,12),mat('#6fa872'));c2.position.set(.45*s,2.15*s,.1);c2.castShadow=true;
    g.add(c1,c2);g.position.set(x,0,z);root.add(g);};
  tree(-7.4,-5,1.25);tree(7.8,-5.4,1.4);tree(-9,-1,1);tree(9.4,-2,1.1);

  const clouds:THREE.Group[]=[];
  const cloud=(x:number,y:number,z:number,s:number)=>{const g=new THREE.Group();const cm=new THREE.MeshBasicMaterial({color:'#ffffff'});
    for(const [dx,dy,r] of [[0,0,1.15],[1.05,-.12,.8],[-1.05,-.14,.75],[.35,.3,.7]] as [number,number,number][]){
      const m=new THREE.Mesh(new THREE.SphereGeometry(r,14,12),cm);m.position.set(dx,dy,0);m.scale.y=.55;m.layers.set(NOINK);g.add(m);}
    g.position.set(x,y,z);g.scale.setScalar(s);root.add(g);clouds.push(g);};
  cloud(-6.5,11,-15,1.4);cloud(5.5,12.5,-18,1.8);cloud(0,14,-22,2.1);

  const ex=new THREE.Group();const YEL='#f2b531',YELD='#d99a1f',DARK='#3c4148';
  for(const dz of[-.62,.62]){
    ex.add(box(2.5,.62,.55,DARK,0,.31,dz));
    for(let i=-2;i<=2;i++){const w=cyl(.24,.24,.58,'#565d66',i*.52,.31,dz,12);w.rotation.x=Math.PI/2;ex.add(w);}
  }
  ex.add(box(2.1,.28,1.5,YELD,0,.76,0));
  const body=new THREE.Group();body.position.y=.9;ex.add(body);
  body.add(box(2.3,.95,1.55,YEL,.25,.48,0));
  body.add(box(.7,1.15,.95,'#f4f1e8',-.55,1.05,.32));
  body.add(box(.06,.7,.75,'#7fb6c9',-.92,1.18,.32));
  body.add(box(.55,.62,.06,'#7fb6c9',-.55,1.2,.82));
  body.add(box(.5,.3,.5,DARK,.95,1.1,-.3));
  const boom=new THREE.Group();boom.position.set(-.95,.95,0);body.add(boom);
  const boomMesh=box(2.5,.42,.34,YEL,-1.15,.28,0);boomMesh.rotation.z=.24;boom.add(boomMesh);
  const stick=new THREE.Group();stick.position.set(-2.28,.82,0);boom.add(stick);
  const stickMesh=box(1.9,.3,.26,YELD,-.8,-.32,0);stickMesh.rotation.z=-.42;stick.add(stickMesh);
  const bucket=new THREE.Group();bucket.position.set(-1.62,-.78,0);stick.add(bucket);
  const bk=box(.62,.45,.78,'#6b4a2f',-.2,-.18,0);bk.rotation.z=.5;bucket.add(bk);
  for(let i=0;i<4;i++)bucket.add(box(.34,.1,.14,'#4a3826',-.68,-.5,-.36+i*.24));
  const soil=new THREE.Mesh(new THREE.SphereGeometry(.34,10,8),mat('#7a5a3c'));
  soil.position.set(-.3,.08,0);soil.scale.set(1.2,.7,1.5);soil.castShadow=true;soil.visible=false;bucket.add(soil);
  const hyd=beam('#c8ccd0',.07);stretch(hyd,new THREE.Vector3(-.4,.35,.22),new THREE.Vector3(-1.7,1.25,.22));body.add(hyd);
  ex.position.set(2.55,0,-2.7);ex.rotation.y=.38;ex.scale.setScalar(.82);root.add(ex);

  const dust:THREE.Mesh[]=[];
  for(let i=0;i<14;i++){const d=new THREE.Mesh(new THREE.SphereGeometry(.09+(i%3)*.035,8,6),new THREE.MeshBasicMaterial({color:'#d9c49a',transparent:true,opacity:0}));
    d.layers.set(NOINK);root.add(d);dust.push(d);}
  return {root,boom,stick,bucket,soil,dust,clouds};
}

function Scene(){
  const frame=useCurrentFrame();const t=frame/FPS;
  const {scene,camera,gl,advance}=useThree();
  const ready=useMemo(()=>delayRender(`lineless mandor ${frame}`),[frame]);
  useEffect(()=>{const id=requestAnimationFrame(()=>{advance(performance.now());(gl.getContext() as WebGL2RenderingContext).finish();continueRender(ready);});
    return ()=>{cancelAnimationFrame(id);continueRender(ready);};},[ready,advance,gl]);
  const world=useMemo(buildWorld,[]);
  const hero=useMemo(()=>createStandingActor('mandor'),[]);
  const sunTarget=useMemo(()=>new THREE.Object3D(),[]);

  const cam=camera as THREE.PerspectiveCamera;
  const camP=smoother(spanProgress(t,0,5));
  cam.position.set(mix(1.2,.6,camP),mix(3.6,3.2,camP),mix(15.2,14.4,camP));
  cam.fov=46;cam.near=.1;cam.far=160;cam.lookAt(-.15,1.55,-.6);cam.updateProjectionMatrix();cam.layers.enable(NOINK);
  scene.fog=new THREE.Fog(new THREE.Color('#cfe4ee'),26,72);
  gl.setClearColor(new THREE.Color('#bfe0f0'));
  gl.shadowMap.enabled=true;gl.shadowMap.type=THREE.PCFSoftShadowMap;
  TONE.uLitCol.value.set(1.42,1.36,1.24);TONE.uShadeCol.value.set(.66,.66,.8);
  sunTarget.position.set(0,1,-1);sunTarget.updateMatrixWorld();

  const dig=smoother(spanProgress(t,3.2,4.05));
  const lift=smoother(spanProgress(t,4.05,4.55));
  world.boom.rotation.z=mix(0,-.34,dig)+mix(0,.2,lift);
  world.stick.rotation.z=mix(0,.42,dig)-mix(0,.18,lift);
  world.bucket.rotation.z=mix(0,-.85,dig)+mix(0,.35,lift);
  world.soil.visible=t>3.95;
  world.dust.forEach((d,i)=>{
    const p=spanProgress(t,3.55+i*.035,4.5);
    const a=i*2.399;
    d.position.set(.55+Math.cos(a)*p*.9,.15+p*.75,-2.0+Math.sin(a)*p*.55);
    (d.material as THREE.MeshBasicMaterial).opacity=p>0&&p<1?.55*(1-p):0;
    d.scale.setScalar(1+p*2.2);
  });
  world.clouds.forEach((c,i)=>{c.position.x=[-6.5,5.5,0][i]+Math.sin(t*.11+i*2.1)*.5;});

  const walkP=smoother(spanProgress(t,1.8,2.7));
  const px=mix(-1.85,-.95,walkP), pz=mix(3.9,1.3,walkP);
  const walking=t>=1.8&&t<2.7;
  const view=t<1.55?'front':(t<4.3?'side':'front');
  const pose=perform(t,[
    [0,{eyes:'open',brow:.4,mouth:'smile',look:.5,lookY:-.25,hand:[120,-330],hand2:[-58,-190],handKind:'point',prop2:'note',lean:.02}],
    [.7,{hand:[70,-235],lookY:.45,brow:.55,mouth:'flat',handKind:'open'},.3],
    [1.3,{nod:.6,mouth:'smile',lookY:-.1,hand:[76,-215]},.3],
    [1.8,{hand:[52,-200],hand2:[-52,-200],look:.3,lookY:-.2},.35],
    [2.7,{hand:[118,-430],handKind:'point',mouth:'open',brow:.65,look:.45,lookY:-.45,lean:-.03,amp:.25},.3],
    [3.3,{hand:[104,-360],mouth:'smile',brow:.45},.35],
    [4.3,{hand:[72,-240],lookY:.4,nod:.55,mouth:'smile',handKind:'open'},.3],
    [4.65,{hand:[96,-430],handKind:'fist',mouth:'grin',brow:.75,look:0,lookY:-.15,amp:.3},.28],
  ],{seed:5});
  hero.update(t,cam,{visible:true,pos:[px,0,pz],scale:1.28,flip:walking||view==='back',
    pose:{...pose,hat:'hardhat',view:view as 'front'|'side',
      walk:walking?.5:0,ph:walking?(t-1.8)*7.2:undefined}});

  return (<>
    <primitive object={sunTarget}/>
    <directionalLight position={[9,15,7]} target={sunTarget} intensity={2.35} color="#fff0d2" castShadow
      shadow-mapSize={[2048,2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}
      shadow-camera-near={1} shadow-camera-far={55} shadow-camera-left={-15} shadow-camera-right={15}
      shadow-camera-top={17} shadow-camera-bottom={-6}/>
    <ambientLight intensity={0.72} color="#f5ebd8"/>
    <hemisphereLight args={['#dcecf7','#8a6b48',0.4]}/>
    <primitive object={world.root}/>
    <primitive object={hero.root}/>
  </>);
}

const CAPTIONS:{t0:number;t1:number;text:string}[]=[
  {t0:.15,t1:1.75,text:'Lahan kosong. Cek rencana dulu.'},
  {t0:1.75,t1:3.2,text:'Berhenti di luar garis aman.'},
  {t0:3.2,t1:5,text:'Sinyal diberikan. Excavator menggali.'},
];
function Overlay(){
  const frame=useCurrentFrame();const t=frame/FPS;
  const cap=CAPTIONS.find(c=>t>=c.t0&&t<c.t1);
  const capIn=cap?clamp((t-cap.t0)/.3):0;const titleIn=clamp(t/.6);
  return (<AbsoluteFill style={{pointerEvents:'none',fontFamily:'Arial, Helvetica, sans-serif'}}>
    <div style={{position:'absolute',top:64,left:56,opacity:titleIn,transform:`translateY(${(1-titleIn)*-18}px)`,
      backgroundColor:'rgba(24,28,34,0.82)',color:'#fff7ea',borderRadius:16,padding:'16px 24px'}}>
      <div style={{fontSize:40,fontWeight:800,letterSpacing:1}}>MANDOR &amp; EXCAVATOR</div>
      <div style={{fontSize:29,opacity:.85,marginTop:2}}>Lineless 3D · 7 aksi</div>
    </div>
    {cap?<div style={{position:'absolute',bottom:72,left:0,right:0,display:'flex',justifyContent:'center',
      opacity:capIn,transform:`translateY(${(1-capIn)*22}px)`}}>
      <div style={{backgroundColor:'rgba(24,28,34,0.86)',color:'#fff',fontSize:52,fontWeight:700,borderRadius:20,
        padding:'22px 38px',maxWidth:920,textAlign:'center',lineHeight:1.25}}>{cap.text}</div>
    </div>:null}
  </AbsoluteFill>);
}
export const LinelessMandor:React.FC=()=>(
  <AbsoluteFill style={{backgroundColor:'#bfe0f0'}}>
    <ThreeCanvas width={1080} height={1920} shadows gl={{antialias:true,powerPreference:'high-performance',toneMapping:THREE.NoToneMapping}}>
      <Scene/>
    </ThreeCanvas>
    <Overlay/>
  </AbsoluteFill>
);
