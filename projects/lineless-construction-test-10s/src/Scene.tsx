import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  interpolate,
  useCurrentFrame,
} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {NOINK} from '../vendor/templates/bridge/ink';
import {TONE, twoTone} from '../vendor/templates/bridge/shade';
import {FPS, clamp, mix, smoother, spanProgress} from './timeline';
import {createStandingActor, perform} from './linelessCast';

// ---------------------------------------------------------------------------
// Test shot 10 detik 9:16 gaya lineless-3d-video (hideaway007, MIT).
// Konsep orisinal: pagi di lokasi konstruksi. Pekerja lineless helm oranye
// memberi aba-aba dari jarak aman, tower crane mengangkat balok baja berat
// dan menurunkannya ke kolom bangunan setengah jadi. Balok HANYA diangkat
// crane; kabel tegang lurus; ayunan pendulum teredam. Semua gerak fungsi
// murni dari frame.
// ---------------------------------------------------------------------------

const mat = (color: string) =>
  twoTone(new THREE.MeshLambertMaterial({color}));

function box(
  w: number,
  h: number,
  d: number,
  color: string,
  x = 0,
  y = 0,
  z = 0,
  ry = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(
  rTop: number,
  rBot: number,
  h: number,
  color: string,
  x = 0,
  y = 0,
  z = 0,
  seg = 14
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, seg),
    mat(color)
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Silinder satuan yang direntangkan di antara dua titik (kabel/sling/brace).
function makeBeam(color: string, radius: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 1, 8),
    mat(color)
  );
  m.castShadow = true;
  return m;
}
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
function stretch(
  m: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3
): void {
  _dir.subVectors(b, a);
  const len = Math.max(0.001, _dir.length());
  _mid.addVectors(a, b).multiplyScalar(0.5);
  m.position.copy(_mid);
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(_up, _dir.normalize());
}

interface World {
  root: THREE.Group;
  trolley: THREE.Mesh;
  hookBlock: THREE.Mesh;
  cable: THREE.Mesh;
  slingA: THREE.Mesh;
  slingB: THREE.Mesh;
  beamGroup: THREE.Group;
  flag: THREE.Mesh;
  clouds: THREE.Group[];
}

const CRANE_X = 4.1;
const JIB_Y = 12.4;
const JIB_Z = -1.0;
const BEAM_LEN = 4.6; // membentang z: -3.3 .. 1.3 saat mendarat
const BEAM_START_X = 3.1;
const BEAM_END_X = -0.7;
const BEAM_GROUND_Y = 0.55;
const BEAM_TOP_Y = 8.6;
const BEAM_LAND_Y = 6.55; // di atas kolom 6.3 + setengah tinggi balok

function buildWorld(): World {
  const root = new THREE.Group();

  // --- Tanah lokasi proyek ---
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 46),
    mat('#d8bf96')
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -4);
  ground.receiveShadow = true;
  root.add(ground);
  // petak tanah lebih gelap + jalan akses
  const patch = (w: number, d: number, c: string, x: number, z: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(c));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.012, z);
    p.receiveShadow = true;
    root.add(p);
  };
  patch(15, 11, '#cbb086', -0.5, -1);
  patch(16, 3.2, '#b9a583', 0, 5.6);
  patch(6, 5, '#c2a87e', 5.5, 2.5);

  // --- Bangunan setengah jadi: kolom + pelat lantai ---
  const colX = [-3.6, -0.7, 2.2];
  const colZ = [-3.3, 1.3];
  for (const x of colX) {
    for (const z of colZ) {
      root.add(box(0.55, 6.3, 0.55, '#cfd4d8', x, 3.15, z));
      // besi tulangan mencuat di puncak kolom
      for (const [dx, dz] of [
        [-0.16, -0.16],
        [0.16, -0.16],
        [-0.16, 0.16],
        [0.16, 0.16],
      ]) {
        root.add(cyl(0.025, 0.025, 0.85, '#8a5a3c', x + dx, 6.7, z + dz, 6));
      }
      // strip AO di kaki kolom
      const ao = box(0.85, 0.06, 0.85, '#8f7a58', x, 0.03, z);
      ao.castShadow = false;
      root.add(ao);
    }
  }
  // pelat lantai 1 + balok tepi
  root.add(box(7.4, 0.32, 5.6, '#dde1e4', -0.7, 3.15, -1));
  root.add(box(7.4, 0.5, 0.4, '#c3c9ce', -0.7, 2.95, 1.65));
  root.add(box(7.4, 0.5, 0.4, '#c3c9ce', -0.7, 2.95, -3.65));
  // dinding bata sebagian di lantai dasar belakang
  root.add(box(5.6, 2.2, 0.25, '#c97e56', -1.6, 1.1, -3.3));
  root.add(box(0.25, 1.6, 3.4, '#d08a5f', -3.6, 0.8, -1.4));
  // tumpukan bata + papan di pelat
  for (let i = 0; i < 3; i++) {
    root.add(box(1.1, 0.28, 0.7, '#c97e56', -2.9, 3.45 + i * 0.3, -2.6));
  }
  for (let i = 0; i < 4; i++) {
    root.add(box(2.4, 0.09, 0.32, '#b98a55', 1.2, 3.36 + i * 0.1, 0.6, 0.06));
  }

  // --- Tower crane ---
  const crane = new THREE.Group();
  const YEL = '#f2b531';
  const YELD = '#d99a1f';
  // alas beton + pemberat
  crane.add(box(2.2, 0.5, 2.2, '#b9bfc4', CRANE_X, 0.25, JIB_Z));
  // mast lattice
  const mastH = JIB_Y;
  const half = 0.42;
  for (const [dx, dz] of [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
  ]) {
    crane.add(box(0.13, mastH, 0.13, YEL, CRANE_X + dx, mastH / 2 + 0.4, JIB_Z + dz));
  }
  for (let y = 1.1; y < mastH; y += 1.35) {
    crane.add(box(0.97, 0.09, 0.09, YELD, CRANE_X, y, JIB_Z - half));
    crane.add(box(0.97, 0.09, 0.09, YELD, CRANE_X, y, JIB_Z + half));
    crane.add(box(0.09, 0.09, 0.97, YELD, CRANE_X - half, y, JIB_Z));
    crane.add(box(0.09, 0.09, 0.97, YELD, CRANE_X + half, y, JIB_Z));
  }
  // kabin operator
  crane.add(box(0.95, 1.05, 0.95, '#f4f1e8', CRANE_X - 0.75, JIB_Y - 0.35, JIB_Z));
  crane.add(box(0.8, 0.55, 0.06, '#7fb6c9', CRANE_X - 0.75, JIB_Y - 0.2, JIB_Z + 0.5));
  // jib (ke kiri) + counter-jib (ke kanan) sebagai truss segitiga sederhana
  const jibLen = 9.6;
  const jibX0 = CRANE_X - jibLen;
  for (const dz of [-0.3, 0.3]) {
    crane.add(box(jibLen, 0.11, 0.11, YEL, CRANE_X - jibLen / 2, JIB_Y, JIB_Z + dz));
  }
  crane.add(box(jibLen, 0.1, 0.1, YELD, CRANE_X - jibLen / 2, JIB_Y + 0.62, JIB_Z));
  for (let x = jibX0 + 0.4; x < CRANE_X; x += 1.2) {
    crane.add(box(0.08, 0.62, 0.08, YELD, x, JIB_Y + 0.31, JIB_Z));
    crane.add(box(0.08, 0.08, 0.68, YELD, x, JIB_Y, JIB_Z));
  }
  crane.add(box(3.4, 0.13, 0.7, YEL, CRANE_X + 1.9, JIB_Y + 0.1, JIB_Z));
  for (let i = 0; i < 3; i++) {
    crane.add(box(0.42, 1.5, 0.9, '#9aa1a7', CRANE_X + 2.95 + i * 0.46, JIB_Y - 0.55, JIB_Z));
  }
  // menara puncak + tie bar ke ujung jib & counter-jib
  crane.add(box(0.14, 2.3, 0.14, YEL, CRANE_X, JIB_Y + 1.15, JIB_Z));
  const apex = new THREE.Vector3(CRANE_X, JIB_Y + 2.25, JIB_Z);
  const tie1 = makeBeam('#5a4a38', 0.035);
  stretch(tie1, apex, new THREE.Vector3(jibX0 + 0.2, JIB_Y + 0.62, JIB_Z));
  const tie2 = makeBeam('#5a4a38', 0.035);
  stretch(tie2, apex, new THREE.Vector3(CRANE_X + 3.5, JIB_Y + 0.2, JIB_Z));
  crane.add(tie1, tie2);
  // bendera kecil di puncak (bergerak tertiup angin)
  const flag = box(0.85, 0.42, 0.03, '#e4572e', CRANE_X + 0.48, JIB_Y + 2.05, JIB_Z);
  crane.add(flag);
  root.add(crane);

  // troli + blok kait + kabel + sling (posisi diatur per frame)
  const trolley = box(0.55, 0.34, 0.8, '#3c4148', BEAM_START_X, JIB_Y - 0.22, JIB_Z);
  const hookBlock = box(0.34, 0.5, 0.2, '#e4572e', BEAM_START_X, 2, JIB_Z);
  const cable = makeBeam('#33302c', 0.032);
  const slingA = makeBeam('#33302c', 0.028);
  const slingB = makeBeam('#33302c', 0.028);
  root.add(trolley, hookBlock, cable, slingA, slingB);

  // --- Balok baja I-beam (hero prop) ---
  const beamGroup = new THREE.Group();
  const STEEL = '#4e6e8e';
  const STEELD = '#3d5975';
  beamGroup.add(box(0.34, 0.09, BEAM_LEN, STEEL, 0, 0.21, 0));
  beamGroup.add(box(0.1, 0.34, BEAM_LEN, STEELD, 0, 0, 0));
  beamGroup.add(box(0.34, 0.09, BEAM_LEN, STEEL, 0, -0.21, 0));
  // titik angkat
  beamGroup.add(box(0.12, 0.22, 0.12, '#e4572e', 0, 0.36, -BEAM_LEN / 2 + 0.55));
  beamGroup.add(box(0.12, 0.22, 0.12, '#e4572e', 0, 0.36, BEAM_LEN / 2 - 0.55));
  beamGroup.position.set(BEAM_START_X, BEAM_GROUND_Y, JIB_Z);
  root.add(beamGroup);
  // balok kayu penyangga di titik awal
  root.add(box(0.9, 0.3, 0.35, '#a97c4c', BEAM_START_X, 0.15, JIB_Z - 1.7));
  root.add(box(0.9, 0.3, 0.35, '#a97c4c', BEAM_START_X, 0.15, JIB_Z + 1.7));

  // --- Properti lokasi: cone, barikade, mixer, tumpukan material ---
  const cone = (x: number, z: number) => {
    const g = new THREE.Group();
    g.add(box(0.42, 0.06, 0.42, '#d95f26', 0, 0.03, 0));
    g.add(cyl(0.05, 0.2, 0.55, '#f2762e', 0, 0.33, 0));
    g.add(cyl(0.115, 0.15, 0.14, '#f7f3ea', 0, 0.34, 0));
    g.position.set(x, 0, z);
    root.add(g);
  };
  cone(-3.4, 4.6);
  cone(2.9, 4.9);
  cone(4.6, 2.2);
  cone(-4.7, 1.8);
  // barikade belang oranye-putih di depan
  const barrier = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      g.add(box(0.62, 0.34, 0.07, i % 2 ? '#f7f3ea' : '#f2762e', -1.24 + i * 0.62, 0.78, 0));
    }
    g.add(box(0.09, 0.95, 0.09, '#8a8f94', -1.45, 0.48, 0));
    g.add(box(0.09, 0.95, 0.09, '#8a8f94', 1.45, 0.48, 0));
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    root.add(g);
  };
  barrier(-4.3, 5.9, 0.35);
  barrier(4.9, 6.1, -0.3);
  // mixer beton sederhana
  const mixer = new THREE.Group();
  const drum = cyl(0.42, 0.62, 1.15, '#e8a13a', 0, 0.95, 0, 16);
  drum.rotation.z = 0.7;
  mixer.add(drum);
  mixer.add(box(1.3, 0.12, 0.8, '#5a6068', 0, 0.32, 0));
  for (const [dx, dz] of [
    [-0.5, -0.32],
    [0.5, -0.32],
    [-0.5, 0.32],
    [0.5, 0.32],
  ]) {
    mixer.add(box(0.09, 0.55, 0.09, '#5a6068', dx, 0.16, dz));
  }
  mixer.position.set(-5.2, 0, 2.6);
  mixer.rotation.y = 0.5;
  root.add(mixer);
  // tumpukan pasir + kerikil
  const pile = (x: number, z: number, r: number, h: number, c: string) => {
    const p = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), mat(c));
    p.position.set(x, h / 2, z);
    p.castShadow = true;
    p.receiveShadow = true;
    root.add(p);
  };
  pile(6.3, 3.4, 1.5, 1.15, '#e3cf9f');
  pile(-6.4, -0.6, 1.25, 0.95, '#b6aa96');
  // gerobak sorong
  const barrow = new THREE.Group();
  barrow.add(box(1.05, 0.42, 0.66, '#4e7d5a', 0, 0.52, 0));
  const wheel = cyl(0.21, 0.21, 0.09, '#33302c', 0.58, 0.21, 0, 14);
  wheel.rotation.x = Math.PI / 2;
  barrow.add(wheel);
  barrow.add(box(0.75, 0.06, 0.06, '#8a6a44', -0.75, 0.42, -0.24));
  barrow.add(box(0.75, 0.06, 0.06, '#8a6a44', -0.75, 0.42, 0.24));
  barrow.position.set(3.6, 0, 4.4);
  barrow.rotation.y = -0.6;
  root.add(barrow);

  // --- Latar: gedung kota + pohon berlapis ---
  const bgCols = ['#a8c3d4', '#bcd0da', '#9fb8c8', '#c4d6de', '#aebfd2'];
  const bg: [number, number, number, number][] = [
    [-11, -17, 4.5, 9],
    [-6, -19, 5.5, 12],
    [0, -18, 4, 8],
    [6.5, -19, 6, 13],
    [12, -17, 4.5, 10],
    [-15, -14, 4, 7],
    [16, -14, 5, 8],
  ];
  bg.forEach(([x, z, w, h], i) => {
    const b = box(w, h, 3.5, bgCols[i % bgCols.length], x, h / 2, z);
    b.castShadow = false;
    root.add(b);
    for (let wy = 1.4; wy < h - 0.8; wy += 1.5) {
      for (let wx = -w / 2 + 0.8; wx < w / 2 - 0.4; wx += 1.15) {
        const win = box(0.62, 0.8, 0.06, '#e8f0f2', x + wx, wy, z + 1.78);
        win.castShadow = false;
        win.receiveShadow = false;
        root.add(win);
      }
    }
  });
  const tree = (x: number, z: number, s: number) => {
    const g = new THREE.Group();
    g.add(cyl(0.09 * s, 0.13 * s, 1.1 * s, '#7a5a3c', 0, 0.55 * s, 0, 8));
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.85 * s, 14, 12), mat('#5e9464'));
    c1.position.y = 1.65 * s;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.6 * s, 14, 12), mat('#6fa872'));
    c2.position.set(0.45 * s, 2.15 * s, 0.1);
    c2.castShadow = true;
    g.add(c1, c2);
    g.position.set(x, 0, z);
    root.add(g);
  };
  tree(-8.2, -6.5, 1.25);
  tree(8.6, -7.5, 1.45);
  tree(-10.5, -2, 1.05);
  tree(10.8, -3, 1.15);
  tree(-7.6, 3.8, 0.9);

  // awan pipih melayang pelan
  const clouds: THREE.Group[] = [];
  const cloud = (x: number, y: number, z: number, s: number) => {
    const g = new THREE.Group();
    const cm = new THREE.MeshBasicMaterial({color: '#ffffff'});
    for (const [dx, dy, r] of [
      [0, 0, 1.15],
      [1.05, -0.12, 0.8],
      [-1.05, -0.14, 0.75],
      [0.35, 0.3, 0.7],
    ] as [number, number, number][]) {
      const sMesh = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), cm);
      sMesh.position.set(dx, dy, 0);
      sMesh.scale.y = 0.55;
      sMesh.layers.set(NOINK);
      g.add(sMesh);
    }
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    root.add(g);
    clouds.push(g);
  };
  cloud(-7.5, 15.5, -16, 1.5);
  cloud(6.5, 17, -19, 1.9);
  cloud(0.5, 19, -24, 2.3);

  return {root, trolley, hookBlock, cable, slingA, slingB, beamGroup, flag, clouds};
}

// Gerak balok: diam -> angkat -> geser troli -> turun -> mendarat.
function beamState(t: number): {x: number; y: number; sway: number; roll: number} {
  const lift = smoother(spanProgress(t, 1.6, 4.2));
  const travel = smoother(spanProgress(t, 4.2, 7.0));
  const lower = smoother(spanProgress(t, 7.2, 9.2));
  let y = mix(BEAM_GROUND_Y, BEAM_TOP_Y, lift);
  y = mix(y, BEAM_LAND_Y, lower);
  const x = mix(BEAM_START_X, BEAM_END_X, travel);
  // ayunan pendulum: muncul saat mulai bergerak, teredam sampai mendarat
  const swayAmp =
    0.16 * spanProgress(t, 1.6, 2.4) * (1 - spanProgress(t, 7.6, 9.2));
  const sway = Math.sin((t - 1.6) * 2.1) * swayAmp;
  const roll = Math.sin((t - 1.6) * 2.1 - 0.5) * swayAmp * 0.16;
  return {x: x + sway, y, sway, roll};
}

function Scene() {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const {scene, camera, gl, advance} = useThree();

  const ready = useMemo(() => delayRender(`lineless frame ${frame}`), [frame]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      advance(performance.now());
      (gl.getContext() as WebGL2RenderingContext).finish();
      continueRender(ready);
    });
    return () => {
      cancelAnimationFrame(id);
      continueRender(ready);
    };
  }, [ready, advance, gl]);

  const world = useMemo(buildWorld, []);
  const hero = useMemo(() => createStandingActor('construction_worker'), []);
  const mate = useMemo(
    () => createStandingActor('construction_worker_yellow'),
    []
  );
  const sunTarget = useMemo(() => new THREE.Object3D(), []);

  // Kamera: dolly-in + orbit halus, komposisi vertikal crane di atas,
  // pekerja di bawah-tengah.
  const camP = smoother(spanProgress(t, 0, 10));
  const cam = camera as THREE.PerspectiveCamera;
  cam.position.set(mix(9.8, 6.6, camP), mix(4.4, 6.6, camP), mix(19.5, 16.8, camP));
  cam.fov = 46;
  cam.near = 0.1;
  cam.far = 160;
  cam.lookAt(mix(0.3, -0.2, camP), mix(4.3, 4.9, camP), -1);
  cam.updateProjectionMatrix();
  cam.layers.enable(NOINK);

  scene.fog = new THREE.Fog(new THREE.Color('#cfe4ee'), 26, 72);
  gl.setClearColor(new THREE.Color('#bfe0f0'));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  TONE.uLitCol.value.set(1.42, 1.36, 1.24);
  TONE.uShadeCol.value.set(0.66, 0.66, 0.8);
  sunTarget.position.set(0, 1, -1);
  sunTarget.updateMatrixWorld();

  // Balok + troli + kabel + sling: kabel selalu tegang lurus troli->kait,
  // sling kait->titik angkat balok.
  const bs = beamState(t);
  world.beamGroup.position.set(bs.x, bs.y, JIB_Z);
  world.beamGroup.rotation.z = bs.roll;
  const trolleyX = mix(BEAM_START_X, BEAM_END_X, smoother(spanProgress(t, 4.2, 7.0)));
  world.trolley.position.x = trolleyX;
  const hookY = bs.y + 1.55;
  world.hookBlock.position.set(bs.x, hookY, JIB_Z);
  stretch(
    world.cable,
    new THREE.Vector3(trolleyX, JIB_Y - 0.38, JIB_Z),
    new THREE.Vector3(bs.x, hookY + 0.25, JIB_Z)
  );
  stretch(
    world.slingA,
    new THREE.Vector3(bs.x, hookY - 0.2, JIB_Z),
    new THREE.Vector3(bs.x, bs.y + 0.45, JIB_Z - BEAM_LEN / 2 + 0.55)
  );
  stretch(
    world.slingB,
    new THREE.Vector3(bs.x, hookY - 0.2, JIB_Z),
    new THREE.Vector3(bs.x, bs.y + 0.45, JIB_Z + BEAM_LEN / 2 - 0.55)
  );
  // bendera + awan: gerak idle halus
  world.flag.rotation.y = Math.sin(t * 3.1) * 0.35;
  world.flag.scale.x = 1 + Math.sin(t * 5.3) * 0.08;
  world.clouds.forEach((c, i) => {
    c.position.x = [-7.5, 6.5, 0.5][i] + Math.sin(t * 0.11 + i * 2.1) * 0.55;
  });

  // Pekerja utama: aba-aba tangan (angkat -> tahan -> turunkan perlahan).
  const heroPose = perform(
    t,
    [
      [
        0,
        {
          eyes: 'open',
          brow: 0.3,
          mouth: 'smile',
          look: 0.55,
          lookY: -0.35,
          hand: [96, -300],
          hand2: [-52, -178],
          handKind: 'open',
          lean: 0.03,
        },
      ],
      [
        1.3,
        {
          brow: 0.55,
          mouth: 'open',
          lookY: -0.7,
          hand: [82, -468],
          handKind: 'point',
          lean: -0.04,
          amp: 0.3,
        },
        0.45,
      ],
      [4.2, {hand: [128, -420], mouth: 'smile', brow: 0.4}, 0.6],
      [7.2, {hand: [118, -330], handKind: 'open', lookY: -0.55}, 0.6],
      [
        9.2,
        {
          hand: [104, -252],
          mouth: 'grin',
          brow: 0.7,
          lookY: -0.3,
          nod: 0.5,
          amp: 0.35,
        },
        0.5,
      ],
    ],
    {seed: 3}
  );
  hero.update(t, cam, {
    visible: true,
    pos: [-0.35, 0, 4.7],
    scale: 1.3,
    pose: {...heroPose, hat: 'hardhat'},
  });

  // Rekan kerja: menonton dari jarak aman, tangan di pinggang.
  const matePose = perform(
    t,
    [
      [
        0,
        {
          eyes: 'open',
          brow: 0.35,
          mouth: 'smile',
          look: -0.4,
          lookY: -0.4,
          hand: [58, -196],
          hand2: [-58, -196],
          lean: -0.02,
        },
      ],
      [4.5, {lookY: -0.75, brow: 0.6, mouth: 'open', tilt: 0.05}, 0.7],
      [9.2, {mouth: 'grin', brow: 0.7, hand: [86, -300], handKind: 'open'}, 0.5],
    ],
    {seed: 7}
  );
  mate.update(t, cam, {
    visible: true,
    pos: [2.5, 0, 5.2],
    scale: 1.14,
    flip: true,
    pose: {...matePose, hat: 'hardhat'},
  });

  return (
    <>
      <primitive object={sunTarget} />
      <directionalLight
        position={[9, 15, 7]}
        target={sunTarget}
        intensity={2.35}
        color="#fff0d2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-near={1}
        shadow-camera-far={55}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={17}
        shadow-camera-bottom={-6}
      />
      <ambientLight intensity={0.72} color="#f5ebd8" />
      <hemisphereLight args={['#dcecf7', '#8a6b48', 0.4]} />
      <primitive object={world.root} />
      <primitive object={hero.root} />
      <primitive object={mate.root} />
    </>
  );
}

const CAPTIONS: {t0: number; t1: number; text: string}[] = [
  {t0: 0.2, t1: 3.4, text: 'Balok baja seberat ini…'},
  {t0: 3.4, t1: 7.0, text: '…cuma crane yang boleh angkat.'},
  {t0: 7.0, t1: 10, text: 'Pekerja cukup kasih aba-aba.'},
];

function Overlay() {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const cap = CAPTIONS.find((c) => t >= c.t0 && t < c.t1);
  const capIn = cap ? clamp((t - cap.t0) / 0.35) : 0;
  const titleIn = clamp(t / 0.6);
  return (
    <AbsoluteFill style={{pointerEvents: 'none', fontFamily: 'Arial, Helvetica, sans-serif'}}>
      <div
        style={{
          position: 'absolute',
          top: 64,
          left: 56,
          opacity: titleIn,
          transform: `translateY(${(1 - titleIn) * -18}px)`,
          backgroundColor: 'rgba(24,28,34,0.82)',
          color: '#fff7ea',
          borderRadius: 16,
          padding: '16px 24px',
        }}
      >
        <div style={{fontSize: 40, fontWeight: 800, letterSpacing: 1}}>
          LOKASI PROYEK
        </div>
        <div style={{fontSize: 29, opacity: 0.85, marginTop: 2}}>
          Pagi hari · angkat balok baja
        </div>
      </div>
      {cap ? (
        <div
          style={{
            position: 'absolute',
            bottom: 72,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            opacity: capIn,
            transform: `translateY(${(1 - capIn) * 22}px)`,
          }}
        >
          <div
            style={{
              backgroundColor: 'rgba(24,28,34,0.86)',
              color: '#ffffff',
              fontSize: 52,
              fontWeight: 700,
              borderRadius: 20,
              padding: '22px 38px',
              maxWidth: 920,
              textAlign: 'center',
              lineHeight: 1.25,
            }}
          >
            {cap.text}
          </div>
        </div>
      ) : null}
      <div
        style={{
          position: 'absolute',
          bottom: 64,
          right: 56,
          color: 'rgba(255,255,255,0.92)',
          fontSize: 27,
          fontWeight: 600,
          textShadow: '0 2px 10px rgba(0,0,0,0.45)',
          opacity: interpolate(t, [8.6, 9.4], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          }),
        }}
      >
        Pas. Turun pelan-pelan.
      </div>
    </AbsoluteFill>
  );
}

export const LinelessConstruction: React.FC = () => {
  return (
    <AbsoluteFill style={{backgroundColor: '#bfe0f0'}}>
      <ThreeCanvas
        width={1080}
        height={1920}
        shadows
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.NoToneMapping,
        }}
      >
        <Scene />
      </ThreeCanvas>
      <Overlay />
    </AbsoluteFill>
  );
};
