import * as THREE from 'three';
import {NOINK} from '../vendor/templates/bridge/ink';
import type {Style2Pose, LinelessActor} from './linelessCast';

// Chibi actor: kepala besar ±40% tinggi tokoh, badan kecil, mata besar,
// pipi, ekspresi terbaca HP. Digambar canvas 2D, hidup di dunia 3D v2.
// Pose memakai bahasa yang sama dengan rig lineless (perform()).
export type ChibiKind = 'mandor' | 'istri' | 'anak';

const LOOK: Record<ChibiKind, any> = {
  mandor: {skin:'#c98a5e',skinSh:'#a56c44',hair:'#241d18',top:'#f2762e',topSh:'#c8551d',sleeve:'#37503c',pants:'#3a4452',shoe:'#2c2622',helmet:true,glasses:true,clipboard:true},
  istri: {skin:'#d99a6c',skinSh:'#b87a4e',hair:'#241a16',top:'#c94f6d',topSh:'#a83a54',sleeve:'#c94f6d',pants:'#5a4a7a',shoe:'#6b4630',longHair:true},
  anak: {skin:'#d99a6c',skinSh:'#b87a4e',hair:'#241a16',top:'#f2b134',topSh:'#d18f1d',sleeve:'#f2b134',pants:'#3f7d5a',shoe:'#7a4a2c',tuft:true},
};

function shadowTex(): THREE.CanvasTexture {
  const cv=document.createElement('canvas'); cv.width=cv.height=128;
  const c=cv.getContext('2d')!;
  const g=c.createRadialGradient(64,64,6,64,64,60);
  g.addColorStop(0,'rgba(20,18,26,0.48)'); g.addColorStop(0.55,'rgba(20,18,26,0.20)'); g.addColorStop(1,'rgba(20,18,26,0)');
  c.fillStyle=g; c.fillRect(0,0,128,128);
  const t=new THREE.CanvasTexture(cv); t.colorSpace=THREE.SRGBColorSpace; return t;
}
let _sh: THREE.CanvasTexture|null=null;

export function createChibiActor(kind: ChibiKind): LinelessActor {
  const CW=1024, CH=1152, FOOT_X=512, FOOT_Y=1060;
  const METER=1.76/900; // tokoh chibi 900px canvas = 1.76m pada skala 1
  const canvas=document.createElement('canvas'); canvas.width=CW; canvas.height=CH;
  const ctx=canvas.getContext('2d')!;
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=8;
  const mat=new THREE.MeshLambertMaterial({map:tex,emissive:new THREE.Color('#fffcf7'),emissiveMap:tex,emissiveIntensity:0.32,transparent:false,alphaTest:0.18,side:THREE.DoubleSide});
  const card=new THREE.Mesh(new THREE.PlaneGeometry(CW*METER,CH*METER),mat);
  card.position.y=(FOOT_Y-CH/2)*METER; card.castShadow=true; card.layers.set(NOINK);
  card.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:tex,alphaTest:0.22});
  if(!_sh)_sh=shadowTex();
  const shadowMat=new THREE.MeshBasicMaterial({map:_sh,transparent:true,opacity:0.42,depthWrite:false});
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(0.84,0.52),shadowMat);
  contact.rotation.x=-Math.PI/2; contact.position.y=0.012; contact.layers.set(NOINK);
  const root=new THREE.Group(); root.add(card,contact);

  const draw=(t:number,pose:Style2Pose)=>{
    const L=LOOK[kind];
    const c=ctx;
    c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,CW,CH);
    c.lineCap='round'; c.lineJoin='round';
    const amp=(pose as any).amp??0.4;
    const breathe=Math.sin(t*2.6)*4*amp;
    const bob=Math.abs(Math.sin(t*7))*(pose.walk?10:2)*amp;
    const squash=pose.squash??0;
    const shiver=(pose.shiver??0)*Math.sin(t*46)*5;
    const cx=FOOT_X+shiver+(pose.lean??0)*70;
    const footY=FOOT_Y-bob;
    const H=900*(1-squash*0.55);           // tinggi tokoh
    const headR=H*0.205;                    // diameter kepala ±41% tinggi
    const hipY=footY-H*0.34;
    const shoulderY=footY-H*0.58+breathe;
    const headCY=shoulderY-headR*0.82+(pose.nod?Math.sin(t*7)*6*(pose.nod):0);
    const tilt=(pose.tilt??0)+(pose.lean??0)*0.35;
    const walk=pose.walk??0;
    const swing=Math.sin(t*10.5)*walk;
    const handPt=(h?:[number,number],def:[number,number]=[90,-300]):[number,number]=>{
      const [hx,hy]=h??def;
      return [cx+hx*1.55, footY+hy*1.5+breathe];
    };
    const handR=handPt(pose.hand,[95,-300]);
    const handL=handPt(pose.hand2,[-95,-300]);

    const limb=(x0:number,y0:number,x1:number,y1:number,w:number,col:string,bend=0.22)=>{
      const mx=(x0+x1)/2+(y1-y0)*bend*0.35, my=(y0+y1)/2+Math.abs(x1-x0)*bend*0.28+14;
      c.strokeStyle=col; c.lineWidth=w; c.beginPath(); c.moveTo(x0,y0); c.quadraticCurveTo(mx,my,x1,y1); c.stroke();
    };
    const ellipse=(x:number,y:number,rx:number,ry:number,col:string,rot=0)=>{
      c.fillStyle=col; c.beginPath(); c.ellipse(x,y,rx,ry,rot,0,7); c.fill();
    };

    // Rambut panjang istri di belakang badan
    if(L.longHair){
      ellipse(cx,headCY+headR*0.75,headR*1.02,headR*1.35,L.hair);
      ellipse(cx-headR*0.72,shoulderY+70,42,120,L.hair,0.12);
      ellipse(cx+headR*0.72,shoulderY+70,42,120,L.hair,-0.12);
    }
    // Kaki pendek chibi + sepatu besar
    const legSpread=58;
    const footL:[number,number]=[cx-legSpread+swing*85,footY-Math.max(0,-swing)*46];
    const footR:[number,number]=[cx+legSpread-swing*85,footY-Math.max(0,swing)*46];
    limb(cx-42,hipY,footL[0],footL[1]-24,64,L.pants,0.1);
    limb(cx+42,hipY,footR[0],footR[1]-24,64,L.pants,-0.1);
    ellipse(footL[0]+8,footL[1]-14,56,27,L.shoe);
    ellipse(footR[0]+8,footR[1]-14,56,27,L.shoe);
    ellipse(footL[0]+8,footL[1]-4,56,10,'#f3ead8');
    ellipse(footR[0]+8,footR[1]-4,56,10,'#f3ead8');

    // Lengan belakang (kiri) + clipboard mandor
    limb(cx-92,shoulderY+26,handL[0],handL[1],56,L.sleeve,0.3);
    if(L.clipboard){
      c.save(); c.translate(handL[0]-8,handL[1]+34); c.rotate(0.16+Math.sin(t*3)*0.03);
      c.fillStyle='#8a6239'; c.beginPath(); c.roundRect(-62,-86,124,172,14); c.fill();
      c.fillStyle='#f7efdb'; c.beginPath(); c.roundRect(-50,-70,100,140,8); c.fill();
      c.fillStyle='#b9c4c9'; c.beginPath(); c.roundRect(-26,-96,52,26,8); c.fill();
      c.strokeStyle='#7d8a90'; c.lineWidth=5;
      for(let i=0;i<4;i++){c.beginPath();c.moveTo(-34,-38+i*30);c.lineTo(34,-38+i*30);c.stroke();}
      c.strokeStyle='#2e9e5b'; c.lineWidth=8; c.beginPath(); c.moveTo(-30,44); c.lineTo(-10,64); c.lineTo(34,20); c.stroke();
      c.restore();
    }
    ellipse(handL[0],handL[1],34,32,L.skin);

    // Badan kecil membulat
    c.fillStyle=L.top;
    c.beginPath();
    c.moveTo(cx-108,hipY+16);
    c.quadraticCurveTo(cx-122,shoulderY-6,cx-58,shoulderY-30);
    c.lineTo(cx+58,shoulderY-30);
    c.quadraticCurveTo(cx+122,shoulderY-6,cx+108,hipY+16);
    c.quadraticCurveTo(cx,hipY+52,cx-108,hipY+16);
    c.fill();
    c.fillStyle=L.topSh;
    c.beginPath(); c.ellipse(cx+58,(shoulderY+hipY)/2,52,(hipY-shoulderY)/2+8,0,-1.2,1.35); c.fill();
    if(kind==='mandor'){
      // rompi oranye: panel + strip reflektif
      c.fillStyle='#37503c'; c.beginPath(); c.roundRect(cx-30,shoulderY-28,60,hipY-shoulderY+44,16); c.fill();
      c.fillStyle='#e8edf0';
      c.fillRect(cx-104,shoulderY+66,208,20);
      c.fillRect(cx-98,hipY-34,196,18);
      c.fillStyle='#f7c948'; c.fillRect(cx-104,shoulderY+86,208,7);
    } else if(kind==='istri'){
      c.fillStyle='#f7ead9'; c.beginPath(); c.ellipse(cx,shoulderY+34,44,40,0,0,7); c.fill();
      c.fillStyle='#ffd23f'; ellipse(cx,shoulderY+72,13,13,'#ffd23f');
    } else {
      ellipse(cx,shoulderY+86,42,36,'#fff3d6');
      ellipse(cx-16,shoulderY+78,8,8,'#37503c'); ellipse(cx+16,shoulderY+78,8,8,'#37503c');
      c.strokeStyle='#37503c'; c.lineWidth=6; c.beginPath(); c.arc(cx,shoulderY+88,20,0.25,Math.PI-0.25); c.stroke();
    }
    // sabuk
    c.fillStyle='#4a3828'; c.fillRect(cx-100,hipY-2,200,20);

    // Lengan depan (kanan)
    limb(cx+92,shoulderY+26,handR[0],handR[1],56,L.sleeve,-0.3);
    ellipse(handR[0],handR[1],35,33,L.skin);
    // jari sederhana saat menunjuk/jempol
    const kindR=pose.handKind;
    if(kindR==='point'||kindR==='beckon'){
      c.strokeStyle=L.skin; c.lineWidth=17; c.beginPath();
      c.moveTo(handR[0]+14,handR[1]-12); c.lineTo(handR[0]+52,handR[1]-40); c.stroke();
    } else if(kindR==='fist'){
      c.strokeStyle=L.skinSh; c.lineWidth=6;
      c.beginPath(); c.arc(handR[0],handR[1]-4,20,0.4,2.6); c.stroke();
    }

    // ===== KEPALA BESAR =====
    c.save(); c.translate(cx,headCY); c.rotate(tilt);
    ellipse(-headR*0.97,headR*0.08,30,38,L.skin);
    ellipse(headR*0.97,headR*0.08,30,38,L.skin);
    ellipse(0,0,headR,headR*0.94,L.skin);
    c.globalAlpha=0.35; ellipse(headR*0.55,headR*0.35,headR*0.42,headR*0.5,L.skinSh); c.globalAlpha=1;
    // pipi
    const blush=0.35+(pose.blush??0)*0.5;
    c.globalAlpha=blush;
    ellipse(-headR*0.58,headR*0.34,34,20,'#f49a8a');
    ellipse(headR*0.58,headR*0.34,34,20,'#f49a8a');
    c.globalAlpha=1;

    // rambut / helm
    if(L.helmet){
      const lift=(pose.hatLift??0)*2.2;
      c.save(); c.translate(0,-lift); c.rotate(Math.sin(t*9)*0.02*(1+ (pose.shockLines??0)*3));
      c.fillStyle='#f2c531'; c.beginPath(); c.arc(0,-headR*0.18,headR*1.04,Math.PI,0); c.fill();
      c.fillStyle='#ffd94d'; c.beginPath(); c.ellipse(-headR*0.34,-headR*0.62,headR*0.42,headR*0.24,-0.5,0,7); c.fill();
      c.fillStyle='#c79a1d'; c.beginPath(); c.roundRect(-headR*1.16,-headR*0.24,headR*2.32,headR*0.17,18); c.fill();
      c.fillStyle='#f2762e'; c.fillRect(-headR*0.16,-headR*1.22,headR*0.32,headR*0.3);
      c.restore();
      // rambut samping
      ellipse(-headR*0.86,headR*0.05,20,44,L.hair);
      ellipse(headR*0.86,headR*0.05,20,44,L.hair);
    } else if(L.longHair){
      c.fillStyle=L.hair; c.beginPath(); c.arc(0,-headR*0.22,headR*1.02,Math.PI*0.95,Math.PI*2.05); c.fill();
      ellipse(0,-headR*0.98,42,36,L.hair); // sanggul
      ellipse(-headR*0.55,-headR*0.72,52,30,L.hair,-0.4);
      ellipse(headR*0.55,-headR*0.72,52,30,L.hair,0.4);
      ellipse(headR*0.62,-headR*0.88,16,16,'#ffd23f'); // jepit bunga
      ellipse(headR*0.62,-headR*0.88,7,7,'#f2762e');
    } else {
      c.fillStyle=L.hair; c.beginPath(); c.arc(0,-headR*0.3,headR*0.98,Math.PI*1.02,Math.PI*1.98); c.fill();
      // jambul
      c.strokeStyle=L.hair; c.lineWidth=20;
      c.beginPath(); c.moveTo(-18,-headR*1.05); c.quadraticCurveTo(28,-headR*1.42,66,-headR*1.12); c.stroke();
      c.beginPath(); c.moveTo(-52,-headR*0.98); c.quadraticCurveTo(-70,-headR*1.3,-34,-headR*1.34); c.stroke();
    }

    // mata besar
    const look=(pose.look??0)*16, lookY=(pose.lookY??0)*12;
    const eyeY=headR*0.02, eyeDX=headR*0.37;
    const eyes=pose.eyes??'open';
    const drawEye=(ex:number)=>{
      if(eyes==='laugh'||eyes==='happy'||eyes==='shut'){
        c.strokeStyle='#2a1c14'; c.lineWidth=13;
        c.beginPath(); c.arc(ex,eyeY+8,30,Math.PI*1.12,Math.PI*1.88); c.stroke();
        return;
      }
      if(eyes==='pin'){
        ellipse(ex,eyeY,13,17,'#2a1c14');
        ellipse(ex+4,eyeY-6,4,5,'#ffffff');
        return;
      }
      const wide=eyes==='wide'?1.22:1;
      ellipse(ex,eyeY,34*wide,44*wide,'#ffffff');
      ellipse(ex+look,eyeY+lookY,20*wide,27*wide,'#3a2417');
      ellipse(ex+look,eyeY+lookY+2,11*wide,15*wide,'#17100c');
      ellipse(ex+look-7,eyeY+lookY-11,7,9,'#ffffff');
      ellipse(ex+look+8,eyeY+lookY+10,4,5,'#ffffff');
      if(eyes==='teary'){
        c.globalAlpha=0.85; ellipse(ex,eyeY+34,16,22,'#9fd8ef'); c.globalAlpha=1;
      }
      if(eyes==='skeptical'||(pose.lid??0)>0.3){
        c.fillStyle=L.skin; c.beginPath(); c.ellipse(ex,eyeY-30,36,20,0,Math.PI,0); c.fill();
      }
    };
    drawEye(-eyeDX); drawEye(eyeDX);
    // alis
    const brow=pose.brow??0.5;
    c.strokeStyle='#3a281c'; c.lineWidth=11;
    const browY=eyeY-62-(brow-0.5)*26;
    c.beginPath(); c.moveTo(-eyeDX-30,browY+(brow>0.7?16:0)); c.quadraticCurveTo(-eyeDX,browY-14,-eyeDX+30,browY-(brow>0.7?10:0)); c.stroke();
    c.beginPath(); c.moveTo(eyeDX-30,browY-(brow>0.7?10:0)); c.quadraticCurveTo(eyeDX,browY-14,eyeDX+30,browY+(brow>0.7?16:0)); c.stroke();
    // hidung kecil
    c.strokeStyle=L.skinSh; c.lineWidth=7;
    c.beginPath(); c.arc(4,headR*0.3,11,0.2,2.4); c.stroke();
    // mulut
    const mouth=pose.mouth??'smile', my=headR*0.52;
    c.strokeStyle='#7a3b2a'; c.fillStyle='#8a3b2e'; c.lineWidth=11;
    if(mouth==='grin'||mouth==='smile'){
      c.beginPath(); c.arc(0,my-14,mouth==='grin'?42:34,0.3,Math.PI-0.3); c.stroke();
      if(mouth==='grin'){c.fillStyle='#ffffff';c.beginPath();c.ellipse(0,my+8,30,13,0,0,Math.PI);c.fill();}
    } else if(mouth==='jaw'||mouth==='shout'||mouth==='open'){
      ellipse(0,my+8,30,mouth==='jaw'?42:30,'#7a2e22');
      ellipse(0,my+30,20,14,'#e87a7a');
      c.fillStyle='#ffffff'; c.beginPath(); c.ellipse(0,my-16,26,10,0,0,Math.PI); c.fill();
    } else if(mouth==='frown'||mouth==='wobble'||mouth==='plead'){
      if(mouth==='wobble'){
        c.beginPath(); c.moveTo(-34,my+10);
        for(let i=0;i<4;i++) c.quadraticCurveTo(-18+i*17,my+(i%2?22:-2),-1+i*17,my+10);
        c.stroke();
      } else { c.beginPath(); c.arc(0,my+34,32,Math.PI*1.2,Math.PI*1.8); c.stroke(); }
    } else if(mouth==='smirk'||mouth==='scoff'){
      c.beginPath(); c.moveTo(-26,my+6); c.quadraticCurveTo(8,my+20,38,my-6); c.stroke();
    } else {
      c.beginPath(); c.arc(0,my-10,30,0.35,Math.PI-0.35); c.stroke();
    }
    // kacamata mandor
    if(L.glasses){
      c.strokeStyle='#2c2c34'; c.lineWidth=9;
      c.beginPath(); c.arc(-eyeDX,eyeY,52,0,7); c.stroke();
      c.beginPath(); c.arc(eyeDX,eyeY,52,0,7); c.stroke();
      c.beginPath(); c.moveTo(-eyeDX+52,eyeY-8); c.lineTo(eyeDX-52,eyeY-8); c.stroke();
      c.beginPath(); c.moveTo(-eyeDX-52,eyeY-10); c.lineTo(-headR*0.95,eyeY-20); c.stroke();
      c.beginPath(); c.moveTo(eyeDX+52,eyeY-10); c.lineTo(headR*0.95,eyeY-20); c.stroke();
    }
    c.restore();

    // keringat + garis kaget
    const sweat=pose.sweat??0;
    if(sweat>0.15){
      c.globalAlpha=Math.min(1,sweat);
      for(let i=0;i<3;i++){
        const ph=((t*1.6+i/3)%1);
        const sx=cx+headR*(0.85+i*0.16), sy=headCY-headR*0.7+ph*130;
        ellipse(sx,sy,11,17,'#8fd4f2');
      }
      c.globalAlpha=1;
    }
    const shock=pose.shockLines??0;
    if(shock>0.1){
      c.strokeStyle='#e4572e'; c.lineWidth=12; c.globalAlpha=shock;
      for(let i=0;i<7;i++){
        const a=-2.5+i*0.52;
        const r0=headR*1.22, r1=headR*1.5;
        c.beginPath();
        c.moveTo(cx+Math.cos(a)*r0,headCY+Math.sin(a)*r0);
        c.lineTo(cx+Math.cos(a)*r1,headCY+Math.sin(a)*r1);
        c.stroke();
      }
      c.globalAlpha=1;
    }
    tex.needsUpdate=true;
  };

  return {
    root, card,
    update(t,cam,opts){
      root.visible=opts.visible;
      if(!opts.visible) return;
      const [px,py,pz]=opts.pos??[0,0,0];
      root.position.set(px,py,pz);
      root.scale.setScalar(opts.scale??1);
      if(opts.yawMode==='fixed') card.rotation.y=opts.fixedYaw??0;
      else card.rotation.y=Math.atan2(cam.position.x-px,cam.position.z-pz);
      const sh=opts.groundShadowOpacity??0.42;
      contact.visible=sh>0.01; shadowMat.opacity=sh;
      draw(t,opts.pose??{});
    },
  };
}
