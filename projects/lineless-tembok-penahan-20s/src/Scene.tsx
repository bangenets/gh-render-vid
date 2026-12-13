import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {NOINK} from '../vendor/templates/bridge/ink';
import {TONE, twoTone} from '../vendor/templates/bridge/shade';
import {FPS, clamp, mix, smoother, spanProgress} from './timeline';
import {createStandingActor, perform} from './linelessCast';

// Explainer 20 detik 9:16 gaya lineless (hideaway007, MIT).
// Konsep orisinal: kenapa tembok penahan tanah bisa rubuh?
// Hujan -> tanah basah mendorong tembok bata tipis -> menggembung -> rubuh
// -> cutaway: air terjebak di belakang tembok -> solusi: fondasi dalam,
// tembok miring ke tanah, drainase (weep holes + kerikil) -> hujan lagi,
// air keluar, tembok kokoh. Semua gerak fungsi murni dari frame.

const mat = (color: string) => twoTone(new THREE.MeshLambertMaterial({color}));

function box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, ry = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cyl(rT: number, rB: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 14): THREE.Mesh {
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
  return m;
}
const rng = (seed: number) => {
  let s = (seed * 2654435761) % 4294967296;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
};

interface Brick {m: THREE.Mesh; row: number; col: number; hx: number; hy: number; hz: number; seed: number}
interface World {
  root: THREE.Group;
  oldBricks: Brick[];
  newBricks: Brick[];
  cracks: THREE.Mesh[];
  soilFront: THREE.Group;
  wetSoil: THREE.Mesh;
  arrows: THREE.Group[];
  rain: THREE.Mesh[];
  streams: THREE.Mesh[][];
  gravel: THREE.Mesh;
  foundation: THREE.Mesh;
  weepHoles: THREE.Mesh[];
  dust: THREE.Mesh[];
  puddle: THREE.Mesh;
  clouds: THREE.Group[];
  treeTop: THREE.Group;
}
const ROWS = 10;
const COLS = 6;

function buildWorld(): World {
  const root = new THREE.Group();
  const R = rng(42);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), mat('#c9b183'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(2, 0, 0);
  ground.receiveShadow = true;
  root.add(ground);
  const patch = (w: number, d: number, c: string, x: number, z: number, y = 0.012) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(c));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, y, z);
    p.receiveShadow = true;
    root.add(p);
    return p;
  };
  patch(11, 9, '#bfa678', 3.4, 0.4);
  patch(7, 3.4, '#a98f66', 4.2, 4.6);

  const soilBack = new THREE.Group();
  const soilFront = new THREE.Group();
  const soilLayer = (g: THREE.Group, z0: number, z1: number) => {
    const d = z1 - z0;
    const zc = (z0 + z1) / 2;
    g.add(box(2.2, 3.55, d, '#8a6742', -1.35, 1.775, zc));
    g.add(box(2.2, 4.15, d, '#7d5c3a', -3.4, 2.075, zc));
    g.add(box(2.6, 4.7, d, '#75552f', -5.7, 2.35, zc));
    g.add(box(0.08, 0.5, d, '#9c774e', -0.28, 2.9, zc));
    g.add(box(0.08, 0.42, d, '#6b4c2c', -0.28, 1.7, zc));
    g.add(box(0.08, 0.4, d, '#9c774e', -0.28, 0.65, zc));
    g.add(box(2.3, 0.22, d, '#5e9464', -1.35, 3.66, zc));
    g.add(box(2.3, 0.22, d, '#679e6b', -3.4, 4.26, zc));
    g.add(box(2.7, 0.22, d, '#5e9464', -5.7, 4.81, zc));
  };
  soilLayer(soilBack, -3.1, 0.1);
  soilLayer(soilFront, 0.1, 3.1);
  root.add(soilBack, soilFront);

  const wetSoil = box(1.9, 3.3, 0.14, '#4e3820', -1.3, 1.72, 0.18);
  wetSoil.visible = false;
  root.add(wetSoil);

  const arrows: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const shaft = cyl(0.09, 0.09, 1.15, '#3f8fd2', 0, 0, 0, 10);
    shaft.rotation.z = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 12), mat('#3f8fd2'));
    head.rotation.z = -Math.PI / 2;
    head.position.x = 0.85;
    head.castShadow = true;
    g.add(shaft, head);
    g.position.set(-2.1, 0.85 + i * 1.05, 0.45);
    g.visible = false;
    root.add(g);
    arrows.push(g);
  }

  const oldBricks: Brick[] = [];
  const brickCols = ['#c96f4a', '#bf6540', '#d17a52', '#c16844'];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const hz = -2.05 + col * 0.82 + (row % 2 ? 0.2 : 0);
      const hy = 0.2 + row * 0.36;
      const m = box(0.42, 0.32, 0.76, brickCols[(row * 3 + col) % 4], 0, hy, hz);
      root.add(m);
      oldBricks.push({m, row, col, hx: 0, hy, hz, seed: R()});
    }
  }
  const cracks: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const c = box(0.05, 0.85, 0.07, '#4a3423', 0.24, 1.1 + i * 0.52, -0.7 + (i % 3) * 0.55);
    c.rotation.x = (i % 2 ? 1 : -1) * 0.5;
    c.visible = false;
    root.add(c);
    cracks.push(c);
  }

  const foundation = box(1.15, 0.85, 5.6, '#aeb6bc', -0.1, -0.85, 0);
  root.add(foundation);
  const gravel = box(0.62, 3.3, 5.3, '#9a958c', -0.62, 0.4, 0);
  gravel.scale.y = 0.01;
  root.add(gravel);
  for (let i = 0; i < 26; i++) {
    const s = sph(0.09 + R() * 0.07, i % 2 ? '#b3aea4' : '#8b867d', -0.28, 0.3 + R() * 3.0, -2.4 + R() * 4.8);
    s.name = 'gravelDot';
    s.visible = false;
    root.add(s);
  }
  const newBricks: Brick[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const hz = -2.05 + col * 0.82 + (row % 2 ? 0.2 : 0);
      const hy = 0.2 + row * 0.36;
      const hx = 0.34 - row * 0.055;
      const m = box(0.55, 0.32, 0.76, brickCols[(row + col * 2) % 4], hx, hy, hz);
      m.visible = false;
      root.add(m);
      newBricks.push({m, row, col, hx, hy, hz, seed: R()});
    }
  }
  const weepHoles: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const h = cyl(0.11, 0.11, 0.62, '#3c4148', 0.3, 0.55, -1.65 + i * 1.1, 12);
    h.rotation.z = Math.PI / 2 - 0.16;
    h.visible = false;
    root.add(h);
    weepHoles.push(h);
  }
  const streams: THREE.Mesh[][] = weepHoles.map(() => {
    const arr: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const s = sph(0.075, '#5fb2e8', 0, -10, 0);
      s.visible = false;
      root.add(s);
      arr.push(s);
    }
    return arr;
  });
  const puddle = patch(3.4, 5.6, '#7fb6c9', 1.9, 0, 0.02);
  puddle.scale.set(0.01, 1, 0.01);

  const dust: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const s = sph(0.32 + R() * 0.3, '#d8c8a8', 0, -10, 0);
    s.visible = false;
    root.add(s);
    dust.push(s);
  }
  const rain: THREE.Mesh[] = [];
  for (let i = 0; i < 90; i++) {
    const d = box(0.025, 0.42, 0.025, '#a8d4ee', 0, -10, 0);
    d.castShadow = false;
    d.rotation.z = 0.28;
    d.name = `rain_${R()}_${R()}_${R()}`;
    root.add(d);
    rain.push(d);
  }

  const bgCols = ['#a8c3d4', '#bcd0da', '#9fb8c8', '#c4d6de'];
  const bg: [number, number, number, number][] = [
    [-13, -17, 5, 8], [-6, -19, 6, 11], [1, -18, 4.5, 7.5], [8, -19, 6, 12], [14, -16, 5, 9],
  ];
  bg.forEach(([x, z, w, h], i) => {
    const b = box(w, h, 3.5, bgCols[i % 4], x, h / 2, z);
    b.castShadow = false;
    root.add(b);
  });
  const house = new THREE.Group();
  house.add(box(1.9, 1.25, 1.6, '#f2e7d3', 0, 0.62, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.65, 0.85, 4), mat('#b8543e'));
  roof.position.y = 1.68;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  house.add(roof);
  house.add(box(0.42, 0.62, 0.06, '#5a4632', 0.25, 0.42, 0.82));
  house.position.set(-5.6, 4.92, -1.7);
  root.add(house);
  const treeTop = new THREE.Group();
  const tree = new THREE.Group();
  tree.add(cyl(0.09, 0.14, 1.15, '#7a5a3c', 0, 0.55, 0, 8));
  treeTop.add(sph(0.85, '#5e9464', 0, 1.7, 0), sph(0.58, '#6fa872', 0.45, 2.2, 0.1));
  tree.add(treeTop);
  tree.position.set(-3.3, 4.37, 1.9);
  root.add(tree);
  const tree2 = tree.clone();
  tree2.position.set(7.6, 0, -4.6);
  tree2.scale.setScalar(1.5);
  root.add(tree2);
  const cone = (x: number, z: number) => {
    const g = new THREE.Group();
    g.add(box(0.42, 0.06, 0.42, '#d95f26', 0, 0.03, 0));
    g.add(cyl(0.05, 0.2, 0.55, '#f2762e', 0, 0.33, 0));
    g.add(cyl(0.115, 0.15, 0.14, '#f7f3ea', 0, 0.34, 0));
    g.position.set(x, 0, z);
    root.add(g);
  };
  cone(1.6, 4.9); cone(5.6, 5.2); cone(-0.6, 5.6);
  const barrier = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    barrier.add(box(0.62, 0.34, 0.07, i % 2 ? '#f7f3ea' : '#f2762e', -1.24 + i * 0.62, 0.78, 0));
  }
  barrier.add(box(0.09, 0.95, 0.09, '#8a8f94', -1.45, 0.48, 0));
  barrier.add(box(0.09, 0.95, 0.09, '#8a8f94', 1.45, 0.48, 0));
  barrier.position.set(6.1, 0, 4.4);
  barrier.rotation.y = -0.45;
  root.add(barrier);
  const barrow = new THREE.Group();
  barrow.add(box(1.05, 0.42, 0.66, '#4e7d5a', 0, 0.52, 0));
  const wheel = cyl(0.21, 0.21, 0.09, '#33302c', 0.58, 0.21, 0, 14);
  wheel.rotation.x = Math.PI / 2;
  barrow.add(wheel);
  barrow.add(box(0.75, 0.06, 0.06, '#8a6a44', -0.75, 0.42, -0.24));
  barrow.add(box(0.75, 0.06, 0.06, '#8a6a44', -0.75, 0.42, 0.24));
  barrow.position.set(5.9, 0, 1.8);
  barrow.rotation.y = 0.7;
  root.add(barrow);

  const clouds: THREE.Group[] = [];
  const cloud = (x: number, y: number, z: number, s: number) => {
    const g = new THREE.Group();
    const cm = new THREE.MeshBasicMaterial({color: '#eef3f6'});
    for (const [dx, dy, r] of [[0, 0, 1.15], [1.05, -0.12, 0.8], [-1.05, -0.14, 0.75], [0.35, 0.3, 0.7]] as [number, number, number][]) {
      const sm = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), cm);
      sm.position.set(dx, dy, 0);
      sm.scale.y = 0.55;
      sm.layers.set(NOINK);
      g.add(sm);
    }
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    root.add(g);
    clouds.push(g);
  };
  cloud(-6.5, 12.5, -15, 1.7);
  cloud(5.5, 14, -18, 2.1);
  cloud(0, 16, -23, 2.5);

  return {root, oldBricks, newBricks, cracks, soilFront, wetSoil, arrows, rain, streams, gravel, foundation, weepHoles, dust, puddle, clouds, treeTop};
}

const CAM_KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [7.6, 5.0, 16.5], [-0.6, 2.5, 0]],
  [3, [5.2, 4.0, 13.2], [-0.2, 2.2, 0]],
  [5.8, [6.0, 4.4, 14.5], [0.2, 1.9, 0]],
  [8, [4.8, 3.9, 14.6], [-0.55, 2.0, 0]],
  [10.5, [5.6, 4.6, 14.8], [-0.4, 2.2, 0]],
  [14, [6.4, 5.2, 15.6], [-0.2, 2.4, 0]],
  [17.5, [5.4, 4.2, 13.8], [0.1, 2.1, 0]],
  [20, [5.8, 4.5, 14.4], [0, 2.2, 0]],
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

function Scene() {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const {scene, camera, gl, advance} = useThree();
  const ready = useMemo(() => delayRender(`tembok frame ${frame}`), [frame]);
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
  const hero = useMemo(() => createStandingActor('mandor'), []);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);

  const cam = camera as THREE.PerspectiveCamera;
  const ck = camAt(t);
  const shake = t > 4.6 && t < 6 ? Math.exp(-(t - 4.6) * 2.2) * 0.09 : 0;
  cam.position.set(ck.pos[0] + Math.sin(t * 47) * shake, ck.pos[1] + Math.cos(t * 53) * shake, ck.pos[2]);
  cam.fov = 46;
  cam.near = 0.1;
  cam.far = 160;
  cam.lookAt(ck.look[0], ck.look[1], ck.look[2]);
  cam.updateProjectionMatrix();
  cam.layers.enable(NOINK);

  scene.fog = new THREE.Fog(new THREE.Color('#d7e6ee'), 30, 80);
  gl.setClearColor(new THREE.Color('#c3dcea'));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  TONE.uLitCol.value.set(1.4, 1.35, 1.24);
  TONE.uShadeCol.value.set(0.66, 0.67, 0.8);
  sunTarget.position.set(0, 1, 0);
  sunTarget.updateMatrixWorld();

  const bulge = smoother(spanProgress(t, 1.6, 3.8)) * 0.6;
  const cleanup = smoother(spanProgress(t, 10.2, 11.2));
  for (const b of world.oldBricks) {
    const profile = Math.sin((b.row / (ROWS - 1)) * Math.PI);
    const fallStart = 3.9 + (ROWS - 1 - b.row) * 0.07 + b.seed * 0.25;
    const fall = clamp(spanProgress(t, fallStart, fallStart + 0.85));
    const fe = fall * fall;
    const restY = 0.18 + b.seed * 0.55 + (b.row < 3 ? 0.12 : 0);
    const x = b.hx + bulge * profile * (1 - fall) + fe * (1.1 + b.seed * 1.5);
    const y = mix(b.hy, restY, fe) - cleanup * 1.6;
    b.m.position.set(x, y, b.hz + fe * (b.seed - 0.5) * 0.9);
    b.m.rotation.set(fe * (b.seed * 2.4 - 0.6), fe * (b.seed - 0.5) * 1.2, fe * (0.5 + b.seed * 1.4));
    b.m.visible = cleanup < 0.98;
  }
  world.cracks.forEach((c, i) => {
    const on = spanProgress(t, 2.6 + i * 0.22, 3.1 + i * 0.22) * (1 - spanProgress(t, 3.9, 4.3));
    c.visible = on > 0.05;
    c.scale.set(1, Math.max(0.05, on), 1);
    c.position.x = 0.24 + bulge * 0.8;
  });
  world.dust.forEach((d, i) => {
    const u = spanProgress(t, 4.5 + i * 0.08, 6.2 + i * 0.08);
    d.visible = u > 0 && u < 1;
    const a = (i / world.dust.length) * Math.PI * 1.4;
    d.position.set(1.2 + Math.cos(a) * u * 1.6, 0.35 + u * 0.9, Math.sin(a) * u * 2.2);
    const s = 0.6 + u * 1.5;
    d.scale.set(s, s * 0.62, s);
  });

  const cut = smoother(spanProgress(t, 6.2, 7.2)) - smoother(spanProgress(t, 9.6, 10.4));
  world.soilFront.position.y = -cut * 5.2;
  world.soilFront.position.z = cut * 1.2;
  world.wetSoil.visible = cut > 0.35;
  world.arrows.forEach((a, i) => {
    a.visible = cut > 0.55;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4 - i * 0.9);
    a.position.x = -2.25 + pulse * 0.55;
    const s = 0.85 + pulse * 0.3;
    a.scale.set(s, s, s);
  });

  const foundUp = smoother(spanProgress(t, 10.6, 11.6));
  world.foundation.position.y = mix(-0.85, -0.28, foundUp);
  const gravelUp = smoother(spanProgress(t, 12.6, 14.2));
  world.gravel.scale.y = Math.max(0.01, gravelUp);
  world.gravel.position.y = 0.05 + gravelUp * 1.6;
  world.root.children.forEach((c) => {
    if (c.name === 'gravelDot') c.visible = gravelUp > 0.55;
  });
  for (const b of world.newBricks) {
    const start = 11.4 + b.row * 0.34 + b.col * 0.045;
    const u = clamp(spanProgress(t, start, start + 0.55));
    const drop = (1 - smoother(u)) * 1.35;
    const settle = u > 0 && u < 1 ? Math.sin(u * Math.PI) * 0.05 : 0;
    b.m.visible = u > 0;
    b.m.position.set(b.hx, b.hy + drop + settle, b.hz);
    b.m.rotation.z = (1 - u) * 0.16;
  }
  world.weepHoles.forEach((h, i) => {
    h.visible = t > 13.4 + i * 0.18;
  });

  const rainAmt = clamp(spanProgress(t, 0, 0.7)) * (1 - spanProgress(t, 5.8, 6.6))
    + clamp(spanProgress(t, 16, 16.8)) * (1 - spanProgress(t, 19.6, 20));
  world.rain.forEach((d) => {
    const parts = d.name.split('_').map(Number);
    const speed = 7.5 + parts[3] * 3;
    const y = 9.5 - ((t * speed + parts[1] * 9.5) % 9.5);
    d.visible = rainAmt > 0.04;
    d.position.set(-6.5 + parts[1] * 13 + y * 0.12, y, -3.5 + parts[2] * 8.5);
    d.scale.y = Math.max(0.01, rainAmt);
  });
  const flow = clamp(spanProgress(t, 16.7, 17.5));
  world.streams.forEach((arr, hi) => {
    const hz = -1.65 + hi * 1.1;
    arr.forEach((s, i) => {
      const u = (t * 0.85 + i / arr.length) % 1;
      s.visible = flow > 0.05;
      s.position.set(0.72 + u * 1.15, 0.52 - u * u * 0.48, hz);
      const sc = Math.max(0.01, flow * (0.8 + u * 0.5));
      s.scale.set(sc, sc, sc);
    });
  });
  const pud = smoother(spanProgress(t, 16.8, 19));
  world.puddle.scale.set(Math.max(0.01, pud), 1, Math.max(0.01, pud));

  world.clouds.forEach((c, i) => {
    c.position.x = [-6.5, 5.5, 0][i] + Math.sin(t * 0.1 + i * 2.2) * 0.6;
  });
  world.treeTop.rotation.z = Math.sin(t * 2.1) * 0.035 * (0.4 + rainAmt);

  const pose = perform(
    t,
    [
      [0, {eyes: 'open', brow: 0.55, mouth: 'frown', look: -0.75, lookY: -0.15, sweat: 0.5,
        hand: [86, -300], hand2: [-40, -185], handKind: 'point', lean: 0.05}, 0.4],
      [2.2, {brow: 0.8, mouth: 'wobble', sweat: 0.9, shiver: 0.25, hand: [70, -330], lean: -0.03}, 0.5],
      [3.95, {eyes: 'pin', brow: 0.9, mouth: 'jaw', shockLines: 1, hatLift: 14, lean: -0.14,
        hand: [110, -400], hand2: [-95, -390], handKind: 'open', hand2Kind: 'open', amp: 0.7}, 0.16],
      [4.7, {shockLines: 0, hatLift: 0, eyes: 'wide', mouth: 'open', lean: -0.05,
        hand: [60, -260], hand2: [-50, -250], sweat: 0.7, amp: 0.25}, 0.45],
      [6.4, {eyes: 'skeptical', brow: 0.6, mouth: 'frown', tilt: 0.09, look: -0.8,
        hand: [38, -470], hand2: [-46, -190], handKind: 'fist', sweat: 0.3}, 0.55],
      [8.2, {hand: [30, -455], tilt: -0.06, lookY: 0.1}, 0.4],
      [9.3, {eyes: 'wide', brow: 0.75, mouth: 'grin', tilt: -0.05, lean: 0.06,
        hand: [120, -430], handKind: 'point', sweat: 0, amp: 0.55}, 0.3],
      [11, {eyes: 'open', brow: 0.4, mouth: 'smile', look: -0.7,
        hand: [105, -360], hand2: [-44, -190], handKind: 'point', nod: 0.4}, 0.5],
      [14.5, {hand: [95, -330], mouth: 'smile', brow: 0.5, nod: 0.3}, 0.5],
      [16.8, {eyes: 'open', brow: 0.6, mouth: 'open', look: -0.65, lookY: 0.25,
        hand: [80, -300], handKind: 'point', lean: 0.04}, 0.45],
      [18.4, {eyes: 'laugh', brow: 0.65, mouth: 'grin', look: 0.25, lookY: 0,
        hand: [96, -420], hand2: [-52, -200], handKind: 'fist', nod: 0.6, amp: 0.5}, 0.4],
    ],
    {seed: 5}
  );
  const jump = t > 3.95 && t < 4.45 ? Math.sin(((t - 3.95) / 0.5) * Math.PI) * 0.16 : 0;
  hero.update(t, cam, {
    visible: true,
    pos: [2.95, jump, 3.3],
    scale: 1.88,
    pose: {...pose, hat: 'hardhat', view: 'front'},
  });

  return (
    <>
      <primitive object={sunTarget} />
      <directionalLight
        position={[9, 15, 8]}
        target={sunTarget}
        intensity={2.3}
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
      <ambientLight intensity={0.74} color="#f5ebd8" />
      <hemisphereLight args={['#dcecf7', '#8a6b48', 0.42]} />
      <primitive object={world.root} />
      <primitive object={hero.root} />
    </>
  );
}

const CAPTIONS: {t0: number; t1: number; text: string}[] = [
  {t0: 0.2, t1: 3.2, text: 'Hujan deras. Tanah basah mendorong tembok.'},
  {t0: 3.2, t1: 6.1, text: 'Tembok tipisnya menggembung… lalu rubuh!'},
  {t0: 6.1, t1: 9.6, text: 'Penyebabnya: air terjebak di belakang tembok.'},
  {t0: 9.6, t1: 13.2, text: 'Solusinya: fondasi dalam, tembok dimiringkan…'},
  {t0: 13.2, t1: 16.2, text: '…dan air diberi jalan keluar: drainase.'},
  {t0: 16.2, t1: 20, text: 'Hujan lagi? Air keluar, tembok tetap kokoh.'},
];
const LABELS: {t0: number; t1: number; text: string; x: number; y: number; color: string}[] = [
  {t0: 0.6, t1: 3.6, text: 'DORONGAN TANAH', x: 70, y: 300, color: '#8a5a2e'},
  {t0: 7.0, t1: 9.8, text: 'AIR TERJEBAK', x: 70, y: 430, color: '#2470ad'},
  {t0: 13.6, t1: 16.4, text: 'DRAINASE', x: 400, y: 1120, color: '#2470ad'},
  {t0: 14.4, t1: 17.2, text: 'TEMBOK MIRING', x: 90, y: 560, color: '#a34a24'},
];

function Overlay() {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const cap = CAPTIONS.find((c) => t >= c.t0 && t < c.t1);
  const capIn = cap ? clamp((t - cap.t0) / 0.35) : 0;
  const titleIn = clamp(t / 0.6) * (1 - clamp((t - 2.6) / 0.5));
  const boom = clamp((t - 4.15) / 0.22) * (1 - clamp((t - 5.9) / 0.4));
  const idea = clamp((t - 9.3) / 0.25) * (1 - clamp((t - 10.3) / 0.3));
  return (
    <AbsoluteFill style={{pointerEvents: 'none', fontFamily: 'Arial, Helvetica, sans-serif'}}>
      <div style={{
        position: 'absolute', top: 64, left: 56, opacity: titleIn,
        transform: `translateY(${(1 - clamp(t / 0.6)) * -18}px)`,
        backgroundColor: 'rgba(24,28,34,0.84)', color: '#fff7ea',
        borderRadius: 16, padding: '16px 24px',
      }}>
        <div style={{fontSize: 42, fontWeight: 800, letterSpacing: 0.5}}>KENAPA TEMBOK INI RUBUH?</div>
        <div style={{fontSize: 29, opacity: 0.85, marginTop: 2}}>Tembok penahan tanah · musim hujan</div>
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
          position: 'absolute', top: 620, left: 0, right: 0, textAlign: 'center',
          opacity: boom, transform: `scale(${0.6 + boom * 0.55}) rotate(-4deg)`,
          color: '#e4572e', fontSize: 150, fontWeight: 900, letterSpacing: 2,
          textShadow: '0 6px 0 #7a2c12, 0 14px 34px rgba(0,0,0,0.4)',
        }}>RUBUH!</div>
      ) : null}
      {idea > 0.02 ? (
        <div style={{
          position: 'absolute', right: 210, top: 760, opacity: idea,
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
            backgroundColor: 'rgba(24,28,34,0.87)', color: '#ffffff',
            fontSize: 50, fontWeight: 700, borderRadius: 20,
            padding: '22px 38px', maxWidth: 940, textAlign: 'center', lineHeight: 1.25,
          }}>{cap.text}</div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
}

export const TembokPenahan: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#c3dcea'}}>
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
