import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, Audio, Sequence, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone as skClone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {FPS, SHOTS, clamp01, ease, lerp, seg, shotAt} from './timeline';

// Konstruksi explainer #1: tiang pancang. Dunia prosedural orisinal
// (gedung, potongan tanah berlapis, tiang, rig bor, kentledge) +
// karakter/props Polyfork CC BY 4.0 (mandor Site Manager recolor,
// pekerja, excavator, cone, scaffold, mixer) diunduh saat render.
// TANPA Kenney (belum disetujui Hendra).

const ASSET_IDS = [
  'site-manager-d60b95', 'construction-worker-c1ad8c', 'tracked-excavator-8ebd3c',
  'site-traffic-cone-d3ce94', 'scaffold-bay-4e051b', 'cement-mixer-on-a-8fb979',
];

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const mat = (color: string, rough = 0.9) =>
  new THREE.MeshStandardMaterial({color, roughness: rough, metalness: 0.02});
const box = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};

interface World {
  group: THREE.Group;
  tower: THREE.Group;
  cracks: THREE.Group;
  softLayer: THREE.Mesh;
  midLayer: THREE.Mesh;
  hardLayer: THREE.Mesh;
  surface: THREE.Group;
  shallow: THREE.Group;
  piles: THREE.Group;
  pileTips: THREE.Mesh[];
  loadArrows: THREE.Group[];
  frictionArrows: THREE.Group[];
  drill: THREE.Group;
  drillBit: THREE.Mesh;
  sample: THREE.Group;
  kentledge: THREE.Group;
  gaugeNeedle: THREE.Mesh;
  rulerMark: THREE.Mesh;
  mandor: Actor;
  pekerja: Actor;
}

interface Actor {
  root: THREE.Group;
  setState: (x: number, z: number, ry: number, phase: number, pointK: number) => void;
}

type RecolorRule = [string, (r: number, g: number, b: number) => boolean, [number, number, number]];
function makeActor(gltf: GLTF, scale: number, rules: RecolorRule[]): Actor {
  const root = skClone(gltf.scene) as THREE.Group;
  root.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const col = mesh.geometry.attributes.color as THREE.BufferAttribute | undefined;
    if (!col) return;
    for (const [part, test, rgb] of rules) {
      if (!(mesh.name || '').includes(part)) continue;
      for (let i = 0; i < col.count; i++) {
        if (test(col.getX(i), col.getY(i), col.getZ(i))) col.setXYZ(i, rgb[0], rgb[1], rgb[2]);
      }
    }
    col.needsUpdate = true;
  });
  const mixer = new THREE.AnimationMixer(root);
  const idleClip = gltf.animations.find((a) => a.name === 'Idle') || gltf.animations[0];
  const idle = mixer.clipAction(idleClip);
  idle.play();
  root.scale.setScalar(scale);
  mixer.update(0);
  root.updateMatrixWorld(true);
  const foot = -new THREE.Box3().setFromObject(root).min.y;
  const aimPoint = (k: number, ry: number) => {
    // lengan kanan menunjuk ke depan-atas (arah dunia relatif ry)
    root.updateMatrixWorld(true);
    const b = root.getObjectByName('RightArm');
    const c = root.getObjectByName('RightForeArm');
    if (!b || !c || !b.parent) return;
    const p1 = new THREE.Vector3(); const p2 = new THREE.Vector3();
    b.getWorldPosition(p1); c.getWorldPosition(p2);
    const cur = p2.sub(p1).normalize();
    const want = new THREE.Vector3(-0.55, 0.45, 0.85)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).normalize();
    const dq = new THREE.Quaternion().setFromUnitVectors(cur, want);
    const bw = new THREE.Quaternion(); b.getWorldQuaternion(bw);
    const pq = new THREE.Quaternion(); b.parent.getWorldQuaternion(pq);
    const local = pq.invert().multiply(dq.multiply(bw));
    b.quaternion.slerp(local, Math.min(1, k));
    root.updateMatrixWorld(true);
  };
  return {
    root,
    setState(x, z, ry, phase, pointK) {
      root.position.set(x, foot, z);
      root.rotation.set(0, ry, 0);
      idle.time = phase % idleClip.duration;
      mixer.update(0);
      if (pointK > 0.01) aimPoint(pointK, ry);
    },
  };
}

function placeProp(gltf: GLTF, x: number, z: number, s: number, ry: number, parent: THREE.Group) {
  const o = skClone(gltf.scene);
  o.scale.setScalar(s); o.rotation.y = ry;
  o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; }
  });
  o.position.set(x, 0, z);
  o.updateMatrixWorld(true);
  o.position.y = -new THREE.Box3().setFromObject(o).min.y;
  parent.add(o);
  return o;
}

function arrow(color: string, len: number, down: boolean): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, len, 10),
    new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0.95}));
  shaft.position.y = down ? len / 2 : -len / 2;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.5, 12),
    new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0.95}));
  head.position.y = down ? -0.75 : 0.75;
  if (down) head.rotation.x = Math.PI;
  g.add(shaft, head);
  return g;
}

function buildWorld(assets: Map<string, GLTF>): World {
  seed = 7;
  const group = new THREE.Group();
  const get = (id: string) => {
    const g = assets.get(id);
    if (!g) throw new Error(`aset belum termuat: ${id}`);
    return g;
  };

  // ---- latar kota prosedural (bukan Kenney) ----
  const city = new THREE.Group();
  const cityCols = ['#8fa3b8', '#7d93ab', '#a3b4c4', '#93a8ba', '#869cb2'];
  for (let i = 0; i < 26; i++) {
    const w = 4 + rnd() * 5, h = 7 + rnd() * 20, d = 4 + rnd() * 4;
    const x = -34 + i * 2.8 + rnd() * 1.6;
    if (Math.abs(x) < 9) continue;
    const b = box(w, h, d, cityCols[i % 5], x, h / 2, -20 - rnd() * 12);
    b.castShadow = false;
    city.add(b);
    // jendela strip
    for (let f = 1; f < h / 2.2; f++) {
      const win = box(w * 0.82, 0.5, 0.1, '#d9e6ee', x, f * 2.2, -20 - 0 + d / 2 + 0.06 - (b.position.z + 20));
      win.position.z = b.position.z + d / 2 + 0.06;
      win.castShadow = false; win.receiveShadow = false;
      city.add(win);
    }
  }
  group.add(city);

  // ---- permukaan tanah + gelombang bubur ----
  const surface = new THREE.Group();
  const ground = box(90, 1.2, 60, '#b08954', 0, -0.6, -6);
  surface.add(ground);
  const road = box(90, 0.14, 5, '#5c6066', 0, 0.07, 9.5);
  surface.add(road);
  for (let i = 0; i < 14; i++) surface.add(box(2.2, 0.16, 0.35, '#f2e7b8', -32 + i * 5, 0.09, 9.5));
  group.add(surface);

  // ---- potongan tanah berlapis (cutaway depan, z muka = 5) ----
  const soil = new THREE.Group();
  const softLayer = box(30, 10, 9, '#c99a63', 0, -5, 0.5);      // 0..-10 lembek
  const midLayer = box(30, 12, 9, '#8a5a33', 0, -16, 0.5);      // -10..-22
  const hardLayer = box(30, 9, 9, '#5d6066', 0, -26.5, 0.5);    // -22..-31 keras
  (softLayer.material as THREE.MeshStandardMaterial).transparent = true;
  // tekstur titik/batu pada muka potongan
  const speckle = (yTop: number, yBot: number, cols: string[], n: number, rMax: number) => {
    for (let i = 0; i < n; i++) {
      const r = 0.14 + rnd() * rMax;
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 6), mat(cols[i % cols.length]));
      s.position.set(-14.4 + rnd() * 28.8, yBot + rnd() * (yTop - yBot), 5.02);
      s.scale.z = 0.35;
      soil.add(s);
    }
  };
  speckle(-0.4, -9.6, ['#b98a52', '#dcb07c', '#a87c48'], 130, 0.3);
  speckle(-10.4, -21.6, ['#744a28', '#9c6a3d', '#835631'], 110, 0.34);
  speckle(-22.4, -30.6, ['#4c4f55', '#71757d', '#3f4248'], 120, 0.5);
  // garis batas lapisan
  for (const y of [-10, -22]) soil.add(box(30, 0.22, 0.1, '#3d2c1a', 0, y, 5.06));
  soil.add(softLayer, midLayer, hardLayer);
  group.add(soil);

  // penggaris ukur penurunan (shot 3)
  const ruler = new THREE.Group();
  ruler.add(box(0.5, 9, 0.3, '#f4f1e6', 11.5, -4.5, 5.4));
  for (let i = 0; i <= 8; i++) ruler.add(box(i % 2 ? 0.7 : 1.1, 0.12, 0.34, '#333333', 11.5, -i, 5.42));
  const rulerMark = box(1.7, 0.4, 0.4, '#e33f2e', 11.5, -0.2, 5.45);
  ruler.add(rulerMark);
  ruler.name = 'ruler';
  group.add(ruler);

  // ---- gedung menara 50 lantai prosedural ----
  const tower = new THREE.Group();
  const shaft = box(9, 32, 7.5, '#7fa8c9', 0, 17.2, -1);
  tower.add(shaft);
  for (let f = 0; f < 25; f++) {
    tower.add(box(9.15, 0.28, 7.65, '#e8f1f7', 0, 2.4 + f * 1.28, -1));
  }
  for (let cxi = 0; cxi < 6; cxi++) {
    tower.add(box(0.9, 31, 0.12, '#5d86a8', -3.6 + cxi * 1.45, 17.2, 2.82));
  }
  tower.add(box(9.6, 1.1, 8.1, '#4c6a86', 0, 33.7, -1)); // mahkota
  tower.add(box(2.2, 2.4, 2.2, '#5d86a8', 2.4, 35.4, -1));
  // retak (shot 5)
  const cracks = new THREE.Group();
  let cx = -1.2, cy = 26;
  for (let i = 0; i < 9; i++) {
    const segm = box(0.16, 1.7, 0.1, '#26313c', cx, cy, 2.9);
    segm.rotation.z = (i % 2 ? -0.5 : 0.45);
    cracks.add(segm);
    cx += i % 2 ? 0.55 : -0.2; cy -= 1.55;
  }
  cracks.visible = false;
  tower.add(cracks);
  group.add(tower);

  // pile cap
  group.add(box(11, 1.4, 8.6, '#b9bcc0', 0, 0.7, -0.4));

  // fondasi dangkal pembanding (shot 4-5)
  const shallow = new THREE.Group();
  shallow.add(box(7.5, 1.6, 2.2, '#d8b13c', 0, -0.9, 5.6));
  shallow.add(box(5.5, 1.2, 2.2, '#c49f2e', 0, -2.2, 5.6));
  shallow.visible = false;
  group.add(shallow);

  // ---- tiang pancang x3 ----
  const piles = new THREE.Group();
  const pileTips: THREE.Mesh[] = [];
  for (const px of [-3.4, 0, 3.4]) {
    const p = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 25, 18), mat('#e8a812', 0.55));
    body.position.y = -12.5; body.castShadow = true;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.2, 18), mat('#c47f0a', 0.55));
    tip.rotation.x = Math.PI; tip.position.y = -26.1;
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.16, 10, 32),
      new THREE.MeshBasicMaterial({color: '#ffcf3f', transparent: true, opacity: 0}));
    ringM.position.set(0, -26.4, 1.2);
    p.add(body, tip, ringM);
    p.position.set(px, 14, 5.8);
    piles.add(p);
    pileTips.push(ringM);
  }
  group.add(piles);

  // panah beban merah (turun lewat tiang) + gesekan kuning (naik di sisi)
  const loadArrows: THREE.Group[] = [];
  for (const px of [-3.4, 0, 3.4]) {
    const a = arrow('#e33f2e', 5.5, true);
    a.position.set(px, 6, 6.9);
    a.visible = false;
    group.add(a); loadArrows.push(a);
  }
  const frictionArrows: THREE.Group[] = [];
  for (const px of [-4.7, -1.3, 2.1, 4.7]) {
    for (const py of [-6, -13, -19]) {
      const a = arrow('#ffcf3f', 2.6, false);
      a.position.set(px, py, 6.9);
      a.visible = false;
      group.add(a); frictionArrows.push(a);
    }
  }

  // ---- rig bor penyelidikan (shot 6) ----
  const drill = new THREE.Group();
  drill.add(box(3.4, 1.1, 2.6, '#d8542e', 0, 0.55, 0));
  drill.add(box(0.5, 11, 0.5, '#8a8f96', -0.9, 6.2, 0));
  drill.add(box(0.5, 11, 0.5, '#8a8f96', 0.9, 6.2, 0));
  drill.add(box(2.3, 0.5, 0.6, '#6d7278', 0, 11.6, 0));
  const drillBit = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 13, 12), mat('#3c4148', 0.4));
  drillBit.position.set(0, 4.5, 0);
  drill.add(drillBit);
  drill.position.set(8.6, 0, 6.2);
  drill.visible = false;
  group.add(drill);
  // sampel tanah berlapis naik
  const sample = new THREE.Group();
  sample.add(box(1.1, 3.2, 1.1, '#c99a63', 0, 1.6, 0));
  sample.add(box(1.1, 3.4, 1.1, '#8a5a33', 0, 4.9, 0));
  sample.add(box(1.1, 2.4, 1.1, '#5d6066', 0, 7.8, 0));
  sample.position.set(11.6, 0, 6.2);
  sample.visible = false;
  group.add(sample);

  // ---- uji beban kentledge (shot 13-14) ----
  const kentledge = new THREE.Group();
  const testPile = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 9, 16), mat('#e8a812', 0.55));
  testPile.position.y = -3.4;
  kentledge.add(testPile);
  kentledge.add(box(4.6, 0.7, 3.4, '#6d7278', 0, 1.6, 0)); // balok reaksi
  for (let i = 0; i < 4; i++) {
    kentledge.add(box(3.6 - i * 0.25, 1.05, 2.7, i % 2 ? '#9aa0a6' : '#7e858d', 0, 2.5 + i * 1.08, 0));
  }
  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.3, 24), mat('#f4f1e6', 0.4));
  gauge.rotation.x = Math.PI / 2; gauge.position.set(2.9, 2.2, 1.4);
  kentledge.add(gauge);
  const gaugeNeedle = box(0.12, 0.8, 0.1, '#e33f2e', 2.9, 2.45, 1.62);
  kentledge.add(gaugeNeedle);
  kentledge.position.set(9.6, 0, 6.6);
  kentledge.visible = false;
  group.add(kentledge);

  // ---- props + karakter Polyfork ----
  placeProp(get('tracked-excavator-8ebd3c'), -11.5, 2.5, 2.6, 0.7, group);
  placeProp(get('scaffold-bay-4e051b'), -8.6, -4.5, 2.2, 0.25, group);
  placeProp(get('cement-mixer-on-a-8fb979'), 12.6, -2.5, 2.4, -0.7, group);
  for (const [cx2, cz] of [[-6.5, 7.6], [-2, 7.9], [3, 7.9], [7.5, 7.6]] as const) {
    placeProp(get('site-traffic-cone-d3ce94'), cx2, cz, 2.0, rnd() * 2, group);
  }
  const mandor = makeActor(get('site-manager-d60b95'), 3.1, [
    ['attach-hat', (r, g) => r > 0.7 && g > 0.7, [0.95, 0.75, 0.05]],
    ['attach-coat', (r, g, b) => g > 0.8 && b < 0.2, [0.92, 0.42, 0.05]],
  ]);
  const pekerja = makeActor(get('construction-worker-c1ad8c'), 3.0, []);
  group.add(mandor.root, pekerja.root);

  return {
    group, tower, cracks, softLayer, midLayer, hardLayer, surface, shallow,
    piles, pileTips, loadArrows, frictionArrows, drill, drillBit, sample,
    kentledge, gaugeNeedle, rulerMark, mandor, pekerja,
  };
}

function applyTime(t: number, w: World, camera: THREE.PerspectiveCamera) {
  const {shot, p} = shotAt(t);
  const e = ease(p);
  camera.position.set(
    lerp(shot.camFrom[0], shot.camTo[0], e),
    lerp(shot.camFrom[1], shot.camTo[1], e),
    lerp(shot.camFrom[2], shot.camTo[2], e),
  );
  camera.lookAt(
    lerp(shot.tgtFrom[0], shot.tgtTo[0], e),
    lerp(shot.tgtFrom[1], shot.tgtTo[1], e),
    lerp(shot.tgtFrom[2], shot.tgtTo[2], e),
  );

  // gelombang bubur hook, mereda setelahnya
  const wave = t < 4 ? Math.sin(t * 2.4) * 0.35 * (1 - t / 5) : 0;
  w.surface.position.y = wave * 0.4;
  // penurunan tanah shot 3, bertahan
  const sink = seg(t, 8.4, 11.6);
  w.rulerMark.position.y = -0.2 - sink * 2.4;
  // fondasi dangkal + miring/retak pembanding, lalu hilang saat solusi mulai
  w.shallow.visible = t >= 12 && t < 20.5;
  const tilt = seg(t, 16.2, 19.4) * (1 - seg(t, 20, 20.8));
  w.tower.rotation.z = -0.055 * tilt;
  w.tower.position.y = -0.7 * tilt + wave;
  w.cracks.visible = tilt > 0.25;
  // bor penyelidikan
  w.drill.visible = t >= 20 && t < 25.4;
  if (w.drill.visible) {
    const dp = seg(t, 20.4, 23.4);
    w.drillBit.position.y = lerp(4.5, -1.5, dp) + Math.sin(t * 22) * 0.05;
    w.drillBit.rotation.y = t * 9;
  }
  w.sample.visible = t >= 23.2 && t < 25.4;
  if (w.sample.visible) w.sample.position.y = seg(t, 23.2, 24.6) * 1.2;
  // tiang turun 25-31, berhenti ujung di lapisan keras (top y=0.6)
  const pileP = seg(t, 25.4, 30.6);
  w.piles.children.forEach((pile, i) => {
    const local = clamp01(pileP * 1.25 - i * 0.12);
    pile.position.y = lerp(15, 0.6, ease(local));
  });
  w.piles.visible = t >= 24.8;
  // sorotan ujung tiang
  const tipGlow = seg(t, 31.4, 32.4) * (1 - seg(t, 36.4, 37.2)) + seg(t, 52.2, 53) * 0.8;
  w.pileTips.forEach((r) => {
    (r.material as THREE.MeshBasicMaterial).opacity = Math.min(1, tipGlow) * (0.65 + 0.35 * Math.sin(t * 5));
    const s = 1 + 0.12 * Math.sin(t * 5);
    r.scale.set(s, s, 1);
  });
  // panah beban mengalir turun
  const loadOn = t >= 37 && t < 48.4;
  w.loadArrows.forEach((a, i) => {
    a.visible = loadOn;
    if (loadOn) {
      const cyc = ((t - 37) * 0.32 + i * 0.33) % 1;
      a.position.y = lerp(9, -21, cyc);
      a.children.forEach((c) => {
        (c as THREE.Mesh).material && (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity =
          Math.sin(cyc * Math.PI) * 0.95);
      });
    }
  });
  // gesekan selimut
  const fricOn = t >= 43 && t < 48.4;
  w.frictionArrows.forEach((a, i) => {
    a.visible = fricOn;
    if (fricOn) a.position.y += Math.sin(t * 4 + i) * 0.004;
  });
  // lapisan lembek memudar pada jawaban
  const fade = seg(t, 48.4, 50.4) * (1 - seg(t, 62.6, 64.4));
  (w.softLayer.material as THREE.MeshStandardMaterial).opacity = 1 - fade * 0.72;
  // kentledge uji beban: blok turun bertahap, jarum bergerak
  w.kentledge.visible = t >= 54.6 && t < 63.4;
  if (w.kentledge.visible) {
    const kp = seg(t, 55.4, 58.6);
    w.kentledge.children.forEach((c, i) => {
      if (i >= 2 && i <= 5) c.position.y = 2.5 + (i - 2) * 1.08 - (1 - kp) * (5 - i) * 2.2;
    });
    w.gaugeNeedle.rotation.z = -kp * 1.9;
  }
  // karakter: mandor menunjuk pada beat kunci, pekerja di dekat bor/kentledge
  const pointK = (t < 8 ? seg(t, 0.6, 1.4) : t < 31 ? seg(t, 20.6, 21.4) * (1 - seg(t, 24.6, 25.2))
    : t < 55 ? seg(t, 37.4, 38.2) * (1 - seg(t, 42.4, 43)) : seg(t, 55.4, 56.2) * (1 - seg(t, 62.4, 63)));
  w.mandor.setState(-8.2, 6.4, 0.5, t, clamp01(pointK));
  w.pekerja.setState(t < 54.6 ? 6.2 : 5.4, 6.8, -0.4, t + 1.7, 0);
}

interface Stage {renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; world: World}
let stagePromise: Promise<Stage> | null = null;
let stageCanvas: HTMLCanvasElement | null = null;

async function loadStage(canvas: HTMLCanvasElement): Promise<Stage> {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true});
  renderer.setSize(1080, 1920, false);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f6cf9a'); // golden hour
  scene.fog = new THREE.Fog('#f2d3a4', 70, 160);
  const camera = new THREE.PerspectiveCamera(52, 1080 / 1920, 0.1, 320);
  scene.add(new THREE.HemisphereLight('#ffe9c4', '#7a5c38', 1.15));
  const sun = new THREE.DirectionalLight('#ffd9a0', 2.6);
  sun.position.set(26, 34, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -26; sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -34;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#bcd6f2', 0.5);
  fill.position.set(-18, 10, 26);
  scene.add(fill);
  const loader = new GLTFLoader();
  const assets = new Map<string, GLTF>();
  await Promise.all(ASSET_IDS.map(async (id) => {
    assets.set(id, await loader.loadAsync(staticFile(`assets/${id}.glb`)));
  }));
  const world = buildWorld(assets);
  scene.add(world.group);
  return {renderer, scene, camera, world};
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const Overlay: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const {shot, index, p} = shotAt(t);
  const capIn = Math.min(1, p * 6);
  const parts = shot.caption.split(shot.keyword);
  return (
    <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: FONT}}>
      {/* judul hook */}
      {index === 0 && (
        <div style={{
          position: 'absolute', top: 320, left: 60, right: 60, textAlign: 'center',
          fontWeight: 900, fontSize: 68, lineHeight: 1.12, color: '#ffffff',
          textShadow: '0 4px 0 rgba(60,35,10,.85), 0 10px 28px rgba(0,0,0,.4)',
          opacity: Math.min(1, t * 2),
        }}>
          TANAH LEMBEK KAYAK BUBUR,<br />
          <span style={{color: '#ffcf3f'}}>KOK NGGAK AMBLES?</span>
        </div>
      )}
      {/* tag ILUSTRASI / DIPERCEPAT */}
      <div style={{
        position: 'absolute', top: 245, right: 44, padding: '8px 18px', borderRadius: 10,
        background: 'rgba(20,24,30,.72)', color: '#fff', fontWeight: 800, fontSize: 30, letterSpacing: 2,
      }}>{shot.tag}</div>
      {/* label garis penunjuk */}
      {shot.label && shot.labelPos && (
        <div style={{position: 'absolute', left: shot.labelPos.left, top: shot.labelPos.top, opacity: capIn}}>
          <div style={{
            display: 'inline-block', padding: '10px 20px', borderRadius: 12,
            background: '#ffcf3f', color: '#26200e', fontWeight: 900, fontSize: 40,
            boxShadow: '0 6px 18px rgba(0,0,0,.35)',
          }}>{shot.label}</div>
          <div style={{width: 4, height: 64, background: '#ffcf3f', marginLeft: 34,
            boxShadow: '0 2px 6px rgba(0,0,0,.4)'}} />
          <div style={{width: 18, height: 18, borderRadius: 9, background: '#ffcf3f', marginLeft: 27}} />
        </div>
      )}
      {/* kartu sumber */}
      {shot.source && (
        <div style={{
          position: 'absolute', left: 60, right: 60, top: index === 13 ? 560 : 1060,
          padding: '26px 32px', borderRadius: 18, background: 'rgba(255,252,244,.96)',
          color: '#26313c', fontWeight: 800, fontSize: 42, lineHeight: 1.25,
          boxShadow: '0 14px 36px rgba(0,0,0,.35)', opacity: capIn,
        }}>
          {index === 13 ? '📘 ' : '📊 '}{shot.source}
        </div>
      )}
      {/* subtitle besar, kata kunci disorot, di atas zona aman bawah 20% */}
      <div style={{
        position: 'absolute', left: 54, right: 54, bottom: 400, textAlign: 'center',
        fontWeight: 900, fontSize: 57, lineHeight: 1.22, color: '#ffffff',
        textShadow: '0 3px 0 rgba(20,24,30,.9), 3px 0 0 rgba(20,24,30,.9), -3px 0 0 rgba(20,24,30,.9), 0 -3px 0 rgba(20,24,30,.9), 0 10px 26px rgba(0,0,0,.45)',
        opacity: capIn, transform: `translateY(${(1 - capIn) * 18}px)`,
      }}>
        {parts[0]}<span style={{color: '#ffcf3f'}}>{shot.keyword}</span>{parts.slice(1).join(shot.keyword)}
      </div>
    </div>
  );
};

export const TiangPancang: React.FC = () => {
  const frame = useCurrentFrame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ready = useMemo(() => delayRender(`tiang pancang frame ${frame}`), [frame]);
  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) { continueRender(ready); return; }
    if (!stagePromise || stageCanvas !== canvas) {
      stageCanvas = canvas;
      stagePromise = loadStage(canvas);
    }
    stagePromise.then((stage) => {
      if (cancelled) return;
      applyTime(frame / FPS, stage.world, stage.camera);
      stage.renderer.render(stage.scene, stage.camera);
      (stage.renderer.getContext() as WebGL2RenderingContext).finish();
      continueRender(ready);
    }).catch((e) => { console.error(e); continueRender(ready); throw e; });
    return () => { cancelled = true; };
  }, [frame, ready]);
  return (
    <AbsoluteFill style={{backgroundColor: '#f6cf9a'}}>
      <canvas ref={canvasRef} width={1080} height={1920} style={{width: 1080, height: 1920}} />
      <Overlay />
      <Sequence from={21}>
        <Audio src={staticFile('vo.mp3')} />
      </Sequence>
    </AbsoluteFill>
  );
};

export {SHOTS};
