import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {NOINK} from '../vendor/templates/bridge/ink';
import {TONE, twoTone} from '../vendor/templates/bridge/shade';
import {FPS, clamp, mix, smoother, spanProgress} from './timeline';
import {createStandingActor, perform} from './linelessCast';

// Lineless 3D sederhana: SATU aksi utama (excavator menggali setelah sinyal).
// Mengikuti konsep video pertama yang bersih: elemen sedikit, still QC ketat,
// checklist anti-bug wajib lolos. Logika: mandor di luar garis tali (zona
// aman), excavator diam sebelum sinyal, galian di dalam area bertanda.
const mat = (c: string) => twoTone(new THREE.MeshLambertMaterial({color: c}));
function box(w:number,h:number,d:number,c:string,x=0,y=0,z=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(c));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
function cyl(rt:number,rb:number,h:number,c:string,x=0,y=0,z=0,seg=14){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat(c));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
function beam(c:string,r:number){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,1,8),mat(c));m.castShadow=true;return m;}
const UP=new THREE.Vector3(0,1,0),DIR=new THREE.Vector3(),MID=new THREE.Vector3();
function stretch(m:THREE.Mesh,a:THREE.Vector3,b:THREE.Vector3){DIR.subVectors(b,a);const l=Math.max(.001,DIR.length());MID.addVectors(a,b).multiplyScalar(.5);m.position.copy(MID);m.scale.set(1,l,1);m.quaternion.setFromUnitVectors(UP,DIR.normalize());}
// Segmen mesin: kotak dari pivot (0,0) memanjang ke -x sepanjang len.
// Joint berikutnya ditaruh tepat di (-len,0) -> pivot bersama, tidak melambung.
function segment(len:number,h:number,d:number,c:string){
  const m=box(len,h,d,c,-len/2,0,0);return m;
}
function pin(r:number,d:number,c:string){const m=cyl(r,r,d,c,0,0,0,12);m.rotation.x=Math.PI/2;return m;}

interface World{root:THREE.Group;boom:THREE.Group;stick:THREE.Group;bucket:THREE.Group;soil:THREE.Mesh;dust:THREE.Mesh[]}
const LINE_Z=0.9; // garis tali; area galian z < LINE_Z, mandor z > LINE_Z

function buildWorld():World{
  const root=new THREE.Group();
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(60,40),mat('#d8bf96'));
  ground.rotation.x=-Math.PI/2;ground.position.set(0,0,-3);ground.receiveShadow=true;root.add(ground);
  const patch=(w:number,d:number,c:string,x:number,z:number)=>{const p=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat(c));p.rotation.x=-Math.PI/2;p.position.set(x,.012,z);p.receiveShadow=true;root.add(p);};
  patch(11,7,'#cbb086',0,-1.2);patch(12,2.6,'#b9a583',0,4.4);
  const dig=new THREE.Mesh(new THREE.CircleGeometry(.95,20),mat('#8a6a48'));
  dig.rotation.x=-Math.PI/2;dig.position.set(0.35,.02,-1.7);dig.scale.set(1.25,1,.8);dig.receiveShadow=true;root.add(dig);

  // Garis tali patok oranye (pembatas zona aman)
  const posts:[number,number][]=[[-3.9,LINE_Z],[-1.95,LINE_Z],[0,LINE_Z],[1.95,LINE_Z],[3.9,LINE_Z],[-3.9,-3.6],[3.9,-3.6]];
  for(const [x,z] of posts){
    root.add(cyl(.035,.045,.78,'#7a5a3c',x,.39,z,8));
    root.add(box(.3,.18,.03,'#f2762e',x+.16,.68,z));
  }
  const rope=(a:[number,number],b:[number,number])=>{const r=beam('#f2762e',.022);stretch(r,new THREE.Vector3(a[0],.72,a[1]),new THREE.Vector3(b[0],.72,b[1]));root.add(r);};
  rope([-3.9,LINE_Z],[3.9,LINE_Z]);rope([-3.9,LINE_Z],[-3.9,-3.6]);rope([3.9,LINE_Z],[3.9,-3.6]);rope([-3.9,-3.6],[3.9,-3.6]);

  // Pagar jauh + skyline kecil (latar <=35% tinggi frame)
  for(let x=-8;x<=8;x+=1.8)root.add(box(.08,1.3,.08,'#8a8f94',x,.65,-5.6));
  root.add(box(16.4,.07,.05,'#a7adb3',0,1.22,-5.6));root.add(box(16.4,.07,.05,'#a7adb3',0,.45,-5.6));
  const bgCols=['#a8c3d4','#bcd0da','#9fb8c8','#c4d6de'];
  ([[-8.5,-17,4,4.6],[-3.5,-19,4.5,6],[2,-18,3.6,4.2],[7,-19,4.5,5.4]] as [number,number,number,number][]).forEach(([x,z,w,h],i)=>{
    const b=box(w,h,3,bgCols[i%4],x,h/2,z);b.castShadow=false;root.add(b);
  });
  const cloud=(x:number,y:number,z:number,s:number)=>{const g=new THREE.Group();const cm=new THREE.MeshBasicMaterial({color:'#ffffff'});
    for(const [dx,dy,r] of [[0,0,1.1],[1,-.12,.75],[-1,-.14,.7],[.3,.28,.65]] as [number,number,number][]){
      const m=new THREE.Mesh(new THREE.SphereGeometry(r,14,12),cm);m.position.set(dx,dy,0);m.scale.y=.55;m.layers.set(NOINK);g.add(m);}
    g.position.set(x,y,z);g.scale.setScalar(s);root.add(g);};
  cloud(-5.5,9.5,-16,1.3);cloud(5,10.5,-18,1.6);

  // Excavator prosedural, engsel pivot bersama
  const ex=new THREE.Group();const YEL='#f2b531',YELD='#d99a1f',DARK='#3c4148';
  for(const dz of[-.58,.58]){
    ex.add(box(2.4,.58,.52,DARK,0,.29,dz));
    for(let i=-2;i<=2;i++){const w=cyl(.22,.22,.55,'#565d66',i*.5,.29,dz,12);w.rotation.x=Math.PI/2;ex.add(w);}
  }
  ex.add(box(2.0,.26,1.42,YELD,0,.71,0));
  const body=new THREE.Group();body.position.y=.84;ex.add(body);
  body.add(box(2.2,.92,1.5,YEL,.25,.46,0));
  body.add(box(.68,1.1,.92,'#f4f1e8',-.5,1.0,.3));
  body.add(box(.06,.66,.72,'#7fb6c9',-.86,1.13,.3));
  body.add(box(.52,.58,.06,'#7fb6c9',-.5,1.15,.78));
  body.add(box(.48,.28,.48,DARK,.92,1.06,-.3));
  // Boom: pivot di (-.9,.95), panjang 2.3 ke -x
  const boom=new THREE.Group();boom.position.set(-.9,.95,0);body.add(boom);
  boom.add(segment(1.75,.4,.32,YEL));boom.add(pin(.17,.42,DARK));
  const hyd=beam('#c8ccd0',.06);stretch(hyd,new THREE.Vector3(-.35,.2,.2),new THREE.Vector3(-1.55,.75,.2));body.add(hyd);
  // Stick: pivot tepat di ujung boom (-2.3,0), panjang 1.85
  const stick=new THREE.Group();stick.position.set(-1.75,0,0);boom.add(stick);
  stick.add(segment(1.35,.28,.24,YELD));stick.add(pin(.14,.36,DARK));
  // Bucket: pivot tepat di ujung stick (-1.85,0), badan bucket menempel pivot
  const bucket=new THREE.Group();bucket.position.set(-1.35,0,0);stick.add(bucket);
  bucket.add(pin(.12,.8,DARK));
  const bk=box(.66,.5,.8,'#6b4a2f',-.24,-.2,0);bk.rotation.z=.45;bucket.add(bk);
  const lip=box(.5,.12,.8,'#54381f',-.55,-.42,0);lip.rotation.z=.45;bucket.add(lip);
  for(let i=0;i<4;i++)bucket.add(box(.3,.09,.13,'#4a3826',-.78,-.55,-.33+i*.22));
  const soil=new THREE.Mesh(new THREE.SphereGeometry(.33,10,8),mat('#7a5a3c'));
  soil.position.set(-.32,.05,0);soil.scale.set(1.2,.7,1.5);soil.castShadow=true;soil.visible=false;bucket.add(soil);
  ex.position.set(2.25,0,-2.3);ex.rotation.y=.3;ex.scale.setScalar(.82);root.add(ex);

  const dust:THREE.Mesh[]=[];
  for(let i=0;i<12;i++){const d=new THREE.Mesh(new THREE.SphereGeometry(.08+(i%3)*.03,8,6),new THREE.MeshBasicMaterial({color:'#d9c49a',transparent:true,opacity:0}));
    d.layers.set(NOINK);root.add(d);dust.push(d);}
  return {root,boom,stick,bucket,soil,dust};
}

function Scene(){
  const frame=useCurrentFrame();const t=frame/FPS;
  const {scene,camera,gl,advance}=useThree();
  const ready=useMemo(()=>delayRender(`lineless sederhana ${frame}`),[frame]);
  useEffect(()=>{const id=requestAnimationFrame(()=>{advance(performance.now());(gl.getContext() as WebGL2RenderingContext).finish();continueRender(ready);});
    return ()=>{cancelAnimationFrame(id);continueRender(ready);};},[ready,advance,gl]);
  const world=useMemo(buildWorld,[]);
  const hero=useMemo(()=>createStandingActor('mandor'),[]);
  const sunTarget=useMemo(()=>new THREE.Object3D(),[]);

  const cam=camera as THREE.PerspectiveCamera;
  cam.position.set(0.4,3.0,14.6);
  cam.fov=46;cam.near=.1;cam.far=160;cam.lookAt(0.1,1.55,-0.6);cam.updateProjectionMatrix();cam.layers.enable(NOINK);
  scene.fog=new THREE.Fog(new THREE.Color('#cfe4ee'),26,72);
  gl.setClearColor(new THREE.Color('#bfe0f0'));
  gl.shadowMap.enabled=true;gl.shadowMap.type=THREE.PCFSoftShadowMap;
  TONE.uLitCol.value.set(1.42,1.36,1.24);TONE.uShadeCol.value.set(.66,.66,.8);
  sunTarget.position.set(0,1,-1);sunTarget.updateMatrixWorld();

  // Excavator: diam total sebelum sinyal selesai (1.5 dtk).
  const dig=smoother(spanProgress(t,1.6,3.4));
  const curl=smoother(spanProgress(t,3.0,4.0));
  const lift=smoother(spanProgress(t,4.0,4.8));
  world.boom.rotation.z=mix(-.45,-.08,dig)-mix(0,.27,lift);
  world.stick.rotation.z=mix(.85,1.18,dig)-mix(0,.28,lift);
  world.bucket.rotation.z=mix(-.3,.35,dig)-mix(0,.9,curl);
  world.soil.visible=t>3.7;
  world.dust.forEach((d,i)=>{
    const p=spanProgress(t,3.1+i*.04,4.3);
    const a=i*2.399;
    d.position.set(0.35+Math.cos(a)*p*.85,.12+p*.7,-1.7+Math.sin(a)*p*.5);
    (d.material as THREE.MeshBasicMaterial).opacity=p>0&&p<1?.5*(1-p):0;
    d.scale.setScalar(1+p*2);
  });

  // Mandor diam di luar garis tali, tiga perempat menghadap excavator+kamera.
  const pose=perform(t,[
    [0,{eyes:'open',brow:.5,mouth:'smile',look:.55,lookY:-.3,hand:[58,-240],hand2:[-58,-195],handKind:'open',prop2:'note',lean:.02}],
    [.45,{hand:[122,-425],handKind:'point',mouth:'open',brow:.7,look:.6,lookY:-.45,lean:-.03,amp:.25},.45],
    [1.5,{hand:[112,-370],mouth:'smile',brow:.5},.4],
    [2.6,{hand:[70,-255],handKind:'open',lookY:-.2,nod:.3},.5],
    [4.5,{hand:[72,-250],look:.2,lookY:-.1,nod:.6,mouth:'smile'},.4],
    [5.0,{hand:[98,-435],handKind:'fist',mouth:'grin',brow:.75,look:0,lookY:-.12,amp:.3},.4],
  ],{seed:5});
  hero.update(t,cam,{visible:true,pos:[-1.45,0,2.6],scale:1.74,flip:false,
    pose:{...pose,hat:'hardhat',view:'front' as const,walk:0}});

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
  {t0:.15,t1:1.6,text:'Sinyal dulu. Mesin menunggu.'},
  {t0:1.6,t1:4.5,text:'Excavator menggali di dalam garis.'},
  {t0:4.5,t1:6,text:'Galian beres. Kerja aman.'},
];
function Overlay(){
  const frame=useCurrentFrame();const t=frame/FPS;
  const cap=CAPTIONS.find(c=>t>=c.t0&&t<c.t1);
  const capIn=cap?clamp((t-cap.t0)/.3):0;const titleIn=clamp(t/.6);
  return (<AbsoluteFill style={{pointerEvents:'none',fontFamily:'Arial, Helvetica, sans-serif'}}>
    <div style={{position:'absolute',top:64,left:56,opacity:titleIn,transform:`translateY(${(1-titleIn)*-18}px)`,
      backgroundColor:'rgba(24,28,34,0.82)',color:'#fff7ea',borderRadius:16,padding:'16px 24px'}}>
      <div style={{fontSize:40,fontWeight:800,letterSpacing:1}}>MANDOR &amp; EXCAVATOR</div>
      <div style={{fontSize:29,opacity:.85,marginTop:2}}>Lineless 3D · satu aksi</div>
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
