// Props tiang pancang DI DALAM dunia Polyfork (zona konstruksi timur laut,
// excavator/scaffold/mixer/rebar Polyfork sudah ada di world.ts).
// Potongan tanah = dinding galian pendukung kecil di site, bukan diagram
// mendominasi frame. Semua gerak diatur choreo.ts dari t.
import * as THREE from 'three';
const mat=(c:string,r=0.95)=>new THREE.MeshStandardMaterial({color:c,roughness:r,flatShading:true});
export interface Props{
  group:THREE.Group; piles:THREE.Mesh[]; cap:THREE.Mesh; tower:THREE.Group;
  shallow:THREE.Group; drill:THREE.Group; auger:THREE.Mesh;
  kentledge:THREE.Group; loadArrows:THREE.Group; fricArrows:THREE.Group;
  softLayer:THREE.Mesh; labels:THREE.Sprite[];
}
function label(text:string,x:number,y:number,z:number,color:string,w=1.9){
  const c=document.createElement('canvas');c.width=640;c.height=150;
  const g=c.getContext('2d')!;g.fillStyle='rgba(255,252,240,0.95)';
  g.beginPath();g.roundRect(8,14,624,122,32);g.fill();
  g.strokeStyle=color;g.lineWidth=7;g.stroke();g.fillStyle=color;
  g.font='900 58px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(text,320,78);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,depthTest:false}));
  sp.position.set(x,y,z);sp.scale.set(w,w*0.234,1);sp.renderOrder=10;return sp;
}
function arrow(x:number,y:number,z:number,len:number,color:string,down:boolean){
  const grp=new THREE.Group();
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,len-0.4,8),mat(color,0.6));
  shaft.position.y=(len-0.4)/2;
  const head=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.45,10),mat(color,0.6));
  head.position.y=len-0.22;grp.add(shaft,head);
  grp.position.set(x,y,z);if(down)grp.rotation.z=Math.PI;
  grp.traverse(m=>{(m as THREE.Mesh).castShadow=true;});return grp;
}
export function buildProps():Props{
  const group=new THREE.Group();
  const SX=6.4,SZ=-4.1; // pusat site
  // dinding galian berlapis (lebar 3.8, tinggi 2.4, muka depan z=-3.55)
  const layers:[number,number,string][]=[[2.05,0.7,'#c9a06b'],[1.3,0.8,'#8a5a33'],[0.45,0.9,'#6d7278']];
  let softLayer:THREE.Mesh|null=null;
  for(const [cy,h,col] of layers){
    const m=new THREE.Mesh(new THREE.BoxGeometry(3.8,h,1.1),mat(col,1));
    m.position.set(SX,cy,SZ);m.castShadow=true;m.receiveShadow=true;group.add(m);
    if(!softLayer)softLayer=m;
  }
  // kerikil lapisan keras
  for(let i=0;i<26;i++){
    const s=new THREE.Mesh(new THREE.IcosahedronGeometry(0.07+((i*37)%10)/90,0),mat(i%2?'#82898f':'#5c6167',1));
    s.position.set(SX-1.7+((i*53)%34)/10,0.18+((i*29)%7)/10,SZ+0.58);group.add(s);
  }
  // tiang pancang kuning (turun saat mekanisme)
  const piles:THREE.Mesh[]=[];
  for(const xo of [-1.05,0,1.05]){
    const p=new THREE.Mesh(new THREE.CylinderGeometry(0.21,0.21,2.5,14),mat('#e8a51c',0.55));
    p.position.set(SX+xo,3.6,SZ+0.72);p.castShadow=true;group.add(p);piles.push(p);
    const tip=new THREE.Mesh(new THREE.ConeGeometry(0.21,0.4,14),mat('#c9851a',0.55));
    tip.rotation.x=Math.PI;tip.position.y=-1.45;p.add(tip);
  }
  // pile cap
  const cap=new THREE.Mesh(new THREE.BoxGeometry(3.1,0.34,1.15),mat('#b9bec2',0.9));
  cap.position.set(SX,2.62,SZ+0.72);cap.castShadow=true;cap.receiveShadow=true;group.add(cap);
  // rangka gedung mini di atas cap (tumbuh saat jawaban/pengaman)
  const tower=new THREE.Group();tower.position.set(SX,2.79,SZ+0.72);
  const colMat=mat('#d7dde2',0.7),beamMat=mat('#8fa5b5',0.7),glassMat=new THREE.MeshStandardMaterial({color:'#7fb6c9',roughness:0.25,metalness:0.1,transparent:true,opacity:0.75});
  for(let f=0;f<4;f++){
    const y=f*0.95;
    for(const xo of [-1.25,1.25])for(const zo of [-0.42,0.42]){
      const c=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.95,0.18),colMat);
      c.position.set(xo,y+0.475,zo);c.castShadow=true;tower.add(c);
    }
    const slab=new THREE.Mesh(new THREE.BoxGeometry(2.85,0.14,1.15),beamMat);
    slab.position.y=y+0.95;slab.castShadow=true;tower.add(slab);
    const glass=new THREE.Mesh(new THREE.BoxGeometry(2.5,0.78,0.9),glassMat);
    glass.position.y=y+0.48;tower.add(glass);
  }
  group.add(tower);
  // fondasi dangkal pembanding (miring+ambles 12-19 dtk)
  const shallow=new THREE.Group();shallow.position.set(3.55,0,-2.45);
  const sSlab=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.28,1.5),mat('#c4c9cd',0.9));
  sSlab.position.y=0.14;sSlab.castShadow=true;shallow.add(sSlab);
  const sCol=new THREE.Mesh(new THREE.BoxGeometry(0.55,1.7,0.55),mat('#aebfca',0.8));
  sCol.position.y=1.1;sCol.castShadow=true;shallow.add(sCol);
  const sTop=new THREE.Mesh(new THREE.BoxGeometry(1.35,0.22,1.35),mat('#8fa5b5',0.8));
  sTop.position.y=2.05;sTop.castShadow=true;shallow.add(sTop);
  group.add(shallow);
  // rig bor penyelidikan tanah
  const drill=new THREE.Group();drill.position.set(8.75,0,-3.15);
  const mast=new THREE.Mesh(new THREE.BoxGeometry(0.16,3.1,0.16),mat('#d95f26',0.6));
  mast.position.y=1.55;mast.castShadow=true;drill.add(mast);
  const dBase=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.5,0.8),mat('#5c6167',0.8));
  dBase.position.y=0.25;dBase.castShadow=true;drill.add(dBase);
  const auger=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.13,2.2,8),mat('#3f454b',0.5));
  auger.position.set(-0.35,1.6,0);auger.castShadow=true;drill.add(auger);
  group.add(drill);
  // blok kentledge uji beban di atas cap
  const kentledge=new THREE.Group();kentledge.position.set(SX,2.79,SZ+0.72);
  for(let i=0;i<3;i++){
    const b=new THREE.Mesh(new THREE.BoxGeometry(1.7-i*0.22,0.42,1.0),mat(i%2?'#7d848b':'#979ea5',0.9));
    b.position.y=0.21+i*0.44;b.castShadow=true;kentledge.add(b);
  }
  group.add(kentledge);
  // panah beban turun + gesekan naik
  const loadArrows=new THREE.Group(),fricArrows=new THREE.Group();
  for(const xo of [-1.05,0,1.05]){
    loadArrows.add(arrow(SX+xo,3.35,SZ+1.05,1.5,'#d93a2b',true));
    fricArrows.add(arrow(SX+xo+0.34,0.55,SZ+1.05,1.35,'#e8a51c',false));
  }
  group.add(loadArrows,fricArrows);
  const labels=[
    label('TANAH LEMBEK',SX-0.2,2.15,SZ+1.15,'#8a5a1e',1.45),
    label('LAPISAN KERAS',SX-0.2,0.5,SZ+1.15,'#454b51',1.45),
    label('TIANG PANCANG',SX,3.85,SZ+1.15,'#b5760d',1.5),
  ];
  labels.forEach(l=>group.add(l));
  return {group,piles,cap,tower,shallow,drill,auger,kentledge,loadArrows,fricArrows,softLayer:softLayer!,labels};
}
