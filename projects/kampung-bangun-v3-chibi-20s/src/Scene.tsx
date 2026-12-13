import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {NOINK} from '../vendor/templates/bridge/ink';
import {TONE, twoTone} from '../vendor/templates/bridge/shade';
import {FPS, clamp, mix, smoother, spanProgress} from './timeline';
import {perform} from './linelessCast';
import {createChibiActor} from './chibiCast';

// Kampung Bangun v3 dunia faset padat + anti-slop (standar-anti-slop-referensi.md):
// 6 shot tegas, bukan satu wide simetris. S1 close tepi sungai,
// S2 low close papan+kaki, S3 diagram cutaway panah beban,
// S4 medium bangun, S5 tracking rendah, S6 wide payoff singkat.
// Caption maks 4 kata, teks putih outline tanpa kotak hitam.
// Semua gerak fungsi murni dari t = frame / FPS, random seed tetap.

const rng = (seed: number) => {
  let s = (seed * 2654435761) % 4294967296;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

// ---- Tekstur prosedural (permukaan besar tidak pernah polos) ----
function makeTex(seed: number, draw: (c: CanvasRenderingContext2D, R: () => number) => void, rx = 1, ry = 1): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  draw(c, rng(seed));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  return tex;
}
const speckle = (c: CanvasRenderingContext2D, R: () => number, cols: string[], n: number, rMin: number, rMax: number) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = cols[Math.floor(R() * cols.length)];
    c.beginPath();
    c.ellipse(R() * 256, R() * 256, rMin + R() * (rMax - rMin), (rMin + R() * (rMax - rMin)) * 0.7, R() * 3, 0, 7);
    c.fill();
  }
};
const TEX = {
  grass: () => makeTex(11, (c, R) => {
    c.fillStyle = '#5da24c'; c.fillRect(0, 0, 256, 256);
    speckle(c, R, ['#549747', '#65aa54', '#6fb25e', '#5a9c4e'], 220, 2, 8);
    c.strokeStyle = '#79bd63'; c.lineWidth = 2;
    for (let i = 0; i < 240; i++) { const x = R() * 256, y = R() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 6, y - 6 - R() * 9); c.stroke(); }
  }, 5, 9),
  dirt: () => makeTex(12, (c, R) => {
    c.fillStyle = '#a97e4f'; c.fillRect(0, 0, 256, 256);
    speckle(c, R, ['#966f42', '#bc905c', '#8a6339', '#c7a06b'], 320, 2, 9);
  }, 2, 2),
  water: () => makeTex(13, (c, R) => {
    c.fillStyle = '#35a3ad'; c.fillRect(0, 0, 256, 256);
    speckle(c, R, ['#2c97b1', '#34a6bf', '#30a0ba'], 70, 8, 22);
    c.strokeStyle = 'rgba(220,245,250,0.75)'; c.lineWidth = 3; c.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const x = R() * 256, y = R() * 256, w = 14 + R() * 34; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 4 - R() * 4, x + w, y); c.stroke(); }
    c.strokeStyle = 'rgba(18,110,135,0.5)';
    for (let i = 0; i < 30; i++) { const x = R() * 256, y = R() * 256, w = 12 + R() * 26; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y + 4, x + w, y); c.stroke(); }
  }, 1.4, 7),
  wood: () => makeTex(14, (c, R) => {
    c.fillStyle = '#9c6b3d'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 34; i++) {
      c.strokeStyle = i % 3 ? 'rgba(120,78,40,0.65)' : 'rgba(190,140,84,0.7)';
      c.lineWidth = 1.5 + R() * 2.5;
      const y = R() * 256; c.beginPath(); c.moveTo(0, y);
      c.bezierCurveTo(80, y + (R() - 0.5) * 14, 170, y + (R() - 0.5) * 14, 256, y + (R() - 0.5) * 8); c.stroke();
    }
    speckle(c, R, ['rgba(90,58,30,0.5)'], 12, 2, 5);
  }, 1, 1),
  stone: () => makeTex(15, (c, R) => {
    c.fillStyle = '#8d979e'; c.fillRect(0, 0, 256, 256);
    speckle(c, R, ['#7c878f', '#9fab b2'.replace(' ', ''), '#a7b2b8', '#6f7b83'], 220, 3, 14);
    c.strokeStyle = 'rgba(70,80,88,0.55)'; c.lineWidth = 2;
    for (let i = 0; i < 14; i++) { let x = R() * 256, y = R() * 256; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (R() - 0.5) * 44; y += (R() - 0.5) * 44; c.lineTo(x, y); } c.stroke(); }
  }, 1, 1),
  foliage: () => makeTex(16, (c, R) => {
    c.fillStyle = '#2c6334'; c.fillRect(0, 0, 256, 256);
    speckle(c, R, ['#2a5f32', '#316b39', '#356f3d', '#2e6637', '#39743f'], 380, 4, 12);
    c.fillStyle = 'rgba(140,210,120,0.35)';
    for (let i = 0; i < 90; i++) { c.beginPath(); c.ellipse(R() * 256, R() * 256, 3 + R() * 6, 2 + R() * 4, R() * 3, 0, 7); c.fill(); }
  }, 2.5, 1.4),
  bamboo: () => makeTex(17, (c, R) => {
    c.fillStyle = '#d9b878'; c.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      c.fillStyle = x % 64 ? '#cda968' : '#e3c384'; c.fillRect(x, 0, 30, 256);
      c.fillStyle = 'rgba(140,105,55,0.8)'; c.fillRect(x + 29, 0, 3, 256);
      c.fillRect(x, 60 + (x % 90), 30, 4); c.fillRect(x, 170 + (x % 60), 30, 4);
    }
    speckle(c, R, ['rgba(150,115,60,0.35)'], 60, 2, 6);
  }, 2, 1),
  thatch: () => makeTex(18, (c, R) => {
    c.fillStyle = '#a8642f'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 300; i++) {
      c.strokeStyle = ['#8f5225', '#bf7838', '#cf8a45'][i % 3]; c.lineWidth = 2.5;
      const x = R() * 256, y = R() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 10, y + 22 + R() * 26); c.stroke();
    }
  }, 3, 2),
  paper: () => makeTex(19, (c, R) => {
    c.fillStyle = '#f6ecd4'; c.fillRect(0, 0, 256, 256);
    speckle(c, R, ['#f1e4c8', '#faf1dc', '#eee0c0'], 70, 2, 7);
    c.strokeStyle = 'rgba(170,150,105,0.28)'; c.lineWidth = 1;
    for (let i = 0; i <= 256; i += 32) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); }
  }, 2, 3),
  leaf: () => makeTex(20, (c, R) => {
    c.fillStyle = '#3d8a46'; c.fillRect(0, 0, 256, 256);
    speckle(c, R, ['#32753b', '#4a9c53', '#57ad60'], 160, 5, 16);
    c.strokeStyle = 'rgba(220,245,200,0.4)'; c.lineWidth = 2;
    for (let i = 0; i < 40; i++) { const x = R() * 256, y = R() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 18, y - 12); c.stroke(); }
  }, 1, 1),
};

const matCache = new Map<string, THREE.MeshLambertMaterial>();
const mat = (color: string): THREE.MeshLambertMaterial => {
  let m = matCache.get(color);
  if (!m) { m = twoTone(new THREE.MeshLambertMaterial({color, flatShading: true})); matCache.set(color, m); }
  return m;
};
const texMat = (tex: THREE.CanvasTexture, color = '#ffffff'): THREE.MeshLambertMaterial =>
  twoTone(new THREE.MeshLambertMaterial({map: tex, color, flatShading: true}));
const facetMat = twoTone(new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true}));
const basic = (color: string, opacity = 1): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1});

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function cyl(rT: number, rB: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 12): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function sph(r: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function cone(r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 10): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
// Panah gaya: poros + kepala, menunjuk ke -Y secara bawaan.
function makeArrow(color: string, len = 0.85, r = 0.09): THREE.Group {
  const g = new THREE.Group();
  const shaft = cyl(r, r, len, basic(color), 0, len / 2 + 0.22, 0, 10);
  shaft.castShadow = false;
  const head = cone(r * 2.6, 0.42, basic(color), 0, 0, 0, 12);
  head.rotation.x = Math.PI;
  head.castShadow = false;
  g.add(shaft, head);
  g.traverse((o) => o.layers.set(NOINK));
  return g;
}

// ---- Dunia v3: faset low-poly padat (standar kualitas referensi Hendra) ----
// Gumpalan icosahedron terdeformasi + variasi warna per faset.
function facetGeo(r: number, color: string, seed: number, detail = 1): THREE.BufferGeometry {
  const R = rng(seed);
  const geo = new THREE.IcosahedronGeometry(r, detail).toNonIndexed();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const base = new THREE.Color(color);
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const displaced = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!displaced.has(key)) displaced.set(key, 0.82 + R() * 0.38);
    v.multiplyScalar(displaced.get(key)!);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  for (let f = 0; f < pos.count; f += 3) {
    const c = base.clone().offsetHSL((R() - 0.5) * 0.035, (R() - 0.5) * 0.12, (R() - 0.5) * 0.13);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (f + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
function facetBlob(r: number, color: string, seed: number, x = 0, y = 0, z = 0, detail = 1): THREE.Mesh {
  const m = new THREE.Mesh(facetGeo(r, color, seed, detail), facetMat);
  m.position.set(x, y, z);
  m.rotation.set(seed * 0.37 % 3, seed * 0.91 % 3, seed * 0.53 % 3);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function curvedTrunk(x: number, z: number, h: number, lean: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const R = rng(seed);
  let px = x, py = 0;
  const segs = 4;
  for (let i = 0; i < segs; i++) {
    const nx = px + lean * (0.4 + R() * 0.5);
    const ny = py + h / segs;
    const len = Math.hypot(nx - px, ny - py);
    const segGeo = facetGeo(1, '#8a6a4e', seed + i, 0);
    segGeo.scale(0.16 - i * 0.02, len / 2, 0.16 - i * 0.02);
    const seg = new THREE.Mesh(segGeo, facetMat);
    seg.position.set((px + nx) / 2, (py + ny) / 2, z);
    seg.rotation.z = Math.atan2(nx - px, ny - py) * -1;
    seg.castShadow = true; seg.receiveShadow = true;
    g.add(seg);
    px = nx; py = ny;
  }
  g.userData.top = [px, py, z];
  return g;
}
const CANOPY = ['#4d8f3f', '#5da24c', '#6fae4e', '#3f7d38', '#7fae4a', '#8fae52', '#a8a04a'];
function buildTree(x: number, z: number, s: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = curvedTrunk(0, 0, 2.5, (seed % 3 - 1) * 0.22, seed);
  g.add(trunk);
  const [tx, ty] = trunk.userData.top as number[];
  const R = rng(seed * 7 + 1);
  const blobs = 6 + Math.floor(R() * 3);
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + R() * 0.7;
    const rad = i === 0 ? 0 : 0.45 + R() * 0.45;
    const b = facetBlob(0.5 + R() * 0.38, CANOPY[Math.floor(R() * CANOPY.length)], seed * 31 + i,
      tx + Math.cos(a) * rad, ty + 0.35 + R() * 0.75, Math.sin(a) * rad * 0.7);
    b.scale.y = 0.82;
    g.add(b);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}
function buildPalm(x: number, z: number, s: number, seed: number, flip = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = curvedTrunk(0, 0, 3.1, 0.34 * flip, seed);
  g.add(trunk);
  const [tx, ty] = trunk.userData.top as number[];
  const R = rng(seed * 13 + 2);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + R() * 0.4;
    const frond = facetBlob(0.55, i % 2 ? '#4d9440' : '#5da24c', seed * 41 + i,
      tx + Math.cos(a) * 0.85, ty + 0.28 - Math.abs(Math.sin(a)) * 0.18, Math.sin(a) * 0.85, 0);
    frond.scale.set(1.9, 0.14, 0.42);
    frond.rotation.y = -a;
    frond.rotation.z = -0.42;
    g.add(frond);
  }
  for (let i = 0; i < 3; i++) g.add(facetBlob(0.13, '#a97e4f', seed * 53 + i, tx + (R() - 0.5) * 0.4, ty - 0.12, (R() - 0.5) * 0.4, 0));
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}
function buildBamboo(x: number, z: number, s: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const R = rng(seed);
  for (let i = 0; i < 7; i++) {
    const bx = (R() - 0.5) * 0.9, bz = (R() - 0.5) * 0.7, h = 2.6 + R() * 1.5;
    const stalk = cyl(0.045, 0.06, h, mat(i % 2 ? '#7fae4a' : '#6b9c42'), bx, h / 2, bz, 7);
    stalk.rotation.z = (R() - 0.5) * 0.09;
    g.add(stalk);
    for (let j = 1; j < 4; j++) g.add(cyl(0.062, 0.062, 0.05, mat('#a8c46a'), bx, (h / 4) * j, bz, 7));
    const leaves = facetBlob(0.42, '#5da24c', seed * 61 + i, bx + (R() - 0.5) * 0.5, h + 0.15, bz, 0);
    leaves.scale.set(1.4, 0.5, 0.8);
    g.add(leaves);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}
function buildBush(x: number, z: number, s: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const R = rng(seed);
  for (let i = 0; i < 5; i++) {
    const b = facetBlob(0.3 + R() * 0.28, CANOPY[Math.floor(R() * CANOPY.length)], seed * 71 + i,
      (R() - 0.5) * 0.8, 0.28 + R() * 0.3, (R() - 0.5) * 0.6, 0);
    b.scale.y = 0.75;
    g.add(b);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return g;
}

// Geometri sungai & jembatan (satuan dunia; tokoh mandor skala 1.72 = 3,03 m).
const WATER_Y = -0.34;
const BANK_Y = 0.03;
const SPAN = 1.35; // jembatan membentang x -1.35..1.35 di z = 0
const archY = (x: number) => 0.22 + 0.82 * (1 - (x / SPAN) * (x / SPAN));
const archAngle = (x: number) => Math.atan((-2 * 0.82 * x) / (SPAN * SPAN));
const sagAt = (t: number) => 0.4 * smoother(spanProgress(t, 4.4, 6.05));
const plankTopY = (x: number, t: number) =>
  0.3 - sagAt(t) * Math.max(0, 1 - (x / SPAN) * (x / SPAN));

interface Seg {m: THREE.Mesh; x: number; seed: number}
interface Piece {m: THREE.Mesh; x: number; y: number; z: number; order: number; rotZ: number}
interface Drop {m: THREE.Mesh; vx: number; vy: number; vz: number; seed: number}
interface Ring {m: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; seed: number}
interface Foam {m: THREE.Mesh; x: number; seed: number; speed: number}
interface Tuft {g: THREE.Group; seed: number}

interface World {
  root: THREE.Group;
  waterTex: THREE.CanvasTexture;
  plankSegs: Seg[];
  cracks: THREE.Mesh[];
  splash: Drop[];
  rings: Ring[];
  foam: Foam[];
  tufts: Tuft[];
  fg: Record<string, THREE.Group>;
  houseL: THREE.Group;
  houseR: THREE.Group;
  abutments: Piece[];
  archSegs: Piece[];
  deckPlanks: Piece[];
  posts: Piece[];
  ropes: THREE.Group[];
  carryPlank: THREE.Mesh;
  dust: THREE.Mesh[];
  diagram: {
    g: THREE.Group;
    topSegs: Seg[];
    redArrow: THREE.Group;
    crackLines: THREE.Mesh[];
    tealArrows: THREE.Group[];
    abutGlow: THREE.Mesh[];
  };
}

function leafCluster(x: number, y: number, z: number, s: number, flip = 1): THREE.Group {
  const g = new THREE.Group();
  const R = rng(Math.floor(Math.abs(x * 100 + y * 10 + z)) + 7);
  for (let i = 0; i < 7; i++) {
    const b = facetBlob(0.42 + R() * 0.4, CANOPY[Math.floor(R() * CANOPY.length)], 900 + i * 17 + Math.floor(x * 10),
      (R() - 0.5) * 1.7 * flip, (R() - 0.5) * 0.9, (R() - 0.5) * 0.6, 1);
    b.scale.y = 0.78;
    g.add(b);
  }
  // Daun panjang foreground menutupi tepi frame.
  for (let i = 0; i < 5; i++) {
    const leaf = facetBlob(0.5, i % 2 ? '#4d9440' : '#6fae4e', 1200 + i * 23, (i - 2) * 0.42 * flip, -0.25 + Math.abs(i - 2) * 0.08, 0.15, 0);
    leaf.scale.set(1.8, 0.13, 0.4);
    leaf.rotation.z = (0.55 - Math.abs(i - 2) * 0.22) * flip;
    g.add(leaf);
  }
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  return g;
}

function buildHouse(x: number, z: number, s: number, ry: number, roofTint: string): THREE.Group {
  const g = new THREE.Group();
  const woodM = texMat(TEX.wood());
  const darkWood = mat('#6e4f30');
  // Tiang panggung + balok silang.
  for (const [dx, dz] of [[-0.9, -0.62], [0.9, -0.62], [-0.9, 0.62], [0.9, 0.62], [0, 0.62], [0, -0.62]] as [number, number][]) {
    g.add(cyl(0.075, 0.1, 1.05, woodM, dx, 0.52, dz, 7));
    const foot = facetBlob(0.17, '#8d979e', 300 + Math.floor((dx + 1) * 10 + (dz + 1) * 3), dx, 0.05, dz, 0);
    foot.scale.y = 0.55;
    g.add(foot);
  }
  g.add(box(2.05, 0.1, 0.12, darkWood, 0, 0.62, 0.62));
  g.add(box(2.05, 0.1, 0.12, darkWood, 0, 0.62, -0.62));
  // Lantai + teras depan + pagar teras.
  g.add(box(2.3, 0.14, 1.85, woodM, 0, 1.08, 0.08));
  for (let i = 0; i < 6; i++) g.add(cyl(0.032, 0.032, 0.42, darkWood, -1.0 + i * 0.4, 1.36, 0.95, 6));
  g.add(box(2.15, 0.06, 0.07, darkWood, 0, 1.58, 0.95));
  // Dinding anyaman bambu + rangka kayu.
  g.add(box(1.95, 1.3, 1.4, texMat(TEX.bamboo()), 0, 1.8, -0.08));
  for (const dx of [-0.99, -0.33, 0.33, 0.99]) g.add(box(0.09, 1.34, 0.06, darkWood, dx, 1.8, 0.64));
  g.add(box(2.02, 0.1, 0.07, darkWood, 0, 2.42, 0.64));
  g.add(box(2.02, 0.1, 0.07, darkWood, 0, 1.2, 0.64));
  // Atap pelana jerami berlapis + bubungan.
  for (const side of [-1, 1]) {
    const roof = box(2.75, 0.1, 1.35, texMat(TEX.thatch(), roofTint), 0, 2.92, side * 0.52 - 0.08);
    roof.rotation.x = side * 0.62;
    g.add(roof);
    const eave = box(2.8, 0.07, 0.3, texMat(TEX.thatch(), '#c98d54'), 0, 2.56, side * 1.02 - 0.08);
    eave.rotation.x = side * 0.62;
    g.add(eave);
  }
  const ridge = cyl(0.09, 0.09, 2.8, mat('#8f5225'), 0, 3.32, -0.08, 7);
  ridge.rotation.z = Math.PI / 2;
  g.add(ridge);
  for (const side of [-1, 1]) {
    const gable = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.08, 3), texMat(TEX.bamboo()));
    gable.position.set(side * 0.99, 2.72, -0.08);
    gable.rotation.z = Math.PI / 2;
    gable.rotation.y = Math.PI / 2;
    gable.castShadow = true;
    g.add(gable);
  }
  // Pintu papan + jendela menyala berbingkai.
  g.add(box(0.52, 0.95, 0.07, woodM, -0.48, 1.66, 0.64));
  for (let i = 0; i < 3; i++) g.add(box(0.05, 0.9, 0.03, darkWood, -0.64 + i * 0.16, 1.66, 0.69));
  g.add(sph(0.045, mat('#3a2c1c'), -0.3, 1.66, 0.7));
  const win = box(0.56, 0.56, 0.06, basic('#ffd98a'), 0.5, 1.92, 0.64);
  win.castShadow = false;
  g.add(win);
  g.add(box(0.62, 0.07, 0.09, darkWood, 0.5, 1.92, 0.66));
  g.add(box(0.07, 0.62, 0.09, darkWood, 0.5, 1.92, 0.66));
  g.add(box(0.66, 0.08, 0.22, woodM, 0.5, 1.58, 0.72));
  // Tangga kayu + pegangan.
  for (let i = 0; i < 4; i++) g.add(box(0.66, 0.07, 0.26, woodM, -0.48, 0.88 - i * 0.27, 1.08 + i * 0.27));
  for (const side of [-1, 1]) {
    const rail = cyl(0.035, 0.035, 1.55, darkWood, -0.48 + side * 0.36, 0.85, 1.45, 6);
    rail.rotation.x = 0.82;
    g.add(rail);
  }
  // Properti kecil bercerita: bangku, pot tanaman, keranjang, lentera.
  g.add(box(0.85, 0.07, 0.32, woodM, 0.62, 1.32, 0.82));
  for (const dx of [0.3, 0.94]) g.add(box(0.07, 0.22, 0.28, darkWood, dx, 1.2, 0.82));
  for (let i = 0; i < 3; i++) {
    const pot = cyl(0.09, 0.065, 0.15, mat('#b45f36'), -0.92 + i * 0.28, 1.22, 0.86, 8);
    g.add(pot);
    const plant = facetBlob(0.14, CANOPY[i % CANOPY.length], 500 + i * 19, -0.92 + i * 0.28, 1.42, 0.86, 0);
    plant.scale.y = 0.8;
    g.add(plant);
  }
  const basket = cyl(0.2, 0.15, 0.3, texMat(TEX.bamboo()), 1.28, 0.18, 0.75, 9);
  g.add(basket);
  for (let i = 0; i < 4; i++) g.add(facetBlob(0.09, i % 2 ? '#e4572e' : '#f2a03d', 600 + i * 13, 1.2 + (i % 2) * 0.16, 0.38, 0.68 + Math.floor(i / 2) * 0.15, 0));
  const lanternPost = cyl(0.04, 0.05, 0.85, darkWood, 1.45, 0.42, 1.25, 6);
  const lantern = box(0.2, 0.26, 0.2, basic('#ffca7a'), 1.45, 0.98, 1.25);
  lantern.castShadow = false;
  const lanternRoof = cone(0.22, 0.16, mat('#6e4f30'), 1.45, 1.19, 1.25, 4);
  lanternRoof.rotation.y = Math.PI / 4;
  g.add(lanternPost, lantern, lanternRoof);
  g.position.set(x, BANK_Y, z);
  g.rotation.y = ry;
  g.scale.setScalar(s);
  return g;
}

function buildWorld(): World {
  const root = new THREE.Group();
  const R = rng(73);
  const grassM = texMat(TEX.grass());
  const dirtM = texMat(TEX.dirt());
  const woodM = texMat(TEX.wood());
  const stoneM = texMat(TEX.stone());

  // Latar v3: hutan faset berlapis + bukit, bukan dinding datar.
  for (let i = 0; i < 26; i++) {
    const x = -13 + i * 1.05 + (R() - 0.5) * 0.7;
    const z = -10.5 - R() * 3.5;
    const b = facetBlob(1.15 + R() * 0.95, CANOPY[Math.floor(R() * CANOPY.length)], 2000 + i * 29,
      x, 2.7 + R() * 2.4, z, 1);
    b.scale.y = 0.85;
    b.castShadow = false;
    root.add(b);
  }
  for (const side of [-1, 1]) {
    const hill = facetBlob(7.5, '#5d9450', side > 0 ? 3100 : 3200, side * 8.5, -3.2, -15, 1);
    hill.scale.set(1.3, 0.62, 0.7);
    hill.castShadow = false;
    root.add(hill);
    for (let i = 0; i < 10; i++) {
      const b = facetBlob(1.1 + R() * 1.1, CANOPY[Math.floor(R() * CANOPY.length)], 3300 + side * 100 + i * 31,
        side * (8.5 + R() * 3.5), 1.4 + R() * 3.2, -2 - R() * 8, 1);
      b.scale.y = 0.85;
      b.castShadow = false;
      root.add(b);
    }
  }
  // Pohon rindang + palem + bambu midground (asimetris, dipilih).
  root.add(buildTree(-6.9, -4.8, 1.1, 101));
  root.add(buildTree(5.2, -5.8, 0.95, 202));
  root.add(buildTree(6.4, -3.2, 0.9, 303));
  root.add(buildTree(-4.2, -7.4, 1.15, 404));
  root.add(buildPalm(-4.9, -1.9, 1.0, 505, 1));
  root.add(buildPalm(5.4, -2.4, 0.92, 606, -1));
  root.add(buildPalm(3.9, -8.2, 1.2, 707, -1));
  root.add(buildBamboo(-6.6, -2.8, 1.05, 808));
  root.add(buildBamboo(6.9, -5.4, 1.15, 909));
  root.add(buildBamboo(-2.9, -8.6, 1.25, 111));
  [[-3.4, -3.4, 1.1], [3.3, -3.8, 1.0], [-5.2, 0.6, 0.9], [5.0, 0.9, 0.95], [-2.8, -5.8, 1.2], [2.7, -6.4, 1.1]].forEach(([x, z, sc], i) => {
    root.add(buildBush(x, z, sc, 1000 + i * 37));
  });

  // Tanah tepi + lereng + dasar + air bertekstur.
  for (const side of [-1, 1]) {
    const bank = box(8.4, 0.9, 30, grassM, side * (SPAN + 4.2), BANK_Y - 0.45, -4);
    bank.castShadow = false;
    root.add(bank);
    const slopeTex = TEX.dirt(); slopeTex.repeat.set(1, 16);
    const slope = box(0.55, 0.1, 30, texMat(slopeTex, '#cbb086'), side * (SPAN + 0.02), -0.26, -4);
    slope.rotation.z = side * 0.52;
    slope.castShadow = false;
    root.add(slope);
  }
  const bed = box(SPAN * 2 + 0.3, 0.12, 30, texMat(TEX.dirt(), '#d8c49a'), 0, -0.92, -4);
  bed.castShadow = false;
  root.add(bed);
  const waterTex = TEX.water();
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(SPAN * 2, 30),
    twoTone(new THREE.MeshLambertMaterial({map: waterTex, transparent: true, opacity: 0.94}))
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER_Y, -4);
  water.receiveShadow = true;
  root.add(water);
  const patch = (w: number, d: number, x: number, z: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), dirtM);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.045, z);
    p.receiveShadow = true;
    root.add(p);
  };
  patch(2.5, 1.5, -2.45, 0.1);
  patch(2.5, 1.5, 2.45, -0.05);
  patch(1.7, 1.1, -3.3, 1.6);

  // Batu sungai/tepi asimetris.
  const stoneDefs: [number, number, number][] = [
    [-0.95, -2.6, 0.3], [0.8, -3.8, 0.24], [-0.5, 2.9, 0.27], [1.0, 4.4, 0.2],
    [-1.95, -1.7, 0.34], [2.05, 1.9, 0.28], [-2.7, 2.6, 0.22], [0.35, -5.6, 0.32],
  ];
  stoneDefs.forEach(([x, z, r]) => {
    const inRiver = Math.abs(x) < SPAN;
    const st = sph(r, stoneM, x, inRiver ? WATER_Y - r * 0.3 : BANK_Y + r * 0.38, z);
    st.scale.y = 0.66;
    root.add(st);
  });

  const houseL = buildHouse(-4.35, -3.55, 1.12, 0.42, '#ffffff');
  const houseR = buildHouse(5.6, -7.4, 0.78, -0.32, '#e8c9a8');
  root.add(houseL, houseR);

  // Tanah faset: permukaan terdeformasi + warna per faset di kedua tepi.
  for (const side of [-1, 1]) {
    const gGeo = new THREE.PlaneGeometry(8.6, 30, 16, 44).toNonIndexed();
    const gp = gGeo.attributes.position as THREE.BufferAttribute;
    const gCols = new Float32Array(gp.count * 3);
    const greens = ['#5da24c', '#549747', '#6fae4e', '#7fae4a', '#8fae52'].map((c) => new THREE.Color(c));
    const browns = ['#a97e4f', '#966f42', '#bc905c'].map((c) => new THREE.Color(c));
    const gR = rng(side > 0 ? 4200 : 4300);
    const disp = new Map<string, number>();
    for (let i = 0; i < gp.count; i++) {
      const key = `${gp.getX(i).toFixed(2)},${gp.getY(i).toFixed(2)}`;
      if (!disp.has(key)) disp.set(key, (gR() - 0.5) * 0.09);
      gp.setZ(i, disp.get(key)!);
    }
    for (let f = 0; f < gp.count; f += 3) {
      const c = (gR() < 0.16 ? browns[Math.floor(gR() * 3)] : greens[Math.floor(gR() * greens.length)])
        .clone().offsetHSL(0, 0, (gR() - 0.5) * 0.05);
      for (let k = 0; k < 3; k++) gCols.set([c.r, c.g, c.b], (f + k) * 3);
    }
    gGeo.setAttribute('color', new THREE.BufferAttribute(gCols, 3));
    gGeo.computeVertexNormals();
    const ground = new THREE.Mesh(gGeo, facetMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(side * (SPAN + 4.3), BANK_Y + 0.012, -4);
    ground.receiveShadow = true;
    root.add(ground);
  }
  // Vegetasi padat instancing: rumput, bunga, daun jatuh, batu kecil.
  const dummy = new THREE.Object3D();
  const scatterPos = (count: number, seed: number): [number, number][] => {
    const sR = rng(seed);
    const out: [number, number][] = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 30) {
      const side = sR() < 0.5 ? -1 : 1;
      const x = side * (SPAN + 0.25 + Math.pow(sR(), 1.4) * 6.4);
      const z = 3.6 - sR() * 15.5;
      // Jaga area aksi tengah tetap terbaca.
      if (Math.abs(x) < 3.4 && z > -1.6 && z < 2.2 && sR() < 0.78) continue;
      out.push([x, z]);
    }
    return out;
  };
  const grassInst = new THREE.InstancedMesh(facetGeo(0.16, '#5da24c', 5100, 0), facetMat, 850);
  scatterPos(850, 5200).forEach(([x, z], i) => {
    dummy.position.set(x, BANK_Y + 0.1, z);
    dummy.rotation.set((R() - 0.5) * 0.5, R() * Math.PI, (R() - 0.5) * 0.5);
    dummy.scale.set(0.55 + R() * 0.7, 1.5 + R() * 1.7, 0.55 + R() * 0.7);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
  });
  grassInst.castShadow = false; grassInst.receiveShadow = true;
  root.add(grassInst);
  const flowerInst = new THREE.InstancedMesh(facetGeo(0.075, '#f2a03d', 5300, 0), facetMat, 220);
  scatterPos(220, 5400).forEach(([x, z], i) => {
    dummy.position.set(x, BANK_Y + 0.16 + R() * 0.12, z);
    dummy.rotation.set(R() * 3, R() * 3, R() * 3);
    const sc = 0.7 + R() * 0.9;
    dummy.scale.set(sc, sc * 0.75, sc);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
  });
  flowerInst.castShadow = false;
  root.add(flowerInst);
  const leafFallInst = new THREE.InstancedMesh(facetGeo(0.13, '#c98d54', 5500, 0), facetMat, 320);
  scatterPos(320, 5600).forEach(([x, z], i) => {
    dummy.position.set(x, BANK_Y + 0.035, z);
    dummy.rotation.set(0, R() * Math.PI, 0);
    dummy.scale.set(1 + R(), 0.12, 0.7 + R() * 0.6);
    dummy.updateMatrix();
    leafFallInst.setMatrixAt(i, dummy.matrix);
  });
  leafFallInst.castShadow = false; leafFallInst.receiveShadow = true;
  root.add(leafFallInst);
  const rockInst = new THREE.InstancedMesh(facetGeo(0.24, '#8d979e', 5700, 0), facetMat, 150);
  scatterPos(150, 5800).forEach(([x, z], i) => {
    dummy.position.set(x, BANK_Y + 0.05, z);
    dummy.rotation.set(R() * 3, R() * 3, R() * 3);
    const sc = 0.35 + R() * 1.1;
    dummy.scale.set(sc, sc * 0.62, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  });
  rockInst.castShadow = true; rockInst.receiveShadow = true;
  root.add(rockInst);
  // Batu tepi sungai faset rapat.
  const bankRockInst = new THREE.InstancedMesh(facetGeo(0.3, '#7c878f', 5900, 0), facetMat, 130);
  for (let i = 0; i < 130; i++) {
    const side = i % 2 ? 1 : -1;
    dummy.position.set(side * (SPAN + 0.08 + R() * 0.4), -0.28 + R() * 0.34, 4.2 - R() * 16);
    dummy.rotation.set(R() * 3, R() * 3, R() * 3);
    const sc = 0.5 + R() * 1.2;
    dummy.scale.set(sc, sc * 0.66, sc);
    dummy.updateMatrix();
    bankRockInst.setMatrixAt(i, dummy.matrix);
  }
  bankRockInst.castShadow = true; bankRockInst.receiveShadow = true;
  root.add(bankRockInst);
  // Jalan setapak batu menuju jembatan + sumur kecil + jemuran + perahu.
  for (let i = 0; i < 7; i++) {
    for (const side of [-1, 1]) {
      const step = facetBlob(0.3, '#a7b2b8', 6100 + i * 7 + (side > 0 ? 3 : 0),
        side * (1.85 + i * 0.52), BANK_Y + 0.03, 0.55 + Math.sin(i * 1.7) * 0.22, 0);
      step.scale.set(1.25, 0.22, 0.95);
      root.add(step);
    }
  }
  const well = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const st = facetBlob(0.2, '#8d979e', 6200 + i * 11, Math.cos(a) * 0.42, 0.22, Math.sin(a) * 0.42, 0);
    st.scale.y = 1.15;
    well.add(st);
  }
  const wellWater = cyl(0.38, 0.38, 0.05, mat('#2f9db8'), 0, 0.34, 0, 14);
  well.add(wellWater);
  for (const side of [-1, 1]) well.add(cyl(0.045, 0.055, 1.05, woodM, side * 0.5, 0.52, 0, 7));
  const wellRoof = cone(0.78, 0.42, texMat(TEX.thatch()), 0, 1.28, 0, 4);
  wellRoof.rotation.y = Math.PI / 4;
  well.add(wellRoof);
  well.position.set(-3.9, BANK_Y, 1.35);
  root.add(well);
  const clothes = new THREE.Group();
  for (const side of [-1, 1]) clothes.add(cyl(0.04, 0.05, 1.5, woodM, side * 0.95, 0.75, 0, 6));
  const line = cyl(0.014, 0.014, 1.95, mat('#f6ecd4'), 0, 1.46, 0, 5);
  line.rotation.z = Math.PI / 2;
  clothes.add(line);
  [['#e4572e', -0.62], ['#f6ecd4', -0.2], ['#2f9db8', 0.24], ['#f2a03d', 0.66]].forEach(([col, dx]) => {
    clothes.add(box(0.36, 0.5, 0.03, mat(col as string), dx as number, 1.18, 0));
  });
  clothes.position.set(4.15, BANK_Y, -1.15);
  clothes.rotation.y = -0.5;
  root.add(clothes);
  const boat = new THREE.Group();
  const hull = facetBlob(0.62, '#9c6b3d', 6300, 0, 0, 0, 1);
  hull.scale.set(0.75, 0.42, 2.5);
  boat.add(hull);
  boat.add(box(0.72, 0.08, 2.2, woodM, 0, 0.2, 0));
  boat.add(box(0.6, 0.07, 0.34, woodM, 0, 0.28, -0.5));
  boat.add(box(0.6, 0.07, 0.34, woodM, 0, 0.28, 0.45));
  const oar = cyl(0.03, 0.03, 1.35, woodM, 0.5, 0.35, 0.25, 6);
  oar.rotation.z = 0.85; oar.rotation.x = 0.35;
  boat.add(oar);
  boat.position.set(0.78, WATER_Y + 0.12, -4.6);
  boat.rotation.y = 0.16;
  root.add(boat);
  // Lentera batu tepi jalan + pagar bambu pendek.
  for (const [lx, lz] of [[-3.15, 2.15], [3.05, 2.0]] as [number, number][]) {
    const post = cyl(0.07, 0.1, 0.62, stoneM, lx, BANK_Y + 0.31, lz, 7);
    const lamp = box(0.24, 0.28, 0.24, basic('#ffca7a'), lx, BANK_Y + 0.78, lz);
    lamp.castShadow = false;
    const cap = cone(0.27, 0.2, stoneM, lx, BANK_Y + 1.02, lz, 4);
    cap.rotation.y = Math.PI / 4;
    root.add(post, lamp, cap);
  }
  for (let i = 0; i < 9; i++) {
    const fx = -5.6 + i * 0.42;
    root.add(cyl(0.035, 0.045, 0.72, mat('#a8c46a'), fx, BANK_Y + 0.36, -2.75 + Math.sin(i) * 0.05, 6));
  }
  const fenceRail = cyl(0.028, 0.028, 3.6, mat('#7fae4a'), -3.92, BANK_Y + 0.58, -2.75, 6);
  fenceRail.rotation.z = Math.PI / 2;
  root.add(fenceRail);

  // Rumpun rumput (bergoyang) di tepi + foreground tracking.
  const tufts: Tuft[] = [];
  const tuftAt = (x: number, z: number, s: number, parent: THREE.Group) => {
    const g = new THREE.Group();
    const leafM = texMat(TEX.leaf());
    for (let i = 0; i < 5; i++) {
      const blade = cone(0.065, 0.58, leafM, (i - 2) * 0.11, 0.27, (R() - 0.5) * 0.16, 6);
      blade.rotation.z = (i - 2) * 0.24;
      blade.scale.z = 0.4;
      g.add(blade);
    }
    g.position.set(x, BANK_Y, z);
    g.scale.setScalar(s);
    parent.add(g);
    tufts.push({g, seed: R() * 10});
    return g;
  };
  [[-2.3, 1.9], [-3.1, -0.9], [2.4, 1.7], [3.2, -1.2], [-1.95, -2.2], [1.9, -2.6]].forEach(([x, z]) => tuftAt(x, z, 0.65 + R() * 0.35, root));

  // Foreground per shot (menutupi tepi frame, kedalaman nyata).
  const fg: Record<string, THREE.Group> = {};
  const mkFg = (name: string) => { const g = new THREE.Group(); fg[name] = g; root.add(g); return g; };
  const fg1 = mkFg('s1');
  fg1.add(leafCluster(-2.38, -0.58, 3.45, 1.05, 1));
  const branch1 = cyl(0.07, 0.1, 3.4, woodM, -2.65, 4.15, 3.35, 8);
  branch1.rotation.z = 1.15;
  fg1.add(branch1, leafCluster(-2.25, 3.78, 3.3, 0.9, 1));
  const fg2 = mkFg('s2');
  [-0.62, 1.18].forEach((x, i) => tuftAt(x, 2.1 + i * 0.25, 0.72, fg2));
  const log2 = cyl(0.11, 0.14, 1.9, woodM, 1.42, -0.58, 2.15, 10);
  log2.rotation.z = 1.32;
  log2.rotation.y = 0.4;
  fg2.add(log2);
  const fg4 = mkFg('s4');
  fg4.add(leafCluster(1.58, -0.68, 3.35, 0.95, -1));
  const fg5 = mkFg('s5');
  [-3.35, 3.35].forEach((x) => tuftAt(x, 2.0, 0.9, fg5));
  const fg6 = mkFg('s6');
  const branch6 = cyl(0.09, 0.13, 4.2, woodM, -2.05, 4.2, 4.3, 8);
  branch6.rotation.z = -1.05;
  fg6.add(branch6, leafCluster(-1.58, 3.8, 4.25, 1.0, 1));

  // Papan datar: 9 segmen kayu bertekstur.
  const plankSegs: Seg[] = [];
  for (let i = 0; i < 9; i++) {
    const x = -1.36 + i * 0.34;
    const m = box(0.355, 0.09, 0.74, woodM, x, 0.3, 0);
    root.add(m);
    plankSegs.push({m, x, seed: R()});
  }
  const cracks: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const c = box(0.05, 0.02, 0.5 - i * 0.06, basic('#3a2612'), -0.16 + i * 0.09, 0.36, (i % 2 ? 0.1 : -0.08));
    c.rotation.y = (i - 2) * 0.35;
    c.castShadow = false;
    root.add(c);
    cracks.push(c);
  }
  // Cipratan + cincin riak + busa aliran.
  const splash: Drop[] = [];
  for (let i = 0; i < 30; i++) {
    const m = sph(0.06 + R() * 0.055, basic('#e2f5fb'), 0, -5, 0);
    m.castShadow = false;
    root.add(m);
    splash.push({m, vx: (R() - 0.5) * 2.6, vy: 2.2 + R() * 2.4, vz: (R() - 0.5) * 2.2, seed: R()});
  }
  const rings: Ring[] = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 28),
      new THREE.MeshBasicMaterial({color: '#eaf7fb', transparent: true, opacity: 0.5, depthWrite: false}));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0.1, WATER_Y + 0.02, 0.15);
    m.layers.set(NOINK);
    root.add(m);
    rings.push({m, seed: R()});
  }
  const foam: Foam[] = [];
  for (let i = 0; i < 14; i++) {
    const m = box(0.2 + R() * 0.24, 0.015, 0.05, basic('#dff3f8', 0.55), 0, WATER_Y + 0.015, 0);
    m.castShadow = false;
    root.add(m);
    foam.push({m, x: -1.05 + R() * 2.1, seed: R(), speed: 0.55 + R() * 0.5});
  }

  // Jembatan lengkung: tumpuan batu, rusuk, dek, tiang + tali.
  const abutments: Piece[] = [];
  for (const side of [-1, 1]) {
    const defs: [number, number, number, number][] = [
      [0, -0.42, -0.34, 0.42], [0.05, -0.4, 0.36, 0.4], [-0.08, -0.05, 0, 0.44],
      [0.1, 0.28, -0.3, 0.36], [-0.05, 0.3, 0.32, 0.34], [0, 0.55, 0, 0.36],
    ];
    defs.forEach(([dx, y, z, r], i) => {
      const m = sph(r, stoneM, side * (SPAN + 0.12) + dx, y, z);
      m.scale.y = 0.72;
      root.add(m);
      abutments.push({m, x: m.position.x, y, z, order: i + (side > 0 ? 2 : 0), rotZ: 0});
    });
  }
  const archSegs: Piece[] = [];
  const deckPlanks: Piece[] = [];
  const posts: Piece[] = [];
  for (let i = 0; i < 11; i++) {
    const x = -1.25 + i * 0.25;
    for (const z of [-0.42, 0.42]) {
      const m = box(0.31, 0.17, 0.15, woodM, x, archY(x) - 0.14, z);
      m.rotation.z = archAngle(x);
      root.add(m);
      archSegs.push({m, x, y: archY(x) - 0.14, z, order: Math.abs(i - 5), rotZ: archAngle(x)});
    }
    const deck = box(0.27, 0.08, 1.08, woodM, x, archY(x) + 0.02, 0);
    deck.rotation.z = archAngle(x);
    root.add(deck);
    deckPlanks.push({m: deck, x, y: archY(x) + 0.02, z: 0, order: i, rotZ: archAngle(x)});
  }
  const postXs = [-1.2, -0.6, 0, 0.6, 1.2];
  postXs.forEach((x, i) => {
    for (const z of [-0.5, 0.5]) {
      const m = cyl(0.045, 0.055, 0.66, woodM, x, archY(x) + 0.36, z, 8);
      root.add(m);
      posts.push({m, x, y: archY(x) + 0.36, z, order: i, rotZ: 0});
    }
  });
  const ropes: THREE.Group[] = [];
  for (const z of [-0.5, 0.5]) {
    const g = new THREE.Group();
    for (let i = 0; i < postXs.length - 1; i++) {
      const x0 = postXs[i], x1 = postXs[i + 1];
      const y0 = archY(x0) + 0.66, y1 = archY(x1) + 0.66;
      for (let j = 0; j < 3; j++) {
        const u0 = j / 3, u1 = (j + 1) / 3;
        const sag = (u: number) => Math.sin(u * Math.PI) * 0.09;
        const ax = mix(x0, x1, u0), ay = mix(y0, y1, u0) - sag(u0);
        const bx = mix(x0, x1, u1), by = mix(y0, y1, u1) - sag(u1);
        const len = Math.hypot(bx - ax, by - ay);
        const seg = cyl(0.028, 0.028, len, mat('#c9a86e'), (ax + bx) / 2, (ay + by) / 2, z, 6);
        seg.rotation.z = Math.atan2(by - ay, bx - ax) - Math.PI / 2;
        g.add(seg);
      }
    }
    root.add(g);
    ropes.push(g);
  }
  const carryPlank = box(0.95, 0.07, 0.42, woodM, 0, -5, 0);
  root.add(carryPlank);
  const dust: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const m = sph(0.16, basic('#e8dcc0', 0.4), 0, -5, 0);
    m.castShadow = false;
    root.add(m);
    dust.push(m);
  }

  // Diagram S3: papan kertas besar, atas papan datar, bawah lengkung.
  const dg = new THREE.Group();
  const boardEdge = box(3.75, 6.5, 0.1, woodM, 0, 2.05, -0.46);
  const board = box(3.55, 6.3, 0.1, texMat(TEX.paper()), 0, 2.05, -0.38);
  board.castShadow = false;
  board.receiveShadow = false;
  boardEdge.castShadow = false;
  dg.add(boardEdge, board);
  const topSegs: Seg[] = [];
  for (let i = 0; i < 7; i++) {
    const x = -1.14 + i * 0.38;
    const m = box(0.395, 0.11, 0.14, woodM, x, 3.85, -0.22);
    m.castShadow = false;
    dg.add(m);
    topSegs.push({m, x, seed: R()});
  }
  for (const side of [-1, 1]) {
    const sup = sph(0.3, stoneM, side * 1.28, 3.55, -0.22);
    sup.scale.y = 0.75;
    dg.add(sup);
    const sup2 = sph(0.34, stoneM, side * 1.34, 0.95, -0.22);
    sup2.scale.y = 0.78;
    const sup3 = sph(0.27, stoneM, side * 1.3, 1.31, -0.22);
    sup3.scale.y = 0.75;
    dg.add(sup2, sup3);
  }
  const redArrow = makeArrow('#d93a1e', 0.8, 0.1);
  redArrow.position.set(0, 4.2, -0.1);
  dg.add(redArrow);
  const crackLines: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const c = box(0.045, 0.34, 0.03, basic('#3a2612'), -0.12 + i * 0.09, 3.7 - (i % 2) * 0.1, -0.12);
    c.rotation.z = (i - 1.5) * 0.4;
    c.castShadow = false;
    dg.add(c);
    crackLines.push(c);
  }
  const divider = box(3.15, 0.035, 0.03, mat('#b09a6e'), 0, 3.02, -0.3);
  divider.castShadow = false;
  dg.add(divider);
  for (let i = 0; i < 11; i++) {
    const x = -1.25 + i * 0.25;
    const y = 1.45 + 0.78 * (1 - (x / 1.25) * (x / 1.25));
    const m = box(0.31, 0.16, 0.14, woodM, x, y, -0.22);
    m.castShadow = false;
    m.rotation.z = Math.atan((-2 * 0.78 * x) / (1.25 * 1.25));
    dg.add(m);
  }
  const ground = box(3.15, 0.05, 0.03, mat('#8a6a44'), 0, 0.72, -0.3);
  dg.add(ground);
  for (let i = 0; i < 9; i++) {
    const hatch = box(0.03, 0.22, 0.02, mat('#b09a6e'), -1.4 + i * 0.35, 0.58, -0.3);
    hatch.rotation.z = 0.6;
    dg.add(hatch);
  }
  const tealArrows = [makeArrow('#128a7a', 0.42, 0.07), makeArrow('#128a7a', 0.42, 0.07)];
  tealArrows.forEach((a) => dg.add(a));
  const abutGlow: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const glow = sph(0.44, basic('#ffd23f', 0.35), side * 1.34, 1.13, -0.3);
    glow.castShadow = false;
    dg.add(glow);
    abutGlow.push(glow);
  }
  root.add(dg);

  return {
    root, waterTex, plankSegs, cracks, splash, rings, foam, tufts, fg,
    houseL, houseR, abutments, archSegs, deckPlanks, posts, ropes,
    carryPlank, dust,
    diagram: {g: dg, topSegs, redArrow, crackLines, tealArrows, abutGlow},
  };
}

// ---- Kamera: 6 shot tegas (cut), bergerak di tiap shot ----
const SHOTS = [0, 3.5, 7, 10, 14.5, 17.5, 20];
const shotAt = (t: number) => {
  for (let i = 0; i < 6; i++) if (t < SHOTS[i + 1]) return i;
  return 5;
};
function anakAt(t: number): {pos: [number, number, number]; walk: number; shadow: number; squash: number} {
  if (t < 3.5) {
    const bounce = Math.max(0, Math.sin(t * 4.2)) * 0.05 * spanProgress(t, 2.9, 3.5);
    return {pos: [-1.66, BANK_Y + bounce, 1.42], walk: 0, shadow: 0.42, squash: 0};
  }
  if (t < 5.3) {
    const u = smoother(spanProgress(t, 3.5, 5.3));
    const x = mix(-1.6, -0.05, u);
    const onPlank = clamp(spanProgress(x, -1.55, -1.3));
    const y = mix(BANK_Y, plankTopY(x, t) + 0.05, onPlank);
    return {pos: [x, y, mix(1.42, 0, clamp(spanProgress(t, 3.5, 4.15)))],
      walk: Math.sin(clamp(spanProgress(t, 3.5, 5.3)) * Math.PI) * 0.85, shadow: 0.3, squash: 0};
  }
  if (t < 6.3) {
    const tremble = Math.sin(t * 40) * 0.014 * spanProgress(t, 5.5, 6.1);
    return {pos: [-0.02, plankTopY(0, t) + 0.05 + tremble, 0], walk: 0, shadow: 0.28, squash: 0};
  }
  if (t < 6.62) {
    const u = clamp(spanProgress(t, 6.3, 6.62));
    return {pos: [mix(-0.02, 0.14, u), mix(plankTopY(0, 6.3) + 0.05, -0.82, u * u), mix(0, 0.2, u)],
      walk: 0, shadow: 0.12, squash: 0};
  }
  if (t < 10) {
    return {pos: [0.14, -0.82 + Math.sin(t * 5.5) * 0.02, 0.2], walk: 0, shadow: 0.1, squash: 0.07};
  }
  if (t < 12.3) {
    const u = smoother(spanProgress(t, 10, 12.3));
    const bob = Math.abs(Math.sin(t * 7)) * 0.045;
    return {pos: [mix(-1.26, -0.96, u), BANK_Y + bob, 2.48],
      walk: Math.sin(clamp(spanProgress(t, 10, 12.3)) * Math.PI) * 0.8, shadow: 0.42, squash: 0};
  }
  if (t < 14.5) {
    const hop = t > 13.75 && t < 14.25 ? Math.sin(spanProgress(t, 13.75, 14.25) * Math.PI) * 0.16 : 0;
    return {pos: [-0.96, BANK_Y + hop, 2.42], walk: 0, shadow: 0.42, squash: 0};
  }
  if (t < 17.5) {
    const u = smoother(spanProgress(t, 14.5, 17.5));
    const x = mix(-1.98, 2.02, u);
    const onBridge = clamp(spanProgress(1.72 - Math.abs(x), 0, 0.4));
    let y = mix(BANK_Y, archY(clamp(x, -SPAN, SPAN)) + 0.07, onBridge);
    let squash = 0;
    if (t > 15.62 && t < 15.82) squash = Math.sin(spanProgress(t, 15.62, 15.82) * Math.PI) * 0.13;
    if (t >= 15.82 && t < 16.34) y += Math.sin(spanProgress(t, 15.82, 16.34) * Math.PI) * 0.42;
    if (t >= 16.34 && t < 16.56) squash = Math.sin(spanProgress(t, 16.34, 16.56) * Math.PI) * 0.11;
    const airborne = t >= 15.82 && t < 16.34;
    return {pos: [x, y, mix(0.85, 0, clamp(spanProgress(t, 14.5, 15.1)))],
      walk: airborne ? 0 : Math.sin(clamp(spanProgress(t, 14.5, 17.5)) * Math.PI) * 0.9,
      shadow: airborne ? 0.18 : 0.3, squash};
  }
  const cheer = Math.abs(Math.sin((t - 17.5) * 6.2)) * 0.1;
  return {pos: [0, archY(0) + 0.07 + cheer, 0], walk: 0, shadow: 0.3, squash: 0};
}

type V3 = [number, number, number];
function camAt(t: number): {pos: V3; look: V3} {
  const shot = shotAt(t);
  const u = smoother(spanProgress(t, SHOTS[shot], SHOTS[shot + 1]));
  const L = (a: V3, b: V3): V3 => [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)];
  switch (shot) {
    case 0: return {pos: L([-0.48, 1.22, 7.02], [-0.28, 1.34, 6.52]), look: L([-1.78, 1.5, 0.2], [-1.66, 1.44, 0.2])};
    case 1: return {pos: L([1.3, 0.52, 4.8], [0.88, 0.44, 4.28]), look: L([-0.3, 0.62, 0], [-0.05, 0.48, 0])};
    case 2: return {pos: L([0, 2.28, 7.75], [0, 2.14, 7.18]), look: [0, 2.05, -0.3]};
    case 3: return {pos: L([0.38, 1.88, 7.95], [0.16, 1.78, 7.5]), look: L([0.0, 1.0, 0], [0.04, 0.95, 0])};
    case 4: {
      const ax = anakAt(t).pos[0];
      return {pos: [ax * 0.72 - 0.3, 0.88, 4.62], look: [ax + 0.18, 1.22, 0]};
    }
    default: return {pos: L([0.6, 2.55, 9.7], [0.38, 2.38, 9.15]), look: [0, 1.28, 0]};
  }
}

function Scene() {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const {scene, camera, gl, advance} = useThree();
  const ready = useMemo(() => delayRender(`jembatan chibi frame ${frame}`), [frame]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      advance(performance.now());
      (gl.getContext() as WebGL2RenderingContext).finish();
      continueRender(ready);
    });
    return () => { cancelAnimationFrame(id); continueRender(ready); };
  }, [ready, advance, gl]);

  const world = useMemo(buildWorld, []);
  const mandor = useMemo(() => createChibiActor('mandor'), []);
  const istri = useMemo(() => createChibiActor('istri'), []);
  const anak = useMemo(() => createChibiActor('anak'), []);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);
  const shot = shotAt(t);

  const cam = camera as THREE.PerspectiveCamera;
  const ck = camAt(t);
  const shake = t > 6.3 && t < 7.05 ? Math.exp(-(t - 6.3) * 3.4) * 0.07 : 0;
  cam.position.set(ck.pos[0] + Math.sin(t * 49) * shake, ck.pos[1] + Math.cos(t * 57) * shake, ck.pos[2]);
  cam.fov = 50;
  cam.near = 0.1;
  cam.far = 90;
  cam.lookAt(ck.look[0], ck.look[1], ck.look[2]);
  cam.updateProjectionMatrix();
  cam.layers.enable(NOINK);
  scene.fog = new THREE.Fog(new THREE.Color('#f2e3c2'), 22, 58);
  gl.setClearColor(new THREE.Color('#cfe8ef'));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  TONE.uLitCol.value.set(1.5, 1.38, 1.18);
  TONE.uShadeCol.value.set(0.62, 0.66, 0.72);
  sunTarget.position.set(0, 1, 0);
  sunTarget.updateMatrixWorld();

  // Dunia hidup: air mengalir, busa, rumpun bergoyang.
  world.waterTex.offset.y = -((t * 0.05) % 1);
  world.foam.forEach((f) => {
    f.m.position.set(f.x + Math.sin(t * 0.9 + f.seed * 9) * 0.07, WATER_Y + 0.018,
      -7.5 + ((f.seed * 14 + t * f.speed) % 14));
    f.m.visible = shot !== 2;
  });
  world.tufts.forEach((tu) => {
    tu.g.rotation.z = Math.sin(t * 2.2 + tu.seed) * 0.06;
    tu.g.rotation.x = Math.cos(t * 1.8 + tu.seed * 1.3) * 0.04;
  });
  world.rings.forEach((r, i) => {
    const splashRing = t > 6.58 && t < 7.6;
    const phase = splashRing ? ((t - 6.58) * 0.9 + i / 4) % 1 : (t * 0.18 + r.seed) % 1;
    const s = splashRing ? 0.4 + phase * 1.7 : 0.25 + phase * 0.8;
    r.m.position.x = splashRing ? 0.14 : -0.95;
    r.m.position.z = splashRing ? 0.2 : -2.6;
    r.m.scale.set(s, s, s);
    r.m.material.opacity = (1 - phase) * (splashRing ? 0.8 : 0.4);
    r.m.visible = shot !== 2;
  });

  // Visibilitas per shot: elemen dipilih, bukan semua tampil.
  world.fg.s1.visible = shot === 0;
  world.fg.s2.visible = shot === 1;
  world.fg.s4.visible = shot === 3;
  world.fg.s5.visible = shot === 4;
  world.fg.s6.visible = shot === 5;
  world.houseL.visible = shot !== 2;
  world.houseR.visible = shot >= 3;
  world.diagram.g.visible = shot === 2;

  // Papan datar: dipasang (S1), menekuk/retak/patah (S2).
  const install = smoother(spanProgress(t, 1.55, 3.05));
  const settle = t > 3.1 && t < 3.5 ? Math.sin(spanProgress(t, 3.1, 3.5) * Math.PI * 2) * 0.03 * (1 - spanProgress(t, 3.1, 3.5)) : 0;
  const sag = sagAt(t);
  world.plankSegs.forEach((seg) => {
    const profile = Math.max(0, 1 - (seg.x / SPAN) * (seg.x / SPAN));
    const fall = clamp(spanProgress(t, 6.3 + Math.abs(seg.x) * 0.06, 6.78 + Math.abs(seg.x) * 0.06));
    const fe = fall * fall;
    const bob = fall >= 1 ? Math.sin(t * 2.1 + seg.seed * 7) * 0.025 : 0;
    const y = mix(0.26 - sag * profile + Math.sin(install * Math.PI) * 0.16 + settle, WATER_Y + 0.02 + bob, fe);
    seg.m.position.set(seg.x - (1 - install) * 1.18 + Math.sign(seg.x) * fe * 0.22, y, fe * (0.25 + seg.seed * 0.3));
    seg.m.rotation.z = Math.atan((2 * sag * seg.x) / (SPAN * SPAN)) * (1 - fe)
      + Math.sign(seg.x) * fe * 0.75 + (1 - install) * 0.03;
    seg.m.rotation.x = fe * (seg.seed - 0.5) * 0.3;
    seg.m.visible = shot === 0 || shot === 1;
  });
  world.cracks.forEach((c, i) => {
    const on = spanProgress(t, 5.3 + i * 0.1, 5.75 + i * 0.1) * (1 - spanProgress(t, 6.25, 6.4));
    c.visible = shot === 1 && on > 0.04;
    c.scale.set(1, 1, Math.max(0.05, on));
    c.position.y = plankTopY(c.position.x, t) + 0.012;
  });
  world.splash.forEach((d) => {
    const u = t - 6.56 - d.seed * 0.1;
    d.m.visible = shot === 1 && u > 0 && u < 0.85;
    if (d.m.visible) {
      d.m.position.set(0.14 + d.vx * u, WATER_Y + 0.05 + d.vy * u - 4.6 * u * u, 0.2 + d.vz * u);
      const s = 1 - u * 0.5;
      d.m.scale.set(s, s * 1.4, s);
    }
  });

  // Diagram S3: beban menekan tengah, lalu mengalir ke tumpuan.
  if (shot === 2) {
    const dSag = 0.34 * smoother(spanProgress(t, 7.25, 8.35));
    world.diagram.topSegs.forEach((seg) => {
      const profile = Math.max(0, 1 - (seg.x / 1.33) * (seg.x / 1.33));
      seg.m.position.y = 3.85 - dSag * profile;
      seg.m.rotation.z = Math.atan((2 * dSag * seg.x) / (1.33 * 1.33));
    });
    const pulse = 0.5 + 0.5 * Math.sin(t * 4.4);
    const arrowIn = spanProgress(t, 7.15, 7.45) * (1 - spanProgress(t, 8.45, 8.75));
    world.diagram.redArrow.visible = arrowIn > 0.03;
    world.diagram.redArrow.position.y = 4.27 - dSag + pulse * 0.16;
    const as = Math.max(0.01, arrowIn) * (0.92 + pulse * 0.14);
    world.diagram.redArrow.scale.set(as, as, as);
    world.diagram.crackLines.forEach((c, i) => {
      const on = spanProgress(t, 7.95 + i * 0.09, 8.3 + i * 0.09);
      c.visible = on > 0.04;
      c.scale.set(1, Math.max(0.05, on), 1);
      c.position.y = 3.75 - dSag - (i % 2) * 0.1;
    });
    world.diagram.tealArrows.forEach((a, i) => {
      const side = i === 0 ? -1 : 1;
      const u = clamp(spanProgress(t, 8.55, 9.75));
      const x = side * mix(0.12, 1.22, smoother(u));
      const y = 1.45 + 0.78 * (1 - (x / 1.25) * (x / 1.25)) + 0.34;
      const slope = (-2 * 0.78 * x) / (1.25 * 1.25);
      const theta = Math.atan2(slope * side, side);
      a.position.set(x, y, -0.08);
      a.rotation.z = theta + Math.PI / 2;
      const s = spanProgress(t, 8.5, 8.75) * (0.95 + 0.1 * Math.sin(t * 5 + i * 2));
      a.scale.set(Math.max(0.01, s), Math.max(0.01, s), Math.max(0.01, s));
      a.visible = t > 8.5;
    });
    world.diagram.abutGlow.forEach((g, i) => {
      const on = spanProgress(t, 9.35, 9.65);
      g.visible = on > 0.03;
      const s = on * (1 + Math.sin(t * 6 + i * 2) * 0.12);
      g.scale.set(s, s * 0.8, s * 0.5);
    });
  }

  // Bangun jembatan (S4), utuh sesudahnya.
  const buildOn = shot >= 3;
  world.abutments.forEach((p) => {
    const u = shot > 3 ? 1 : smoother(spanProgress(t, 10.15 + p.order * 0.09, 10.7 + p.order * 0.09));
    p.m.visible = buildOn && u > 0.01;
    p.m.position.y = p.y - (1 - u) * 1.5;
  });
  world.archSegs.forEach((p) => {
    const u = shot > 3 ? 1 : clamp(spanProgress(t, 11.15 + (5 - p.order) * 0.16, 11.57 + (5 - p.order) * 0.16));
    p.m.visible = buildOn && u > 0.01;
    const pop = 0.35 + smoother(u) * 0.65 + (u > 0 && u < 1 ? Math.sin(u * Math.PI) * 0.08 : 0);
    p.m.position.y = p.y + (1 - smoother(u)) * 0.38;
    p.m.rotation.z = p.rotZ + (1 - u) * 0.3 * Math.sign(p.x || 1);
    p.m.scale.set(pop, pop, pop);
  });
  world.deckPlanks.forEach((p) => {
    const u = shot > 3 ? 1 : clamp(spanProgress(t, 12.55 + p.order * 0.09, 12.93 + p.order * 0.09));
    p.m.visible = buildOn && u > 0.01;
    const st = u > 0.75 && u < 1 ? Math.sin(spanProgress(u, 0.75, 1) * Math.PI) * 0.03 : 0;
    p.m.position.y = p.y + (1 - smoother(u)) * 0.55 + st;
    p.m.rotation.z = p.rotZ + (1 - u) * 0.2;
  });
  world.posts.forEach((p) => {
    const u = shot > 3 ? 1 : smoother(spanProgress(t, 13.65 + p.order * 0.07, 14.0 + p.order * 0.07));
    p.m.visible = buildOn && u > 0.01;
    p.m.scale.set(1, Math.max(0.05, u), 1);
    p.m.position.y = p.y - (1 - u) * 0.33;
  });
  world.ropes.forEach((r, i) => {
    const u = shot > 3 ? 1 : spanProgress(t, 14.02 + i * 0.12, 14.42 + i * 0.12);
    r.visible = buildOn && u > 0.02;
    r.position.y = (1 - smoother(u)) * 0.4 + Math.sin(t * 2.4 + i * 2) * 0.01;
  });
  world.dust.forEach((d, i) => {
    const windows: [number, number][] = [[10.55, 11.3], [11.5, 12.5], [12.85, 13.9]];
    const w = windows[i % 3];
    const u = spanProgress(t, w[0] + (i % 4) * 0.13, w[1]);
    d.visible = shot === 3 && u > 0 && u < 1;
    if (d.visible) {
      const side = i % 2 ? 1 : -1;
      d.position.set(side * (1.35 - (i % 4) * 0.4), 0.5 + u * 0.8, (i % 3 - 1) * 0.45);
      const s = 0.7 + u * 1.8;
      d.scale.set(s, s * 0.6, s);
      (d.material as THREE.MeshBasicMaterial).opacity = 0.26 * (1 - u);
    }
  });

  // ---- Akting: pose siluet berbeda tiap shot ----
  const child = anakAt(t);
  world.carryPlank.visible = shot === 3 && t < 12.35;
  if (world.carryPlank.visible) {
    world.carryPlank.position.set(child.pos[0] + 0.28, child.pos[1] + 1.92 + Math.sin(t * 7) * 0.02, child.pos[2]);
    world.carryPlank.rotation.z = 0.52 + Math.sin(t * 3.4) * 0.05;
  }
  const anakPose = perform(t, [
    [0, {eyes: 'open', brow: 0.65, mouth: 'grin', look: 0.85, lookY: 0, sweat: 0, shockLines: 0, shiver: 0,
      hand: [138, -308], hand2: [-48, -205], handKind: 'open', hand2Kind: 'open', lean: 0.06, tilt: 0.04, amp: 0.5}, 0.35],
    [1.5, {mouth: 'grin', look: 0.55, lookY: -0.2, hand: [98, -368], hand2: [-52, -225], handKind: 'fist', hand2Kind: 'open', nod: 0.5, amp: 0.55}, 0.35],
    [2.9, {eyes: 'laugh', hand: [96, -440], handKind: 'fist', hand2: [-84, -400], nod: 0.65, amp: 0.7}, 0.3],
    [3.5, {eyes: 'open', brow: 0.75, mouth: 'smile', look: 0.4, lookY: -0.5, sweat: 0.4, nod: 0,
      hand: [108, -305], hand2: [-106, -298], handKind: 'open', hand2Kind: 'open', lean: 0.05, amp: 0.35}, 0.18],
    [5.0, {brow: 0.92, mouth: 'wobble', sweat: 0.95, shiver: 0.4, lookY: -0.65,
      hand: [112, -375], hand2: [-110, -365], amp: 0.55}, 0.4],
    [6.05, {eyes: 'pin', brow: 0.95, mouth: 'jaw', shockLines: 0.7, shiver: 0.45, sweat: 0.9, lean: -0.08,
      hand: [114, -425], hand2: [-112, -415], amp: 0.7}, 0.25],
    [6.3, {eyes: 'pin', mouth: 'jaw', shockLines: 1, shiver: 0, lean: -0.14,
      hand: [118, -455], hand2: [-116, -445], handKind: 'open', hand2Kind: 'open', amp: 0.85}, 0.12],
    [6.7, {eyes: 'teary', brow: 0.85, mouth: 'wobble', shockLines: 0, shiver: 0.5, sweat: 0.6, look: -0.6, lookY: 0.2,
      hand: [66, -290], hand2: [-60, -275], lean: 0.05, tilt: 0.08, amp: 0.45}, 0.35],
    [10, {eyes: 'open', brow: 0.6, mouth: 'grin', look: 0.5, lookY: 0.3, sweat: 0.5, shiver: 0,
      hand: [68, -468], hand2: [-68, -468], handKind: 'open', hand2Kind: 'open', lean: 0.04, amp: 0.4}, 0.15],
    [12.35, {eyes: 'laugh', mouth: 'grin', sweat: 0.3, hand: [84, -452], handKind: 'open', hand2: [-52, -230], nod: 0.6, amp: 0.65}, 0.3],
    [13.75, {eyes: 'wide', brow: 0.72, mouth: 'grin', look: 0.7, lookY: 0.15, sweat: 0,
      hand: [110, -395], handKind: 'open', hand2: [-70, -315], nod: 0.5, amp: 0.6}, 0.3],
    [14.5, {eyes: 'open', brow: 0.62, mouth: 'grin', look: 0.75, lookY: -0.15,
      hand: [106, -318], hand2: [-104, -312], handKind: 'open', hand2Kind: 'open', lean: 0.05, amp: 0.45}, 0.15],
    [15.82, {eyes: 'laugh', brow: 0.65, mouth: 'grin', lookY: 0.3, lean: -0.05,
      hand: [114, -458], hand2: [-112, -448], amp: 0.8}, 0.18],
    [16.4, {eyes: 'open', mouth: 'grin', look: 0.7, hand: [98, -405], handKind: 'fist', hand2: [-74, -330], nod: 0.55, amp: 0.6}, 0.3],
    [17.5, {eyes: 'laugh', brow: 0.65, mouth: 'grin', look: 0.25, lookY: 0.1,
      hand: [112, -415], handKind: 'open', hand2: [-108, -402], hand2Kind: 'open', nod: 0.7, amp: 0.75}, 0.15],
    [18.8, {hand: [108, -402], handKind: 'fist', hand2: [-96, -368], nod: 0.65, amp: 0.7}, 0.35],
  ], {seed: 37});
  anak.update(t, cam, {
    visible: shot !== 2,
    pos: child.pos,
    scale: 0.98,
    pose: {...anakPose, view: 'front', walk: child.walk, squash: child.squash},
    groundShadowOpacity: child.shadow,
  });

  const mandorPose = perform(t, [
    [0, {eyes: 'open', brow: 0.55, mouth: 'smile', look: 0.75, lookY: -0.05, sweat: 0, shockLines: 0,
      hand: [104, -298], hand2: [-58, -218], handKind: 'open', hand2Kind: 'fist', lean: 0.04, tilt: 0, amp: 0.4}, 0.35],
    [1.6, {mouth: 'grin', lookY: -0.25, lean: 0.13, hand: [112, -318], hand2: [-72, -298], handKind: 'open', hand2Kind: 'open', nod: 0.35, amp: 0.5}, 0.4],
    [3.05, {eyes: 'laugh', hand: [94, -418], handKind: 'fist', hand2: [-50, -205], lookY: 0, nod: 0.6, amp: 0.65}, 0.3],
    [3.5, {eyes: 'open', brow: 0.78, mouth: 'frown', look: 0.85, lookY: -0.3, sweat: 0.55, nod: 0,
      hand: [90, -305], hand2: [-72, -290], handKind: 'open', hand2Kind: 'open', lean: 0.09, amp: 0.35}, 0.18],
    [5.2, {brow: 0.92, mouth: 'wobble', sweat: 0.95, shiver: 0.32, lean: -0.02,
      hand: [72, -350], hand2: [-56, -305], amp: 0.5}, 0.4],
    [6.3, {eyes: 'pin', brow: 0.95, mouth: 'jaw', shockLines: 1, hatLift: 15, shiver: 0, sweat: 0.6,
      lean: -0.15, hand: [64, -462], hand2: [-62, -455], handKind: 'open', hand2Kind: 'open', amp: 0.8}, 0.12],
    [6.75, {eyes: 'laugh', brow: 0.6, mouth: 'grin', shockLines: 0, sweat: 0.25, hatLift: 0, lean: 0.03,
      hand: [98, -385], handKind: 'beckon', hand2: [-54, -220], nod: 0.65, amp: 0.6}, 0.35],
    [10, {eyes: 'open', brow: 0.55, mouth: 'smile', look: 0.8, lookY: 0.1, sweat: 0.3,
      hand: [114, -428], handKind: 'open', hand2: [-52, -210], hand2Kind: 'fist', lean: 0.06, amp: 0.5}, 0.15],
    [11.2, {mouth: 'grin', brow: 0.7, lookY: -0.35, hand: [96, -425], handKind: 'fist', amp: 0.55}, 0.22],
    [11.65, {hand: [100, -300], lean: 0.12, amp: 0.55}, 0.18],
    [12.1, {hand: [96, -425], lean: 0.04, amp: 0.55}, 0.2],
    [12.55, {hand: [100, -302], lean: 0.12, amp: 0.55}, 0.18],
    [13.0, {eyes: 'wide', brow: 0.72, mouth: 'grin', lookY: 0.2, lean: 0.05,
      hand: [116, -398], handKind: 'open', hand2: [-78, -330], hand2Kind: 'open', nod: 0.5, amp: 0.6}, 0.35],
    [14.05, {eyes: 'laugh', hand: [96, -432], handKind: 'fist', hand2: [-82, -385], hand2Kind: 'open', nod: 0.65, amp: 0.7}, 0.3],
    [14.5, {eyes: 'open', brow: 0.6, mouth: 'grin', look: 0.8, lookY: 0.05,
      hand: [100, -340], handKind: 'beckon', hand2: [-50, -208], nod: 0.45, amp: 0.55}, 0.15],
    [16.35, {eyes: 'laugh', hand: [98, -438], handKind: 'fist', hand2: [-84, -392], hand2Kind: 'open', nod: 0.7, amp: 0.75}, 0.3],
    [17.5, {eyes: 'open', brow: 0.6, mouth: 'grin', look: 0.45,
      hand: [112, -408], handKind: 'open', hand2: [-58, -218], nod: 0.6, amp: 0.65}, 0.15],
    [18.8, {eyes: 'laugh', hand: [108, -400], handKind: 'fist', hand2: [-62, -232], hand2Kind: 'open', nod: 0.65, amp: 0.7}, 0.35],
  ], {seed: 11});
  const mandorJump = t > 6.3 && t < 6.8 ? Math.sin(spanProgress(t, 6.3, 6.8) * Math.PI) * 0.16 : 0;
  const mandorPos: V3 =
    shot === 0 ? [mix(-2.58, -2.28, smoother(spanProgress(t, 1.55, 3.05))), BANK_Y, mix(0.3, 0.02, smoother(spanProgress(t, 1.55, 3.05)))] :
    shot === 1 ? [-1.88, BANK_Y + mandorJump, -2.55] :
    shot === 3 ? [mix(-1.58, -1.44, smoother(spanProgress(t, 10, 11))), BANK_Y, -0.32] :
    shot === 4 ? [-2.38, BANK_Y, 0.78] :
    [-1.72, BANK_Y, 0.58];
  mandor.update(t, cam, {
    visible: shot !== 2,
    pos: mandorPos,
    scale: 1.42,
    pose: {...mandorPose, hat: 'hardhat', view: 'front'},
    groundShadowOpacity: 0.42,
  });

  const istriPose = perform(t, [
    [10, {eyes: 'skeptical', brow: 0.55, mouth: 'smile', look: -0.8, lookY: 0, sweat: 0, shockLines: 0,
      hand: [98, -302], hand2: [-68, -238], handKind: 'open', hand2Kind: 'fist', lean: -0.03, tilt: 0.05, amp: 0.35}, 0.15],
    [11.6, {eyes: 'open', brow: 0.65, mouth: 'grin', lookY: 0.25,
      hand: [96, -385], handKind: 'open', hand2: [-58, -255], hand2Kind: 'open', nod: 0.45, amp: 0.5}, 0.4],
    [12.9, {eyes: 'laugh', hand: [56, -345], handKind: 'open', hand2: [-56, -345], hand2Kind: 'open', nod: 0.65, amp: 0.7}, 0.3],
    [14.05, {eyes: 'wide', brow: 0.7, mouth: 'grin', look: -0.7,
      hand: [104, -405], handKind: 'open', hand2: [-62, -300], nod: 0.5, amp: 0.6}, 0.3],
    [14.5, {eyes: 'open', brow: 0.62, mouth: 'grin', look: -0.85, lookY: 0.05,
      hand: [102, -438], handKind: 'beckon', hand2: [-52, -212], nod: 0.55, amp: 0.6}, 0.15],
    [16.35, {eyes: 'laugh', brow: 0.65, mouth: 'grin', lean: -0.05,
      hand: [110, -395], handKind: 'open', hand2: [-104, -388], hand2Kind: 'open', nod: 0.7, amp: 0.75}, 0.3],
    [17.5, {eyes: 'open', brow: 0.6, mouth: 'grin', look: -0.4,
      hand: [112, -408], handKind: 'open', hand2: [-58, -220], nod: 0.6, amp: 0.65}, 0.15],
    [18.8, {eyes: 'laugh', hand: [108, -400], handKind: 'fist', hand2: [-60, -235], hand2Kind: 'open', nod: 0.65, amp: 0.7}, 0.35],
  ], {seed: 23});
  istri.update(t, cam, {
    visible: shot >= 3,
    pos: shot === 3 ? [1.48, BANK_Y, 0.12] : shot === 4 ? [2.72, BANK_Y, -1.7] : [1.72, BANK_Y, 0.58],
    scale: 1.3,
    pose: {...istriPose, view: 'front'},
    groundShadowOpacity: 0.42,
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
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={14}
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

// Caption maks 4 kata, berganti <=1,5 dtk, putih outline tanpa kotak.
const CAPTIONS: {t0: number; t1: number; text: string}[] = [
  {t0: 0, t1: 1.5, text: 'Anak mau menyeberang'},
  {t0: 1.5, t1: 3.0, text: 'Papan dipasang dulu'},
  {t0: 3.0, t1: 4.3, text: 'Pelan-pelan ya'},
  {t0: 4.3, t1: 5.6, text: 'Papan mulai menekuk'},
  {t0: 5.6, t1: 6.3, text: 'Retak... retak!'},
  {t0: 6.3, t1: 7.5, text: 'Untung airnya dangkal'},
  {t0: 7.5, t1: 8.7, text: 'Beban menekan tengah'},
  {t0: 8.7, t1: 10.0, text: 'Ke tumpuan batu'},
  {t0: 10.0, t1: 11.3, text: 'Susun tumpuan batu'},
  {t0: 11.3, t1: 12.6, text: 'Pasang rusuk lengkung'},
  {t0: 12.6, t1: 13.9, text: 'Tata papan dek'},
  {t0: 13.9, t1: 14.9, text: 'Pasang pagar tali'},
  {t0: 14.9, t1: 16.1, text: 'Anak menyeberang lagi'},
  {t0: 16.1, t1: 17.3, text: 'Tidak goyang!'},
  {t0: 17.3, t1: 18.6, text: 'Jembatan jadi!'},
  {t0: 18.6, t1: 20, text: 'Kampung punya jembatan'},
];
// Label menempel benda + garis penunjuk (posisi diproyeksikan dari dunia).
const LABELS: {t0: number; t1: number; text: string; anchor: V3; dx: number; dy: number; bg: string}[] = [
  {t0: 7.35, t1: 8.6, text: 'beban di tengah', anchor: [0, 4.1, -0.1], dx: -318, dy: -128, bg: '#d93a1e'},
  {t0: 8.65, t1: 10.0, text: 'mengalir ke tumpuan', anchor: [1.34, 1.15, -0.1], dx: -392, dy: 96, bg: '#128a7a'},
  {t0: 11.95, t1: 12.55, text: 'rusuk lengkung', anchor: [0, archY(0) - 0.14, 0.42], dx: 96, dy: -168, bg: '#2e7d4f'},
];
function project(t: number, p: V3): {x: number; y: number} {
  const {pos, look} = camAt(t);
  const f = [look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]];
  const fl = Math.hypot(f[0], f[1], f[2]);
  const fw = [f[0] / fl, f[1] / fl, f[2] / fl];
  // right = normalize(cross(forward, up(0,1,0))) = (-fw.z, 0, fw.x)
  let rx = -fw[2];
  let ry = 0;
  let rz = fw[0];
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  // up2 = cross(right, forward)
  const ux = ry * fw[2] - rz * fw[1];
  const uy = rz * fw[0] - rx * fw[2];
  const uz = rx * fw[1] - ry * fw[0];
  const rel = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]];
  const cx = rel[0] * rx + rel[1] * ry + rel[2] * rz;
  const cy = rel[0] * ux + rel[1] * uy + rel[2] * uz;
  const cz = rel[0] * fw[0] + rel[1] * fw[1] + rel[2] * fw[2];
  const tan = Math.tan((50 / 2) * Math.PI / 180);
  const ndcX = cx / (cz * tan * (1080 / 1920));
  const ndcY = cy / (cz * tan);
  return {x: (ndcX + 1) / 2 * 1080, y: (1 - ndcY) / 2 * 1920};
}
const OUTLINE = [
  '0 4px 0 rgba(18,28,22,0.85)', '0 -4px 0 rgba(18,28,22,0.85)',
  '4px 0 0 rgba(18,28,22,0.85)', '-4px 0 0 rgba(18,28,22,0.85)',
  '3px 3px 0 rgba(18,28,22,0.85)', '-3px 3px 0 rgba(18,28,22,0.85)',
  '3px -3px 0 rgba(18,28,22,0.85)', '-3px -3px 0 rgba(18,28,22,0.85)',
  '0 10px 26px rgba(0,0,0,0.45)',
].join(', ');

function Overlay() {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const cap = CAPTIONS.find((c) => t >= c.t0 && t < c.t1);
  const capIn = cap ? clamp((t - cap.t0) / 0.22) : 0;
  const boom = (t0: number, t1: number) => {
    const u = clamp((t - t0) / 0.28);
    const backOut = 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2);
    return {on: u * (1 - clamp((t - (t1 - 0.35)) / 0.35)), scale: 0.35 + backOut * 0.75};
  };
  const patah = boom(6.3, 7.1);
  const kokoh = boom(16.34, 17.15);
  return (
    <AbsoluteFill style={{pointerEvents: 'none', fontFamily: 'Arial, Helvetica, sans-serif'}}>
      <svg width={1080} height={1920} style={{position: 'absolute', inset: 0}}>
        {LABELS.map((l) => {
          const on = clamp((t - l.t0) / 0.25) * (1 - clamp((t - l.t1) / 0.3));
          if (on <= 0.02) return null;
          const a = project(t, l.anchor);
          return (
            <g key={l.text} opacity={on}>
              <line x1={a.x + l.dx + (l.dx < 0 ? 150 : -10)} y1={a.y + l.dy + 34} x2={a.x} y2={a.y}
                stroke="#ffffff" strokeWidth={5} strokeLinecap="round" />
              <circle cx={a.x} cy={a.y} r={11} fill="#ffffff" />
              <circle cx={a.x} cy={a.y} r={6} fill={l.bg} />
            </g>
          );
        })}
      </svg>
      {LABELS.map((l) => {
        const on = clamp((t - l.t0) / 0.25) * (1 - clamp((t - l.t1) / 0.3));
        if (on <= 0.02) return null;
        const a = project(t, l.anchor);
        return (
          <div key={l.text} style={{
            position: 'absolute', left: a.x + l.dx, top: a.y + l.dy, opacity: on,
            transform: `scale(${0.88 + on * 0.12})`, transformOrigin: 'left center',
            backgroundColor: l.bg, color: '#ffffff', fontSize: 42, fontWeight: 800,
            letterSpacing: 0.5, borderRadius: 14, padding: '12px 24px', whiteSpace: 'nowrap',
            boxShadow: '0 6px 24px rgba(0,0,0,0.35)',
          }}>{l.text}</div>
        );
      })}
      {patah.on > 0.02 ? (
        <div style={{
          position: 'absolute', top: 520, left: 0, right: 0, textAlign: 'center',
          opacity: patah.on, transform: `scale(${patah.scale}) rotate(-4deg)`,
          color: '#e4572e', fontSize: 168, fontWeight: 900, letterSpacing: 2,
          textShadow: '0 7px 0 #7a2c12, 0 16px 36px rgba(0,0,0,0.45)',
        }}>PATAH!</div>
      ) : null}
      {kokoh.on > 0.02 ? (
        <div style={{
          position: 'absolute', top: 430, left: 0, right: 0, textAlign: 'center',
          opacity: kokoh.on, transform: `scale(${kokoh.scale}) rotate(-3deg)`,
          color: '#ffd23f', fontSize: 140, fontWeight: 900, letterSpacing: 2,
          textShadow: '0 7px 0 #8a5a10, 0 16px 36px rgba(0,0,0,0.45)',
        }}>KOKOH!</div>
      ) : null}
      {cap ? (
        <div style={{
          position: 'absolute', bottom: 148, left: 40, right: 40, textAlign: 'center',
          opacity: capIn, transform: `translateY(${(1 - capIn) * 20}px) scale(${0.94 + capIn * 0.06})`,
          color: '#ffffff', fontSize: 68, fontWeight: 850, letterSpacing: 0.3,
          textShadow: OUTLINE, lineHeight: 1.15,
        }}>{cap.text}</div>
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
