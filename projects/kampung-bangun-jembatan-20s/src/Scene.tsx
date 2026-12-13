import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {NOINK} from '../vendor/templates/bridge/ink';
import {TONE, twoTone} from '../vendor/templates/bridge/shade';
import {FPS, clamp, mix, smoother, spanProgress} from './timeline';
import {createStandingActor, perform} from './linelessCast';

// Explainer 20 detik 9:16 gaya lineless: "Kampung Bangun".
// Kenapa papan datar patah saat anak berdiri di tengah, dan kenapa
// jembatan lengkung kuat: beban mengalir mengikuti lengkung ke tumpuan
// batu di dua tepi sungai. Semua gerak fungsi murni dari t = frame / FPS,
// random memakai seed tetap.

const matCache = new Map<string, THREE.MeshLambertMaterial>();
const mat = (color: string): THREE.MeshLambertMaterial => {
  let m = matCache.get(color);
  if (!m) {
    m = twoTone(new THREE.MeshLambertMaterial({color}));
    matCache.set(color, m);
  }
  return m;
};
const basic = (color: string, opacity = 1): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1});

function box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, ry = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cyl(rT: number, rB: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function sph(r: number, color: string, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cone(r: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 10): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const rng = (seed: number) => {
  let s = (seed * 2654435761) % 4294967296;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

// Geometri sungai & jembatan (satuan meter).
const WATER_Y = -0.34;
const BANK_Y = 0.03;
const SPAN = 1.7; // jembatan membentang x -1.7..1.7 di z = 0
const archY = (x: number) => 0.18 + 0.95 * (1 - (x / SPAN) * (x / SPAN));
const archAngle = (x: number) => Math.atan((-2 * 0.95 * x) / (SPAN * SPAN));
// Lendutan papan datar: sag maksimum 0.42 di tengah.
const sagAt = (t: number) => 0.42 * smoother(spanProgress(t, 4.6, 6.0));
const plankTopY = (x: number, t: number) =>
  0.24 - sagAt(t) * Math.max(0, 1 - (x / SPAN) * (x / SPAN));

interface Seg {m: THREE.Mesh; x: number; seed: number}
interface Tuft {g: THREE.Group; seed: number; big: boolean}
interface Palm {crown: THREE.Group; seed: number}
interface Ring {m: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; x: number; z: number; seed: number}
interface Foam {m: THREE.Mesh; x: number; seed: number; speed: number}
interface Drop {m: THREE.Mesh; vx: number; vy: number; vz: number; seed: number}
interface Bird {g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; seed: number; y: number; z: number; speed: number}
interface Fish {g: THREE.Group; x: number; z: number; period: number; offset: number}
interface Chicken {g: THREE.Group; head: THREE.Group; seed: number; x: number; z: number}
interface BuildPiece {m: THREE.Mesh; x: number; y: number; z: number; order: number; rotZ: number}
interface World {
  root: THREE.Group;
  plankSegs: Seg[];
  cracks: THREE.Mesh[];
  splash: Drop[];
  rings: Ring[];
  foam: Foam[];
  lilies: THREE.Mesh[];
  tufts: Tuft[];
  palms: Palm[];
  clouds: THREE.Group[];
  boat: THREE.Group;
  basket: THREE.Group;
  loadArrow: THREE.Group;
  abutments: BuildPiece[];
  archSegs: BuildPiece[];
  deckPlanks: BuildPiece[];
  posts: BuildPiece[];
  ropes: THREE.Group[];
  birds: Bird[];
  fish: Fish[];
  chickens: Chicken[];
  butterfly: {g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh};
  cat: {g: THREE.Group; legs: THREE.Mesh[]; tail: THREE.Group; head: THREE.Group};
  smoke: THREE.Mesh[];
  dust: THREE.Mesh[];
  sun: THREE.Mesh;
}

function buildHouse(x: number, z: number, s: number, wall: string, roofCol: string): THREE.Group {
  const g = new THREE.Group();
  // Rumah panggung: tiang, lantai, dinding bambu, atap pelana, jendela hangat.
  for (const [dx, dz] of [[-0.85, -0.6], [0.85, -0.6], [-0.85, 0.6], [0.85, 0.6], [0, -0.6], [0, 0.6]] as [number, number][]) {
    g.add(cyl(0.07, 0.09, 0.95, '#7a5a3c', dx, 0.48, dz, 8));
  }
  g.add(box(2.15, 0.14, 1.6, '#9c774e', 0, 1.0, 0));
  g.add(box(1.95, 1.25, 1.4, wall, 0, 1.7, 0));
  for (let i = 0; i < 5; i++) g.add(box(1.97, 0.05, 1.42, '#c8a165', 0, 1.22 + i * 0.26, 0));
  const roof = cone(1.72, 0.95, roofCol, 0, 2.82, 0, 4);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1, 0.82);
  g.add(roof);
  g.add(box(0.5, 0.85, 0.06, '#5a4632', -0.45, 1.55, 0.73));
  const win = box(0.52, 0.52, 0.06, '#ffd98a', 0.48, 1.82, 0.73);
  win.castShadow = false;
  g.add(win);
  g.add(box(0.56, 0.06, 0.08, '#5a4632', 0.48, 1.82, 0.75));
  g.add(box(0.06, 0.56, 0.08, '#5a4632', 0.48, 1.82, 0.75));
  // Tangga kecil + teras.
  for (let i = 0; i < 3; i++) g.add(box(0.62, 0.07, 0.24, '#8a6a44', -0.45, 0.78 - i * 0.3, 0.92 + i * 0.24));
  g.add(box(0.09, 0.75, 0.09, '#7a5a3c', 0.95, 1.35, 0.72));
  g.add(cyl(0.09, 0.11, 0.55, '#8a8f94', 0.62, 3.25, -0.25, 10)); // cerobong asap
  g.position.set(x, BANK_Y, z);
  g.scale.setScalar(s);
  return g;
}

function buildPalm(x: number, z: number, s: number, lean: number, seed: number): {g: THREE.Group; palm: Palm} {
  const g = new THREE.Group();
  let px = 0;
  let py = 0;
  for (let i = 0; i < 5; i++) {
    const seg = cyl(0.11 - i * 0.012, 0.14 - i * 0.012, 0.78, i % 2 ? '#8a6a44' : '#7a5a3c', px, py + 0.39, 0, 9);
    seg.rotation.z = lean;
    g.add(seg);
    px += Math.sin(-lean) * 0.74;
    py += Math.cos(lean) * 0.74;
  }
  const crown = new THREE.Group();
  crown.position.set(px, py + 0.1, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + seed;
    const frond = cone(0.17, 1.85, i % 2 ? '#4e9a52' : '#5cab5e', 0, 0, 0, 7);
    frond.scale.set(1, 1, 0.32);
    const holder = new THREE.Group();
    holder.rotation.y = a;
    frond.position.set(0.82, 0.28, 0);
    frond.rotation.z = -1.92; // menjuntai keluar-lalu-turun
    holder.add(frond);
    crown.add(holder);
  }
  crown.add(sph(0.15, '#8a6a44', 0.14, -0.16, 0.08), sph(0.13, '#7a5a3c', -0.15, -0.18, -0.05));
  g.add(crown);
  g.position.set(x, BANK_Y, z);
  g.scale.setScalar(s);
  return {g, palm: {crown, seed}};
}

function buildWorld(): World {
  const root = new THREE.Group();
  const R = rng(73);

  // ---- Latar: bukit hijau rendah (<=35% tinggi frame) + matahari pagi ----
  const hillCols = ['#7fb069', '#6da35c', '#8fbc72', '#649a58'];
  const hills: [number, number, number, number][] = [
    [-11, -19, 7.5, 3.4], [-4.5, -21, 8.5, 4.1], [3, -20, 8, 3.7], [10.5, -18.5, 7, 3.1], [0, -24, 11, 4.8],
  ];
  hills.forEach(([x, z, r, h], i) => {
    const hill = sph(r, hillCols[i % 4], x, -r + h, z);
    hill.castShadow = false;
    hill.receiveShadow = false;
    root.add(hill);
  });
  const sun = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), basic('#ffdf8a'));
  sun.position.set(-8.5, 9.5, -26);
  sun.layers.set(NOINK);
  root.add(sun);
  const sunGlow = new THREE.Mesh(new THREE.CircleGeometry(2.5, 32), basic('#ffeec2', 0.35));
  sunGlow.position.copy(sun.position).z -= 0.1;
  sunGlow.layers.set(NOINK);
  root.add(sunGlow);

  // ---- Tanah tepi sungai + dasar sungai + air ----
  for (const side of [-1, 1]) {
    const bank = box(7.4, 0.9, 38, '#69a854', side * (1.7 + 3.7), BANK_Y - 0.45, -5);
    bank.castShadow = false;
    root.add(bank);
    // Lereng tanah menuju air.
    const slope = box(0.85, 0.1, 38, '#8a6a44', side * 1.62, -0.2, -5);
    slope.rotation.z = side * 0.62;
    slope.castShadow = false;
    root.add(slope);
  }
  const bed = box(3.5, 0.12, 38, '#c9b183', 0, -0.92, -5);
  bed.castShadow = false;
  root.add(bed);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 38),
    twoTone(new THREE.MeshLambertMaterial({color: '#3fa7c4', transparent: true, opacity: 0.93}))
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER_Y, -5);
  water.receiveShadow = true;
  root.add(water);
  // Petak rumput terang + jalan tanah menuju jembatan.
  const patch = (w: number, d: number, c: string, x: number, z: number, y = 0.045) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(c));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, y, z);
    p.receiveShadow = true;
    root.add(p);
    return p;
  };
  patch(5.5, 7, '#77b95e', -4.4, -3.5);
  patch(5.5, 7, '#74b45b', 4.4, -3);
  patch(4.5, 5, '#7dc066', -4.2, 3.6);
  patch(4.5, 5, '#77b95e', 4.2, 3.8);
  patch(2.6, 1.25, '#c9a86e', -3.05, 0); // jalan tanah kiri
  patch(2.6, 1.25, '#c9a86e', 3.05, 0); // jalan tanah kanan
  patch(1.5, 0.9, '#bfa068', -2.5, 1.15, 0.05);
  patch(1.5, 0.9, '#bfa068', 2.6, 1.05, 0.05);

  // Batu-batu di sungai + tepi.
  for (let i = 0; i < 22; i++) {
    const inRiver = i < 13;
    const x = inRiver ? -1.45 + R() * 2.9 : (R() > 0.5 ? 1 : -1) * (1.85 + R() * 2.6);
    const z = -8 + R() * 15;
    if (Math.abs(z) < 0.85 && Math.abs(x) < 2.1) continue;
    const r = 0.13 + R() * 0.24;
    const st = sph(r, i % 3 ? '#9aa3a8' : '#8b949a', x, inRiver ? WATER_Y - r * 0.35 : BANK_Y + r * 0.4, z);
    st.scale.y = 0.68;
    root.add(st);
  }
  // Daun teratai mengambang.
  const lilies: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const l = cyl(0.2 + R() * 0.14, 0.2 + R() * 0.14, 0.03, '#4e9a52', -1.3 + R() * 2.6, WATER_Y + 0.02, -6.5 + R() * 11, 12);
    l.castShadow = false;
    if (Math.abs(l.position.z) < 1.1) l.position.z += 2.2;
    root.add(l);
    lilies.push(l);
  }
  lilies.push(sph(0.09, '#f2a7c3', lilies[0].position.x, WATER_Y + 0.1, lilies[0].position.z));

  // Garis busa arus bergerak ke +z (ke arah kamera).
  const foam: Foam[] = [];
  for (let i = 0; i < 26; i++) {
    const f = box(0.035 + R() * 0.05, 0.015, 0.22 + R() * 0.34, '#bfe6f2', 0, WATER_Y + 0.018, 0);
    f.castShadow = false;
    f.receiveShadow = false;
    (f.material as THREE.Material) = basic('#bfe6f2', 0.55);
    f.layers.set(NOINK);
    root.add(f);
    foam.push({m: f, x: -1.55 + R() * 3.1, seed: R(), speed: 0.55 + R() * 0.5});
  }
  // Riak cincin membesar di permukaan air.
  const rings: Ring[] = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 36),
      new THREE.MeshBasicMaterial({color: '#dff4fa', transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide})
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = WATER_Y + 0.025;
    m.layers.set(NOINK);
    root.add(m);
    rings.push({m, x: -1.35 + R() * 2.7, z: -7 + R() * 13, seed: R()});
  }

  // ---- Kampung: rumah panggung, palem, semak, pagar, jemuran ----
  root.add(buildHouse(-4.05, -4.1, 1.18, '#e8cf9f', '#b8543e'));
  root.add(buildHouse(4.35, -5.4, 0.92, '#dcc493', '#9c4a34'));
  root.add(buildHouse(-5.3, -8.6, 0.85, '#e2c892', '#a85a3a'));
  const palms: Palm[] = [];
  const palmSpots: [number, number, number, number][] = [
    [-4.55, -1.6, 1.25, 0.14], [4.6, -2.7, 1.15, -0.12], [-3.55, -6.8, 1.0, 0.1],
    [3.8, -8.2, 1.05, -0.16], [5.1, 2.6, 0.95, -0.1], [-5.2, 2.9, 0.9, 0.12],
  ];
  palmSpots.forEach(([x, z, s, lean], i) => {
    const {g, palm} = buildPalm(x, z, s, lean, i * 1.7);
    root.add(g);
    palms.push(palm);
  });
  // Semak + bunga.
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (2.3 + R() * 2.9);
    const z = -7.5 + R() * 12;
    if (Math.abs(z) < 1.0 && Math.abs(x) < 3.4) continue;
    const bush = sph(0.32 + R() * 0.3, i % 3 ? '#5cab5e' : '#4e9a52', x, BANK_Y + 0.3, z);
    bush.scale.y = 0.78;
    root.add(bush);
    for (let k = 0; k < 3; k++) {
      root.add(sph(0.055, ['#f2762e', '#f2a7c3', '#ffd23f'][k], x + (R() - 0.5) * 0.55, BANK_Y + 0.48 + R() * 0.2, z + (R() - 0.5) * 0.55));
    }
  }
  // Pagar bambu dua tepi + jemuran dekat rumah kiri.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      root.add(cyl(0.035, 0.04, 0.62, '#c8a165', side * 2.15, BANK_Y + 0.31, -3.4 + i * 0.62, 7));
      root.add(cyl(0.035, 0.04, 0.62, '#c8a165', side * 2.15, BANK_Y + 0.31, 1.6 + i * 0.62, 7));
    }
    const rail1 = cyl(0.025, 0.025, 3.2, '#b8935a', side * 2.15, BANK_Y + 0.5, -1.85, 7);
    rail1.rotation.x = Math.PI / 2;
    const rail2 = cyl(0.025, 0.025, 3.2, '#b8935a', side * 2.15, BANK_Y + 0.5, 3.15, 7);
    rail2.rotation.x = Math.PI / 2;
    root.add(rail1, rail2);
  }
  const laundry = new THREE.Group();
  laundry.add(cyl(0.04, 0.05, 1.5, '#8a6a44', -0.85, 0.75, 0, 7), cyl(0.04, 0.05, 1.5, '#8a6a44', 0.85, 0.75, 0, 7));
  const line = cyl(0.012, 0.012, 1.7, '#f7f3ea', 0, 1.46, 0, 5);
  line.rotation.z = Math.PI / 2;
  laundry.add(line);
  ['#f2762e', '#3f8fd2', '#f2a7c3'].forEach((c, i) => {
    laundry.add(box(0.42, 0.55, 0.03, c, -0.52 + i * 0.52, 1.16, 0));
  });
  laundry.position.set(-3.6, BANK_Y, -2.15);
  laundry.rotation.y = 0.35;
  root.add(laundry);
  // Asap dapur dari cerobong rumah kiri.
  const smoke: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const sm = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), basic('#ffffff', 0.5));
    sm.layers.set(NOINK);
    root.add(sm);
    smoke.push(sm);
  }

  // ---- Rumpun rumput bergoyang + rumput foreground besar di sudut bawah ----
  const tufts: Tuft[] = [];
  const makeTuft = (x: number, z: number, s: number, big: boolean) => {
    const g = new THREE.Group();
    const blades = big ? 7 : 4;
    for (let i = 0; i < blades; i++) {
      const b = cone(0.05 * s, (0.42 + R() * 0.3) * s, i % 2 ? '#5cab5e' : '#6fbc62',
        (R() - 0.5) * 0.3 * s, 0.24 * s, (R() - 0.5) * 0.3 * s, 6);
      b.rotation.z = (R() - 0.5) * 0.55;
      b.rotation.x = (R() - 0.5) * 0.4;
      b.castShadow = false;
      g.add(b);
    }
    g.position.set(x, BANK_Y, z);
    root.add(g);
    tufts.push({g, seed: R() * 10, big});
  };
  for (let i = 0; i < 64; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (1.85 + R() * 3.6);
    const z = -8 + R() * 14.5;
    if (Math.abs(z) < 0.8 && Math.abs(x) < 3.6) continue; // jalan tanah bebas
    makeTuft(x, z, 0.8 + R() * 0.7, false);
  }
  // Foreground: rumpun besar membingkai sudut bawah frame.
  makeTuft(-2.85, 5.6, 2.5, true);
  makeTuft(-2.15, 6.1, 2.0, true);
  makeTuft(2.9, 5.7, 2.6, true);
  makeTuft(2.2, 6.2, 1.9, true);
  makeTuft(-3.4, 4.9, 1.7, true);
  makeTuft(3.45, 4.8, 1.7, true);

  // ---- Perahu kayu bobbing di sungai belakang ----
  const boat = new THREE.Group();
  const hull = box(0.72, 0.34, 2.3, '#9c5a34', 0, 0.12, 0);
  boat.add(hull);
  const bow = cone(0.36, 0.85, '#8a4f2c', 0, 0.14, 1.5, 4);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.55);
  const stern = cone(0.36, 0.7, '#8a4f2c', 0, 0.14, -1.42, 4);
  stern.rotation.x = -Math.PI / 2;
  stern.rotation.y = Math.PI / 4;
  stern.scale.set(1, 1, 0.55);
  boat.add(bow, stern);
  boat.add(box(0.6, 0.06, 0.3, '#c8a165', 0, 0.3, 0.45), box(0.6, 0.06, 0.3, '#c8a165', 0, 0.3, -0.5));
  boat.add(box(0.78, 0.07, 2.36, '#b8703e', 0, 0.31, 0));
  const paddle = cyl(0.025, 0.025, 1.15, '#8a6a44', 0.42, 0.42, -0.2, 7);
  paddle.rotation.z = 0.7;
  paddle.rotation.x = 0.4;
  boat.add(paddle);
  boat.add(sph(0.17, '#f2762e', -0.12, 0.42, 0.85)); // labu di perahu
  boat.position.set(0.95, WATER_Y + 0.02, -4.7);
  boat.rotation.y = 0.16;
  root.add(boat);

  // ---- Papan datar 7 segmen + retak + keranjang anak ----
  const plankSegs: Seg[] = [];
  const woodCols = ['#b87f4a', '#a9713f', '#c28a52', '#b37a44'];
  for (let i = 0; i < 7; i++) {
    const x = -1.56 + i * 0.52;
    const m = box(0.54, 0.09, 0.82, woodCols[i % 4], x, 0.2, 0);
    root.add(m);
    plankSegs.push({m, x, seed: R()});
    // Garis serat kayu di atas tiap segmen (anak mesh, ikut menekuk/patah).
    const grain = box(0.46, 0.012, 0.05, '#8a5a30', 0, 0.051, -0.22 + (i % 3) * 0.2);
    grain.castShadow = false;
    m.add(grain);
  }
  const cracks: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const c = box(0.035, 0.02, 0.34, '#4a2f18', -0.28 + i * 0.11, 0.26, (i % 2 ? 0.14 : -0.13));
    c.rotation.y = (i % 2 ? 1 : -1) * 0.7;
    c.castShadow = false;
    c.visible = false;
    root.add(c);
    cracks.push(c);
  }
  const basket = new THREE.Group();
  basket.add(cyl(0.21, 0.15, 0.26, '#c8a165', 0, 0.13, 0, 11));
  basket.add(cyl(0.225, 0.225, 0.05, '#a87f45', 0, 0.27, 0, 11));
  basket.add(sph(0.09, '#f2762e', -0.07, 0.32, 0.03), sph(0.085, '#e4572e', 0.08, 0.33, -0.04), sph(0.08, '#ffd23f', 0, 0.36, 0.08));
  root.add(basket);

  // Cipratan air saat anak jatuh.
  const splash: Drop[] = [];
  for (let i = 0; i < 38; i++) {
    const d = sph(0.045 + R() * 0.05, '#bfe9f7', 0, -10, 0);
    d.castShadow = false;
    (d.material as THREE.Material) = basic('#cdeffb', 0.92);
    d.layers.set(NOINK);
    root.add(d);
    const a = R() * Math.PI * 2;
    const sp = 0.7 + R() * 1.5;
    splash.push({m: d, vx: Math.cos(a) * sp, vy: 2.1 + R() * 1.9, vz: Math.sin(a) * sp * 0.8, seed: R()});
  }

  // Panah beban oranye menunjuk ke bawah (beat penjelasan).
  const loadArrow = new THREE.Group();
  const shaft = cyl(0.11, 0.11, 0.95, '#f2762e', 0, 0.42, 0, 12);
  const head = cone(0.34, 0.62, '#e4572e', 0, -0.32, 0, 14);
  head.rotation.x = Math.PI;
  loadArrow.add(shaft, head);
  loadArrow.add(sph(0.2, '#ffd23f', 0, 1.05, 0)); // beban di atas panah
  loadArrow.visible = false;
  root.add(loadArrow);

  // ---- Jembatan lengkung: tumpuan batu, rusuk lengkung, dek, pagar tali ----
  const abutments: BuildPiece[] = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        const x = side * (1.82 + col * 0.34);
        const y = -0.55 + row * 0.34;
        const m = box(0.42, 0.32, 1.15, row % 2 ? '#9aa3a8' : '#aeb6bc', x, y, 0);
        m.visible = false;
        root.add(m);
        abutments.push({m, x, y, z: 0, order: row * 2 + col, rotZ: (R() - 0.5) * 0.06});
      }
    }
    const cap = box(0.95, 0.16, 1.25, '#8b949a', side * 1.98, 0.16, 0);
    cap.visible = false;
    root.add(cap);
    abutments.push({m: cap, x: side * 1.98, y: 0.16, z: 0, order: 6, rotZ: 0});
  }
  const archSegs: BuildPiece[] = [];
  for (const zSide of [-0.44, 0.44]) {
    for (let i = 0; i < 11; i++) {
      const x = -1.55 + i * 0.31;
      const y = archY(x) - 0.14;
      const m = box(0.36, 0.2, 0.14, i % 2 ? '#9c5a34' : '#a9713f', x, y, zSide);
      m.rotation.z = archAngle(x);
      m.visible = false;
      root.add(m);
      // Urutan muncul: dari dua tepi menuju tengah.
      archSegs.push({m, x, y, z: zSide, order: Math.abs(i - 5), rotZ: archAngle(x)});
    }
  }
  const deckPlanks: BuildPiece[] = [];
  for (let i = 0; i < 13; i++) {
    const x = -1.62 + i * 0.27;
    const y = archY(x) + 0.02;
    const m = box(0.29, 0.08, 1.08, woodCols[i % 4], x, y, 0);
    m.rotation.z = archAngle(x);
    m.visible = false;
    root.add(m);
    deckPlanks.push({m, x, y, z: 0, order: i, rotZ: archAngle(x)});
  }
  const posts: BuildPiece[] = [];
  const postXs = [-1.5, -0.75, 0, 0.75, 1.5];
  for (const zSide of [-0.5, 0.5]) {
    postXs.forEach((x, i) => {
      const y = archY(x) + 0.38;
      const m = cyl(0.045, 0.055, 0.72, '#8a5a30', x, y, zSide, 9);
      m.visible = false;
      root.add(m);
      posts.push({m, x, y, z: zSide, order: i + (zSide > 0 ? 0 : 2), rotZ: 0});
      const knob = sph(0.07, '#c8551d', x, y + 0.4, zSide);
      knob.visible = false;
      root.add(knob);
      posts.push({m: knob, x, y: y + 0.4, z: zSide, order: i + (zSide > 0 ? 0 : 2), rotZ: 0});
    });
  }
  // Tali pagar melengkung antar tiang (segmen silinder mengikuti sag kecil).
  const ropes: THREE.Group[] = [];
  for (const zSide of [-0.5, 0.5]) {
    const g = new THREE.Group();
    for (let i = 0; i < postXs.length - 1; i++) {
      const x0 = postXs[i];
      const x1 = postXs[i + 1];
      for (let k = 0; k < 5; k++) {
        const u0 = k / 5;
        const u1 = (k + 1) / 5;
        const sag = (u: number) => Math.sin(u * Math.PI) * 0.09;
        const p0 = new THREE.Vector3(mix(x0, x1, u0), archY(mix(x0, x1, u0)) + 0.72 - sag(u0), zSide);
        const p1 = new THREE.Vector3(mix(x0, x1, u1), archY(mix(x0, x1, u1)) + 0.72 - sag(u1), zSide);
        const len = p0.distanceTo(p1);
        const seg = cyl(0.028, 0.028, len, '#d9b878', 0, 0, 0, 7);
        seg.position.copy(p0).add(p1).multiplyScalar(0.5);
        seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
        seg.castShadow = false;
        g.add(seg);
      }
    }
    g.visible = false;
    root.add(g);
    ropes.push(g);
  }
  // Debu pembangunan.
  const dust: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const d = sph(0.16 + R() * 0.16, '#e3d3ae', 0, -10, 0);
    d.castShadow = false;
    (d.material as THREE.Material) = basic('#e8dcc0', 0.55);
    d.layers.set(NOINK);
    d.visible = false;
    root.add(d);
    dust.push(d);
  }

  // ---- Kehidupan: awan, burung, ikan, kupu-kupu, ayam, kucing ----
  const clouds: THREE.Group[] = [];
  const cloud = (x: number, y: number, z: number, s: number) => {
    const g = new THREE.Group();
    const cm = basic('#ffffff', 0.95);
    for (const [dx, dy, r] of [[0, 0, 1.05], [0.95, -0.1, 0.72], [-0.95, -0.12, 0.68], [0.3, 0.28, 0.62]] as [number, number, number][]) {
      const sm = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), cm);
      sm.position.set(dx, dy, 0);
      sm.scale.y = 0.52;
      sm.layers.set(NOINK);
      g.add(sm);
    }
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    root.add(g);
    clouds.push(g);
  };
  cloud(-6, 10.5, -16, 1.6);
  cloud(5, 12, -19, 2.0);
  cloud(-0.5, 13.5, -23, 2.4);
  cloud(8.5, 9.5, -14, 1.2);

  const birds: Bird[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const body = sph(0.13, '#3c4a5a', 0, 0, 0);
    body.scale.set(1.7, 0.85, 0.85);
    const beak = cone(0.05, 0.16, '#f2b134', 0.28, 0.02, 0, 7);
    beak.rotation.z = -Math.PI / 2;
    const wl = box(0.34, 0.03, 0.62, '#4a5a6e', -0.02, 0.05, -0.36);
    const wr = box(0.34, 0.03, 0.62, '#4a5a6e', -0.02, 0.05, 0.36);
    wl.castShadow = wr.castShadow = false;
    g.add(body, beak, wl, wr);
    root.add(g);
    birds.push({g, wl, wr, seed: i * 7.3, y: 6.4 + i * 0.8, z: -9 - i * 1.6, speed: 0.55 + i * 0.12});
  }
  const fish: Fish[] = [];
  const fishSpots: [number, number, number, number][] = [
    [-0.85, 3.1, 4.7, 1.2], [0.75, -2.6, 5.9, 3.4], [-0.4, -6.2, 6.8, 0.4],
  ];
  for (const [x, z, period, offset] of fishSpots) {
    const g = new THREE.Group();
    const body = sph(0.16, '#f28c4a', 0, 0, 0);
    body.scale.set(1.9, 0.95, 0.55);
    const tail = cone(0.13, 0.24, '#e4572e', -0.36, 0, 0, 4);
    tail.rotation.z = Math.PI / 2;
    tail.scale.z = 0.35;
    g.add(body, tail, sph(0.035, '#26221e', 0.2, 0.05, 0.08));
    g.visible = false;
    root.add(g);
    fish.push({g, x, z, period, offset});
  }
  const butterflyG = new THREE.Group();
  const bwL = box(0.2, 0.015, 0.15, '#f2a7c3', 0, 0, -0.1);
  const bwR = box(0.2, 0.015, 0.15, '#c94f6d', 0, 0, 0.1);
  bwL.castShadow = bwR.castShadow = false;
  butterflyG.add(bwL, bwR, sph(0.035, '#3c2a20', 0, 0, 0));
  root.add(butterflyG);

  const chickens: Chicken[] = [];
  const chickenSpots: [number, number][] = [[-3.35, 2.3], [3.6, 2.0]];
  chickenSpots.forEach(([x, z], i) => {
    const g = new THREE.Group();
    const body = sph(0.21, i ? '#f2e7d3' : '#e8d8b8', 0, 0.3, 0);
    body.scale.set(1.25, 1, 0.9);
    const tail = cone(0.13, 0.34, '#c8551d', -0.27, 0.48, 0, 7);
    tail.rotation.z = 0.8;
    const head = new THREE.Group();
    head.position.set(0.24, 0.52, 0);
    head.add(sph(0.115, '#f7f3ea', 0, 0, 0));
    const beak = cone(0.045, 0.14, '#f2b134', 0.15, -0.02, 0, 7);
    beak.rotation.z = -Math.PI / 2;
    head.add(beak, sph(0.055, '#e4572e', -0.02, 0.13, 0));
    g.add(body, tail, head);
    g.add(cyl(0.015, 0.015, 0.2, '#f2b134', 0.06, 0.1, 0.07, 5), cyl(0.015, 0.015, 0.2, '#f2b134', 0.06, 0.1, -0.07, 5));
    g.position.set(x, BANK_Y, z);
    root.add(g);
    chickens.push({g, head, seed: i * 3.1, x, z});
  });

  // Kucing oranye 3D sederhana yang ikut menyeberang di akhir.
  const catG = new THREE.Group();
  const catBody = sph(0.24, '#f28c4a', 0, 0.34, 0);
  catBody.scale.set(1.55, 0.95, 0.85);
  catG.add(catBody);
  for (let i = 0; i < 3; i++) catG.add(box(0.07, 0.3, 0.42, '#d96f2e', -0.16 + i * 0.17, 0.4, 0));
  const catHead = new THREE.Group();
  catHead.position.set(0.42, 0.5, 0);
  catHead.add(sph(0.19, '#f28c4a', 0, 0, 0));
  catHead.add(cone(0.07, 0.16, '#f28c4a', -0.05, 0.2, 0.11, 7), cone(0.07, 0.16, '#f28c4a', -0.05, 0.2, -0.11, 7));
  catHead.add(sph(0.032, '#26221e', 0.16, 0.04, 0.08), sph(0.032, '#26221e', 0.16, 0.04, -0.08));
  catHead.add(sph(0.035, '#c94f6d', 0.19, -0.04, 0));
  catG.add(catHead);
  const catLegs: THREE.Mesh[] = [];
  for (const [dx, dz] of [[0.24, 0.13], [0.24, -0.13], [-0.24, 0.13], [-0.24, -0.13]] as [number, number][]) {
    const leg = cyl(0.045, 0.04, 0.34, '#e87f3a', dx, 0.17, dz, 8);
    catG.add(leg);
    catLegs.push(leg);
  }
  const catTail = new THREE.Group();
  catTail.position.set(-0.38, 0.44, 0);
  const tailSeg = cyl(0.04, 0.03, 0.52, '#f28c4a', -0.14, 0.2, 0, 8);
  tailSeg.rotation.z = 0.65;
  catTail.add(tailSeg, sph(0.055, '#f7f3ea', -0.3, 0.42, 0));
  catG.add(catTail);
  catG.visible = false;
  root.add(catG);

  return {
    root, plankSegs, cracks, splash, rings, foam, lilies, tufts, palms, clouds,
    boat, basket, loadArrow, abutments, archSegs, deckPlanks, posts, ropes,
    birds, fish, chickens,
    butterfly: {g: butterflyG, wl: bwL, wr: bwR},
    cat: {g: catG, legs: catLegs, tail: catTail, head: catHead},
    smoke, dust, sun,
  };
}

// Kamera: rendah di rumput awal, push-in saat papan patah, naik saat
// jembatan lengkung jadi, lalu mundur untuk penyeberangan akhir.
const CAM_KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [-0.7, 2.5, 16.2], [0, 1.35, 0]],
  [3.9, [-0.35, 2.8, 14.8], [0, 1.2, 0]],
  [6.4, [0.25, 2.9, 13.7], [0, 1.0, 0]],
  [8.4, [0, 3.3, 15.0], [0, 1.15, 0]],
  [12, [-0.55, 3.8, 15.8], [0, 1.35, 0]],
  [15.5, [0.45, 4.2, 16.2], [0, 1.5, 0]],
  [17.4, [0, 3.6, 14.9], [0, 1.4, 0]],
  [20, [0, 4.0, 16.4], [0, 1.55, 0]],
];
function camAt(t: number): {pos: [number, number, number]; look: [number, number, number]} {
  for (let i = 1; i < CAM_KEYS.length; i++) {
    if (t <= CAM_KEYS[i][0]) {
      const [t1, p1, l1] = CAM_KEYS[i];
      const [t0, p0, l0] = CAM_KEYS[i - 1];
      const u = smoother(spanProgress(t, t0, t1));
      return {
        pos: [mix(p0[0], p1[0], u), mix(p0[1], p1[1], u), mix(p0[2], p1[2], u)],
        look: [mix(l0[0], l1[0], u), mix(l0[1], l1[1], u), mix(l0[2], l1[2], u)],
      };
    }
  }
  const last = CAM_KEYS[CAM_KEYS.length - 1];
  return {pos: last[1], look: last[2]};
}

// Posisi anak sepanjang cerita + amplitudo jalan + bayangan tanah.
function childAt(t: number): {pos: [number, number, number]; walk: number; shadow: number; squash: number} {
  if (t < 3.9) {
    // Menunggu di tepi kiri, mengayun keranjang, antisipasi melangkah.
    const bounce = Math.max(0, Math.sin(t * 3.2)) * 0.03 * spanProgress(t, 3.2, 3.9);
    return {pos: [-2.38, BANK_Y + bounce, 0.18], walk: 0, shadow: 0.42, squash: 0};
  }
  if (t < 6.55) {
    // Jalan di papan datar menuju tengah (3.9-6.1), lalu berhenti cemas.
    const u = smoother(spanProgress(t, 3.9, 6.1));
    const x = mix(-2.38, 0, u);
    const z = mix(0.18, 0, u);
    const onPlank = clamp(spanProgress(x, -2.0, -1.7));
    const y = mix(BANK_Y, plankTopY(x, t) + 0.05, onPlank);
    const walking = t < 6.1 ? Math.sin(clamp(spanProgress(t, 3.9, 6.1)) * Math.PI) : 0;
    const tremble = t > 6.1 ? Math.sin(t * 42) * 0.012 : 0;
    return {pos: [x, y + tremble, z], walk: walking, shadow: 0.3, squash: 0};
  }
  if (t < 6.95) {
    // Patah! Anak jatuh ke air dangkal.
    const u = clamp(spanProgress(t, 6.55, 6.95));
    const y = mix(plankTopY(0, 6.55) + 0.05, -0.78, u * u);
    return {pos: [mix(0, 0.14, u), y, mix(0, 0.22, u)], walk: 0, shadow: 0.12, squash: 0};
  }
  if (t < 8.6) {
    // Duduk basah di air dangkal, menggigil.
    const bob = Math.sin(t * 5.5) * 0.02;
    return {pos: [0.14, -0.78 + bob, 0.22], walk: 0, shadow: 0.1, squash: 0.06};
  }
  if (t < 9.8) {
    // Naik ke tepi kiri (8.6-9.8) dengan lengkung kecil.
    const u = smoother(spanProgress(t, 8.6, 9.8));
    const x = mix(0.14, -2.25, u);
    const y = mix(-0.78, BANK_Y, u) + Math.sin(u * Math.PI) * 0.34;
    return {pos: [x, y, mix(0.22, 0.85, u)], walk: Math.sin(u * Math.PI) * 0.7, shadow: 0.3, squash: 0};
  }
  if (t < 17) {
    // Menonton pembangunan dari tepi kiri, sesekali melompat kecil semangat.
    const hop = t > 14.6 && t < 15.3 ? Math.sin(spanProgress(t, 14.6, 15.3) * Math.PI) * 0.14 : 0;
    return {pos: [-2.25, BANK_Y + hop, 0.85], walk: 0, shadow: 0.42, squash: 0};
  }
  if (t < 19.3) {
    // Menyeberang lagi mengikuti lengkung (17-19.3) + lompat kecil di puncak.
    const u = smoother(spanProgress(t, 17, 19.3));
    const x = mix(-2.25, 2.3, u);
    const onBridge = clamp(spanProgress(2.05 - Math.abs(x), 0, 0.35));
    const deckY = archY(clamp(x, -SPAN, SPAN)) + 0.06;
    let y = mix(BANK_Y, deckY, onBridge);
    let squash = 0;
    if (t > 18.05 && t < 18.3) squash = Math.sin(spanProgress(t, 18.05, 18.3) * Math.PI) * 0.12; // antisipasi
    if (t >= 18.3 && t < 18.85) y += Math.sin(spanProgress(t, 18.3, 18.85) * Math.PI) * 0.34; // lompat
    if (t >= 18.85 && t < 19.05) squash = Math.sin(spanProgress(t, 18.85, 19.05) * Math.PI) * 0.1; // mendarat
    return {pos: [x, y, mix(0.85, 0, clamp(spanProgress(t, 17, 17.6)))], walk: Math.sin(clamp(spanProgress(t, 17, 19.3)) * Math.PI), shadow: 0.3, squash};
  }
  const cheer = Math.abs(Math.sin((t - 19.3) * 6.5)) * 0.09;
  return {pos: [2.3, BANK_Y + cheer, 0.35], walk: 0, shadow: 0.42, squash: 0};
}

function Scene() {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const {scene, camera, gl, advance} = useThree();
  const ready = useMemo(() => delayRender(`jembatan frame ${frame}`), [frame]);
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
  const mandor = useMemo(() => createStandingActor('mandor'), []);
  const istri = useMemo(() => createStandingActor('istri_kampung'), []);
  const anak = useMemo(() => createStandingActor('anak_kampung'), []);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);

  const cam = camera as THREE.PerspectiveCamera;
  const ck = camAt(t);
  // Guncangan kamera saat papan patah (6.55).
  const shake = t > 6.55 && t < 7.6 ? Math.exp(-(t - 6.55) * 3.2) * 0.085 : 0;
  cam.position.set(ck.pos[0] + Math.sin(t * 49) * shake, ck.pos[1] + Math.cos(t * 57) * shake, ck.pos[2]);
  cam.fov = 50;
  cam.near = 0.1;
  cam.far = 160;
  cam.lookAt(ck.look[0], ck.look[1], ck.look[2]);
  cam.updateProjectionMatrix();
  cam.layers.enable(NOINK);

  scene.fog = new THREE.Fog(new THREE.Color('#dcefe0'), 27, 78);
  gl.setClearColor(new THREE.Color('#bfe6f2'));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  TONE.uLitCol.value.set(1.42, 1.36, 1.22);
  TONE.uShadeCol.value.set(0.64, 0.68, 0.8);
  sunTarget.position.set(0, 1, 0);
  sunTarget.updateMatrixWorld();

  // ---------- Dunia hidup tiap frame ----------
  world.foam.forEach((f) => {
    f.m.position.set(f.x + Math.sin(t * 0.9 + f.seed * 9) * 0.08, WATER_Y + 0.018, -9.5 + ((f.seed * 19 + t * f.speed) % 19));
  });
  world.rings.forEach((r, i) => {
    const splashRing = i < 3 && t > 6.9 && t < 9.0;
    const phase = splashRing ? ((t - 6.9) * 0.85 + i / 3) % 1 : (t * 0.2 + r.seed) % 1;
    const s = splashRing ? 0.35 + phase * 1.5 : 0.22 + phase * 0.95;
    r.m.position.x = splashRing ? 0.14 : r.x;
    r.m.position.z = splashRing ? 0.22 : r.z;
    r.m.scale.set(s, s, s);
    r.m.material.opacity = (1 - phase) * (splashRing ? 0.75 : 0.42);
  });
  world.lilies.forEach((l, i) => {
    l.position.y = WATER_Y + 0.02 + Math.sin(t * 1.7 + i * 1.9) * 0.018;
    l.rotation.y = Math.sin(t * 0.4 + i) * 0.25;
  });
  world.tufts.forEach((tu) => {
    tu.g.rotation.z = Math.sin(t * 2.2 + tu.seed) * (tu.big ? 0.04 : 0.075);
    tu.g.rotation.x = Math.cos(t * 1.8 + tu.seed * 1.3) * 0.045;
  });
  world.palms.forEach((p) => {
    p.crown.rotation.z = Math.sin(t * 1.35 + p.seed) * 0.05;
    p.crown.rotation.x = Math.cos(t * 1.1 + p.seed * 2) * 0.04;
  });
  const cloudBase = [-6, 5, -0.5, 8.5];
  world.clouds.forEach((c, i) => {
    c.position.x = cloudBase[i] + Math.sin(t * 0.07 + i * 2.1) * 1.1 + t * 0.05;
  });
  world.boat.position.y = WATER_Y + 0.02 + Math.sin(t * 1.8) * 0.045;
  world.boat.position.z = -4.7 + Math.sin(t * 0.32) * 0.4;
  world.boat.rotation.z = Math.sin(t * 1.5) * 0.045;
  world.boat.rotation.x = Math.cos(t * 1.25) * 0.03;
  world.birds.forEach((b) => {
    const x = -9.5 + ((t * b.speed + b.seed) % 19);
    b.g.position.set(x, b.y + Math.sin(t * 1.6 + b.seed) * 0.3, b.z);
    const flap = Math.sin(t * 13 + b.seed * 3) * 0.72;
    b.wl.rotation.x = flap;
    b.wr.rotation.x = -flap;
  });
  world.fish.forEach((f) => {
    const u = ((t + f.offset) % f.period) / 0.85;
    f.g.visible = u < 1;
    if (u < 1) {
      f.g.position.set(f.x + (u - 0.5) * 0.85, WATER_Y + Math.sin(u * Math.PI) * 0.78, f.z);
      f.g.rotation.z = mix(0.95, -0.95, u);
    }
  });
  const bf = world.butterfly;
  bf.g.position.set(3.05 + Math.sin(t * 0.85) * 0.6, 1.2 + Math.sin(t * 2.6) * 0.22, 1.85 + Math.cos(t * 0.7) * 0.5);
  bf.g.rotation.y = -t * 0.85;
  const bfFlap = Math.sin(t * 26) * 0.95;
  bf.wl.rotation.x = bfFlap;
  bf.wr.rotation.x = -bfFlap;
  world.chickens.forEach((c) => {
    c.g.position.x = c.x + Math.sin(t * 0.38 + c.seed) * 0.34;
    c.g.position.z = c.z + Math.cos(t * 0.3 + c.seed) * 0.22;
    c.g.rotation.y = Math.sin(t * 0.38 + c.seed) > 0 ? 0.25 : Math.PI - 0.25;
    c.head.rotation.z = -Math.pow(Math.max(0, Math.sin(t * 2.3 + c.seed)), 3) * 0.75;
  });
  world.smoke.forEach((sm, i) => {
    const u = (t * 0.22 + i / world.smoke.length) % 1;
    sm.position.set(-3.32 + u * 0.75 + Math.sin(t + i) * 0.06, 4.25 + u * 1.7, -4.4);
    const s = 0.65 + u * 1.9;
    sm.scale.set(s, s * 0.82, s);
    (sm.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - u);
  });
  world.sun.scale.setScalar(1 + Math.sin(t * 1.4) * 0.03);

  // ---------- Papan datar: dipasang melayang, menekuk, retak, patah ----------
  const install = smoother(spanProgress(t, 1.6, 3.0));
  const installY = (1 - install) * 2.35
    + (t > 3.0 && t < 3.55 ? Math.sin(spanProgress(t, 3.0, 3.55) * Math.PI * 2) * 0.035 * (1 - spanProgress(t, 3.0, 3.55)) : 0);
  const sag = sagAt(t);
  const cleanup = smoother(spanProgress(t, 11.2, 12.0));
  world.plankSegs.forEach((seg) => {
    const profile = Math.max(0, 1 - (seg.x / SPAN) * (seg.x / SPAN));
    const breakDelay = (0.5 - Math.abs(seg.x) / 3.4) * 0.14;
    const fall = clamp(spanProgress(t, 6.55 + breakDelay, 7.15 + breakDelay));
    const fe = fall * fall;
    const bob = fall >= 1 ? Math.sin(t * 2.1 + seg.seed * 7) * 0.03 : 0;
    const restY = WATER_Y + 0.01 + bob;
    const y = mix(0.2 - sag * profile + installY, restY, fe) - cleanup * 0.85;
    seg.m.position.set(
      seg.x + Math.sign(seg.x) * fe * 0.3,
      y,
      fe * (0.32 + seg.seed * 0.25)
    );
    seg.m.rotation.z = Math.atan((2 * sag * seg.x) / (SPAN * SPAN)) * (1 - fe)
      + Math.sign(seg.x) * fe * 0.82 + (1 - install) * 0.07;
    seg.m.rotation.x = fe * (seg.seed - 0.5) * 0.35;
    const sc = Math.max(0.01, 1 - cleanup);
    seg.m.scale.set(sc, sc, sc);
    seg.m.visible = t >= 1.55 && cleanup < 0.98;
  });
  world.cracks.forEach((c, i) => {
    const on = spanProgress(t, 5.5 + i * 0.09, 5.95 + i * 0.09) * (1 - spanProgress(t, 6.5, 6.65));
    c.visible = on > 0.04;
    c.scale.set(1, 1, Math.max(0.05, on));
    c.position.y = plankTopY(c.position.x, t) + 0.015;
  });
  // Cipratan 6.95-7.85.
  world.splash.forEach((d) => {
    const u = t - 6.92 - d.seed * 0.12;
    d.m.visible = u > 0 && u < 0.95;
    if (d.m.visible) {
      d.m.position.set(0.14 + d.vx * u, WATER_Y + 0.06 + d.vy * u - 4.4 * u * u, 0.22 + d.vz * u);
      const s = 1 - u * 0.55;
      d.m.scale.set(s, s * 1.35, s);
    }
  });
  // Keranjang: dibawa anak, jatuh, lalu hanyut ke +z.
  const child = childAt(t);
  if (t < 6.55) {
    world.basket.position.set(child.pos[0] + 0.4, child.pos[1] + 0.02, child.pos[2] + 0.4);
    world.basket.rotation.set(0, Math.sin(t * 2.4) * 0.12, Math.sin(t * 3.1) * 0.07);
    world.basket.scale.setScalar(1);
  } else {
    const dropU = clamp(spanProgress(t, 6.55, 7.0));
    const drift = Math.max(0, t - 7.0);
    world.basket.position.set(
      0.55 + Math.sin(t * 1.3) * 0.12 * dropU,
      mix(plankTopY(0, 6.55), WATER_Y - 0.04 + Math.sin(t * 2.6) * 0.035, dropU * dropU),
      0.62 + drift * 0.62
    );
    world.basket.rotation.set(Math.sin(t * 2.2) * 0.14 * dropU, t * 0.35 * dropU, Math.cos(t * 1.9) * 0.13 * dropU);
    world.basket.scale.setScalar(Math.max(0.01, 1 - spanProgress(t, 13.5, 14.5)));
  }
  world.basket.visible = t < 14.5;

  // Panah beban berdenyut 8.4-11.8.
  const arrowOn = spanProgress(t, 8.4, 8.75) * (1 - spanProgress(t, 11.45, 11.8));
  world.loadArrow.visible = arrowOn > 0.03;
  if (world.loadArrow.visible) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
    world.loadArrow.position.set(0, 2.15 + pulse * 0.3, 0.15);
    const s = arrowOn * (0.88 + pulse * 0.24);
    world.loadArrow.scale.set(s, s, s);
  }

  // ---------- Bangun jembatan lengkung 12-17 ----------
  world.abutments.forEach((p) => {
    const u = smoother(spanProgress(t, 12 + p.order * 0.08, 12.5 + p.order * 0.08));
    p.m.visible = u > 0.01;
    p.m.position.set(p.x, p.y - (1 - u) * 1.15, p.z);
    p.m.rotation.z = p.rotZ;
  });
  world.archSegs.forEach((p) => {
    const start = 12.9 + (5 - p.order) * 0.17;
    const u = clamp(spanProgress(t, start, start + 0.42));
    p.m.visible = u > 0.01;
    const pop = 0.6 + smoother(u) * 0.4 + (u > 0 && u < 1 ? Math.sin(u * Math.PI) * 0.1 : 0);
    p.m.position.set(p.x, p.y + (1 - smoother(u)) * 0.95, p.z);
    p.m.rotation.z = p.rotZ + (1 - u) * 0.35 * Math.sign(p.x || 1);
    p.m.scale.set(pop, pop, pop);
  });
  world.deckPlanks.forEach((p) => {
    const start = 14.1 + p.order * 0.115;
    const u = clamp(spanProgress(t, start, start + 0.38));
    p.m.visible = u > 0.01;
    const settle = u > 0.75 && u < 1 ? Math.sin(spanProgress(u, 0.75, 1) * Math.PI) * 0.035 : 0;
    p.m.position.set(p.x, p.y + (1 - smoother(u)) * 1.15 + settle, p.z);
    p.m.rotation.z = p.rotZ + (1 - u) * 0.22;
  });
  world.posts.forEach((p) => {
    const u = smoother(spanProgress(t, 15.6 + p.order * 0.12, 16.0 + p.order * 0.12));
    p.m.visible = u > 0.01;
    p.m.position.set(p.x, p.y - (1 - u) * 0.55, p.z);
    p.m.scale.set(1, Math.max(0.05, u), 1);
  });
  world.ropes.forEach((r, i) => {
    const u = spanProgress(t, 16.15 + i * 0.2, 16.6 + i * 0.2);
    r.visible = u > 0.02;
    r.position.y = (1 - smoother(u)) * 0.35 + Math.sin(t * 2.4 + i * 2) * 0.012;
  });
  // Debu kecil saat batu/dek mendarat.
  world.dust.forEach((d, i) => {
    const windows: [number, number][] = [[12.35, 13.1], [14.35, 15.9], [16.2, 16.9]];
    const w = windows[i % 3];
    const u = spanProgress(t, w[0] + (i % 4) * 0.14, w[1]);
    d.visible = u > 0 && u < 1;
    if (d.visible) {
      const side = i % 2 ? 1 : -1;
      d.position.set(side * (1.5 - (i % 4) * 0.45), 0.45 + u * 0.75, (i % 3 - 1) * 0.45);
      const s = 0.7 + u * 1.7;
      d.scale.set(s, s * 0.6, s);
      (d.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - u);
    }
  });

  // Kucing ikut menyeberang 17.6-19.7 mengikuti lengkung.
  const cat = world.cat;
  cat.g.visible = t > 17.35;
  if (cat.g.visible) {
    const u = smoother(spanProgress(t, 17.6, 19.7));
    const x = mix(-2.45, 1.95, u);
    const onBridge = clamp(spanProgress(2.05 - Math.abs(x), 0, 0.35));
    const y = mix(BANK_Y, archY(clamp(x, -SPAN, SPAN)) + 0.07, onBridge);
    const trotting = t > 17.6 && t < 19.7 ? Math.sin(clamp(spanProgress(t, 17.6, 19.7)) * Math.PI) : 0;
    cat.g.position.set(x, y + Math.abs(Math.sin(t * 11)) * 0.035 * trotting, mix(0.62, -0.18, clamp(spanProgress(t, 17.6, 18.2))));
    cat.g.rotation.y = 0;
    cat.g.rotation.z = archAngle(clamp(x, -SPAN, SPAN)) * onBridge * 0.75;
    cat.legs.forEach((leg, i) => {
      leg.rotation.x = Math.sin(t * 15 + (i % 2) * Math.PI + Math.floor(i / 2) * 0.7) * 0.55 * trotting;
    });
    cat.tail.rotation.y = Math.sin(t * 5.2) * 0.45;
    cat.head.rotation.z = Math.sin(t * 3.4) * 0.08 + (t > 19.7 ? 0.16 : 0);
  }

  // ---------- Akting tiga tokoh: ekspresi berganti tiap beat ----------
  const mandorPose = perform(t, [
    [0, {eyes: 'open', brow: 0.55, mouth: 'smile', look: 0.7, lookY: -0.1, sweat: 0, shockLines: 0,
      hand: [105, -330], hand2: [-42, -190], handKind: 'point', hand2Kind: 'open', lean: 0.04, tilt: 0, amp: 0.35}, 0.45],
    [1.9, {mouth: 'grin', nod: 0.5, hand: [92, -410], handKind: 'fist', amp: 0.5}, 0.4],
    [3.9, {eyes: 'open', brow: 0.75, mouth: 'frown', look: 0.85, lookY: -0.25, sweat: 0.55, nod: 0,
      hand: [88, -300], hand2: [-70, -285], handKind: 'open', hand2Kind: 'open', lean: 0.08, amp: 0.3}, 0.5],
    [5.3, {brow: 0.9, mouth: 'wobble', sweat: 0.95, shiver: 0.3, lean: -0.03,
      hand: [70, -345], hand2: [-55, -300], amp: 0.45}, 0.45],
    [6.55, {eyes: 'pin', brow: 0.95, mouth: 'jaw', shockLines: 1, hatLift: 15, shiver: 0, sweat: 0.6,
      lean: -0.15, hand: [112, -425], hand2: [-98, -410], handKind: 'open', hand2Kind: 'open', amp: 0.75}, 0.15],
    [7.4, {eyes: 'wide', brow: 0.7, mouth: 'open', shockLines: 0, hatLift: 0, lean: 0.02,
      hand: [75, -280], hand2: [-50, -260], sweat: 0.45, amp: 0.3}, 0.45],
    [8.6, {eyes: 'skeptical', brow: 0.65, mouth: 'frown', tilt: 0.1, look: 0.75, lookY: 0.15, sweat: 0.25,
      hand: [34, -478], hand2: [-46, -190], handKind: 'fist', lean: 0, amp: 0.4}, 0.5],
    [9.7, {tilt: -0.08, look: 0.4, lookY: 0.35, hand: [26, -468], mouth: 'wobble', amp: 0.4}, 0.45],
    [10.8, {eyes: 'wide', brow: 0.8, mouth: 'grin', tilt: -0.04, look: 0.7, lookY: 0.1, sweat: 0,
      hand: [122, -445], hand2: [-52, -210], handKind: 'point', lean: 0.07, amp: 0.65}, 0.28],
    [12, {eyes: 'open', brow: 0.55, mouth: 'smile', look: 0.8, lookY: -0.15,
      hand: [112, -355], handKind: 'point', nod: 0.45, amp: 0.45}, 0.5],
    [14.6, {mouth: 'grin', hand: [118, -395], hand2: [-78, -330], handKind: 'point', hand2Kind: 'open',
      look: 0.65, lookY: 0.2, nod: 0.35, amp: 0.55}, 0.5],
    [16.6, {eyes: 'open', brow: 0.6, mouth: 'grin', hand: [94, -425], handKind: 'fist',
      hand2: [-48, -200], look: 0.55, nod: 0.55, amp: 0.55}, 0.45],
    [17.4, {mouth: 'smile', hand: [98, -330], handKind: 'beckon', look: 0.75, lookY: 0.05, nod: 0.3, amp: 0.5}, 0.45],
    [18.5, {eyes: 'laugh', brow: 0.65, mouth: 'grin', hand: [100, -435], handKind: 'fist',
      hand2: [-80, -380], hand2Kind: 'open', look: 0.5, nod: 0.65, amp: 0.65}, 0.4],
    [19.35, {eyes: 'open', brow: 0.6, mouth: 'grin', hand: [96, -430], handKind: 'fist',
      hand2: [-52, -205], look: 0.3, lookY: 0, nod: 0.6, amp: 0.55}, 0.4],
  ], {seed: 11});
  const mandorJump = t > 6.55 && t < 7.05 ? Math.sin(spanProgress(t, 6.55, 7.05) * Math.PI) * 0.17 : 0;
  mandor.update(t, cam, {
    visible: true,
    pos: [-2.42, BANK_Y + mandorJump, 1.05],
    scale: 1.72,
    pose: {...mandorPose, hat: 'hardhat', view: 'front'},
    groundShadowOpacity: 0.42,
  });

  const istriPose = perform(t, [
    [0, {eyes: 'open', brow: 0.55, mouth: 'smile', look: -0.75, lookY: -0.05, sweat: 0, shockLines: 0,
      hand: [-98, -335], hand2: [44, -195], handKind: 'beckon', hand2Kind: 'open', lean: -0.03, tilt: 0.04, amp: 0.4}, 0.45],
    [2.1, {mouth: 'grin', nod: 0.45, hand: [-88, -380], handKind: 'open', amp: 0.45}, 0.4],
    [3.9, {eyes: 'open', brow: 0.8, mouth: 'frown', look: -0.85, lookY: -0.2, sweat: 0.5, nod: 0,
      hand: [-82, -305], hand2: [66, -290], handKind: 'open', hand2Kind: 'open', lean: -0.07, amp: 0.35}, 0.5],
    [5.4, {brow: 0.92, mouth: 'wobble', sweat: 0.9, shiver: 0.32,
      hand: [-66, -350], hand2: [54, -310], amp: 0.5}, 0.45],
    [6.55, {eyes: 'pin', brow: 0.95, mouth: 'jaw', shockLines: 1, shiver: 0, sweat: 0.55,
      lean: 0.14, hand: [-108, -430], hand2: [96, -415], handKind: 'open', hand2Kind: 'open', amp: 0.8}, 0.15],
    [7.35, {eyes: 'laugh', brow: 0.6, mouth: 'grin', shockLines: 0, sweat: 0, tilt: -0.09, lean: -0.04,
      hand: [-72, -300], hand2: [58, -275], handKind: 'open', hand2Kind: 'open', nod: 0.7, amp: 0.7}, 0.35],
    [8.8, {eyes: 'open', brow: 0.55, mouth: 'smile', tilt: 0.05, look: -0.8, nod: 0.35,
      hand: [-102, -345], handKind: 'point', hand2: [46, -200], amp: 0.45}, 0.5],
    [10.8, {eyes: 'wide', brow: 0.72, mouth: 'open', tilt: -0.07, look: -0.55, lookY: 0.2,
      hand: [-70, -390], handKind: 'open', amp: 0.5}, 0.4],
    [12.6, {eyes: 'open', mouth: 'grin', look: -0.7, lookY: -0.1,
      hand: [-78, -365], hand2: [72, -360], handKind: 'open', hand2Kind: 'open', nod: 0.5, amp: 0.6}, 0.45],
    [14.8, {eyes: 'wide', brow: 0.7, mouth: 'grin', look: -0.6, lookY: 0.25,
      hand: [-112, -400], handKind: 'point', hand2: [60, -300], nod: 0.4, amp: 0.55}, 0.45],
    [17, {eyes: 'open', mouth: 'smile', hand: [-100, -340], handKind: 'beckon',
      hand2: [48, -205], look: -0.8, nod: 0.35, amp: 0.5}, 0.45],
    [18.4, {eyes: 'laugh', brow: 0.65, mouth: 'grin', hand: [-96, -430], handKind: 'fist',
      hand2: [82, -385], hand2Kind: 'open', look: -0.55, nod: 0.65, amp: 0.65}, 0.4],
    [19.35, {eyes: 'open', brow: 0.6, mouth: 'grin', hand: [-94, -428], handKind: 'fist',
      hand2: [52, -205], look: -0.3, lookY: 0, nod: 0.6, amp: 0.55}, 0.4],
  ], {seed: 23});
  const istriJump = t > 6.55 && t < 7.05 ? Math.sin(spanProgress(t, 6.55, 7.05) * Math.PI) * 0.15 : 0;
  const istriLaughBob = t > 7.35 && t < 8.7 ? Math.abs(Math.sin((t - 7.35) * 7.5)) * 0.055 : 0;
  istri.update(t, cam, {
    visible: true,
    pos: [2.5, BANK_Y + istriJump + istriLaughBob, 0.95],
    scale: 1.62,
    pose: {...istriPose, view: 'front'},
    groundShadowOpacity: 0.42,
  });

  const anakPose = perform(t, [
    [0, {eyes: 'open', brow: 0.6, mouth: 'grin', look: 0.65, lookY: 0, sweat: 0, shockLines: 0, shiver: 0,
      hand: [88, -390], hand2: [-46, -200], handKind: 'open', hand2Kind: 'open', lean: 0.03, tilt: 0.05, amp: 0.5}, 0.4],
    [2.2, {mouth: 'smile', look: 0.8, lookY: -0.2, hand: [102, -330], handKind: 'point', nod: 0.4, amp: 0.45}, 0.4],
    [3.9, {eyes: 'open', brow: 0.78, mouth: 'frown', look: 0.35, lookY: -0.55, sweat: 0.55, nod: 0,
      hand: [104, -300], hand2: [-102, -295], handKind: 'open', hand2Kind: 'open', lean: 0.06, amp: 0.4}, 0.5],
    [5.2, {brow: 0.92, mouth: 'wobble', sweat: 0.95, shiver: 0.38, lookY: -0.65,
      hand: [108, -370], hand2: [-106, -360], amp: 0.55}, 0.45],
    [6.1, {eyes: 'pin', brow: 0.95, mouth: 'jaw', shockLines: 0.7, shiver: 0.45, sweat: 0.9,
      lean: -0.08, hand: [112, -420], hand2: [-110, -410], amp: 0.7}, 0.3],
    [6.55, {eyes: 'pin', mouth: 'jaw', shockLines: 1, shiver: 0,
      hand: [116, -450], hand2: [-114, -440], handKind: 'open', hand2Kind: 'open', lean: -0.14, amp: 0.85}, 0.15],
    [7.25, {eyes: 'teary', brow: 0.85, mouth: 'wobble', shockLines: 0, shiver: 0.5, sweat: 0.7,
      look: -0.5, lookY: 0.15, hand: [66, -285], hand2: [-60, -270], handKind: 'open', hand2Kind: 'open',
      lean: 0.05, tilt: 0.08, amp: 0.45}, 0.5],
    [8.6, {eyes: 'open', brow: 0.7, mouth: 'frown', shiver: 0.25, sweat: 0.4, look: -0.7, lookY: 0.1,
      hand: [84, -360], hand2: [-76, -330], handKind: 'fist', hand2Kind: 'open', lean: 0.1, amp: 0.55}, 0.45],
    [9.85, {eyes: 'laugh', brow: 0.6, mouth: 'grin', shiver: 0, sweat: 0, tilt: -0.07,
      hand: [82, -395], handKind: 'fist', hand2: [-52, -230], nod: 0.55, amp: 0.6}, 0.4],
    [11, {eyes: 'open', brow: 0.65, mouth: 'open', look: 0.55, lookY: 0.4,
      hand: [104, -405], handKind: 'point', hand2: [-48, -205], tilt: 0.06, amp: 0.45}, 0.45],
    [13, {eyes: 'wide', brow: 0.72, mouth: 'grin', look: 0.7, lookY: 0.1,
      hand: [108, -380], handKind: 'point', hand2: [-66, -300], hand2Kind: 'open', nod: 0.45, amp: 0.55}, 0.45],
    [15.5, {eyes: 'laugh', mouth: 'grin', hand: [92, -430], handKind: 'fist',
      hand2: [-78, -375], hand2Kind: 'open', nod: 0.65, amp: 0.7}, 0.4],
    [17, {eyes: 'open', brow: 0.62, mouth: 'grin', look: 0.75, lookY: -0.1,
      hand: [90, -385], handKind: 'fist', hand2: [-54, -220], lean: 0.06, amp: 0.55}, 0.4],
    [18.05, {brow: 0.75, mouth: 'smile', lookY: -0.35, lean: 0.13,
      hand: [96, -285], hand2: [-92, -280], handKind: 'open', hand2Kind: 'open', amp: 0.5}, 0.22],
    [18.3, {eyes: 'laugh', brow: 0.65, mouth: 'grin', lookY: 0.25, lean: -0.06,
      hand: [112, -455], hand2: [-110, -445], handKind: 'open', hand2Kind: 'open', amp: 0.8}, 0.25],
    [19.0, {eyes: 'open', mouth: 'grin', look: 0.6, lean: 0.04,
      hand: [94, -400], handKind: 'fist', hand2: [-70, -320], nod: 0.5, amp: 0.6}, 0.35],
    [19.4, {eyes: 'laugh', brow: 0.65, mouth: 'grin', look: 0.2, lookY: 0.1,
      hand: [96, -438], handKind: 'fist', hand2: [-88, -405], hand2Kind: 'open', nod: 0.7, amp: 0.7}, 0.35],
  ], {seed: 37});
  anak.update(t, cam, {
    visible: true,
    pos: child.pos,
    scale: 1.12,
    pose: {...anakPose, view: 'front', walk: child.walk, squash: child.squash},
    groundShadowOpacity: child.shadow,
  });

  return (
    <>
      <primitive object={sunTarget} />
      <directionalLight
        position={[-9, 15, 9]}
        target={sunTarget}
        intensity={2.35}
        color="#ffe9c4"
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
      <ambientLight intensity={0.74} color="#f7ecd4" />
      <hemisphereLight args={['#dcecf7', '#6f9a58', 0.44]} />
      <primitive object={world.root} />
      <primitive object={mandor.root} />
      <primitive object={istri.root} />
      <primitive object={anak.root} />
    </>
  );
}

const CAPTIONS: {t0: number; t1: number; text: string}[] = [
  {t0: 0.2, t1: 3.9, text: 'Pagi di Kampung Bangun. Anak mau menyeberangi sungai.'},
  {t0: 3.9, t1: 6.5, text: 'Papan datar menahan semua beban di tengah…'},
  {t0: 6.5, t1: 8.4, text: 'Patah! Untung sungainya dangkal.'},
  {t0: 8.4, t1: 12, text: 'Beban di tengah menekan papan ke bawah.'},
  {t0: 12, t1: 14.6, text: 'Kita buat lengkung: beban mengalir ke tumpuan batu.'},
  {t0: 14.6, t1: 17.1, text: 'Lengkung menahan — tekanannya menyebar ke dua tepi.'},
  {t0: 17.1, t1: 20, text: 'Dilompati pun kokoh. Kampung bertambah satu jembatan!'},
];
const LABELS: {t0: number; t1: number; text: string; x: number; y: number; color: string}[] = [
  {t0: 8.4, t1: 11.8, text: 'BEBAN DI TENGAH', x: 318, y: 408, color: '#d95f26'},
  {t0: 12.4, t1: 14.4, text: 'TUMPUAN BATU', x: 330, y: 408, color: '#5a6a72'},
  {t0: 14.6, t1: 17.6, text: 'LENGKUNG MENAHAN', x: 282, y: 372, color: '#2e7d4f'},
];

function Overlay() {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const cap = CAPTIONS.find((c) => t >= c.t0 && t < c.t1);
  const capIn = cap ? clamp((t - cap.t0) / 0.35) : 0;
  const titleIn = clamp(t / 0.6) * (1 - clamp((t - 2.9) / 0.5));
  // Teks PATAH! dengan overshoot (back-out) saat papan patah 6.55.
  const boomU = clamp((t - 6.55) / 0.3);
  const backOut = 1 + 2.7 * Math.pow(boomU - 1, 3) + 1.7 * Math.pow(boomU - 1, 2);
  const boom = boomU * (1 - clamp((t - 7.95) / 0.4));
  const idea = clamp((t - 10.8) / 0.25) * (1 - clamp((t - 11.8) / 0.3));
  return (
    <AbsoluteFill style={{pointerEvents: 'none', fontFamily: 'Arial, Helvetica, sans-serif'}}>
      <div style={{
        position: 'absolute', top: 64, left: 56, opacity: titleIn,
        transform: `translateY(${(1 - clamp(t / 0.6)) * -18}px)`,
        backgroundColor: 'rgba(24,32,28,0.85)', color: '#fff7ea',
        borderRadius: 16, padding: '16px 24px',
      }}>
        <div style={{fontSize: 42, fontWeight: 800, letterSpacing: 0.5}}>KENAPA PAPAN INI PATAH?</div>
        <div style={{fontSize: 29, opacity: 0.85, marginTop: 2}}>Kampung Bangun · jembatan lengkung</div>
      </div>
      {LABELS.map((l) => {
        const on = clamp((t - l.t0) / 0.3) * (1 - clamp((t - l.t1) / 0.35));
        if (on <= 0.02) return null;
        return (
          <div key={l.text} style={{
            position: 'absolute', left: l.x, top: l.y, opacity: on,
            transform: `scale(${0.85 + on * 0.15})`, transformOrigin: 'left center',
            backgroundColor: l.color, color: '#ffffff', fontSize: 40, fontWeight: 800,
            letterSpacing: 1, borderRadius: 14, padding: '12px 22px',
            boxShadow: '0 6px 24px rgba(0,0,0,0.35)',
          }}>{l.text}</div>
        );
      })}
      {boom > 0.02 ? (
        <div style={{
          position: 'absolute', top: 560, left: 0, right: 0, textAlign: 'center',
          opacity: boom, transform: `scale(${0.35 + backOut * 0.75}) rotate(-4deg)`,
          color: '#e4572e', fontSize: 156, fontWeight: 900, letterSpacing: 2,
          textShadow: '0 6px 0 #7a2c12, 0 14px 34px rgba(0,0,0,0.4)',
        }}>PATAH!</div>
      ) : null}
      {idea > 0.02 ? (
        <div style={{
          position: 'absolute', left: 148, top: 690, opacity: idea,
          transform: `scale(${0.6 + idea * 0.5})`,
          width: 92, height: 92, borderRadius: 46, backgroundColor: '#ffd23f',
          color: '#7a5410', fontSize: 62, fontWeight: 900,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 44px rgba(255,210,63,0.85)',
        }}>!</div>
      ) : null}
      {cap ? (
        <div style={{
          position: 'absolute', bottom: 72, left: 0, right: 0,
          display: 'flex', justifyContent: 'center', opacity: capIn,
          transform: `translateY(${(1 - capIn) * 22}px)`,
        }}>
          <div style={{
            backgroundColor: 'rgba(24,32,28,0.88)', color: '#ffffff',
            fontSize: 50, fontWeight: 700, borderRadius: 20,
            padding: '22px 38px', maxWidth: 940, textAlign: 'center', lineHeight: 1.25,
          }}>{cap.text}</div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
}

export const JembatanKampung: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#bfe6f2'}}>
    <ThreeCanvas
      width={1080}
      height={1920}
      shadows
      gl={{antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping}}
    >
      <Scene />
    </ThreeCanvas>
    <Overlay />
  </AbsoluteFill>
);
