// Dunia Kampung Bangun Polyfork: porting scene terbukti
// ~/workspace/assets/polyfork/camera-views.html (penempatan aset, recolor
// mandor helm kuning + rompi oranye, aim tulang POSE, foreground, label/panah)
// + papan datar prosedural, kepingan lengkung prosedural, cipratan.
// Aset GLB dimuat dari staticFile('assets/<id>.glb') di Scene.tsx.
import * as THREE from 'three';
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone as skClone} from 'three/examples/jsm/utils/SkeletonUtils.js';

export const ASSET_IDS = [
  'wooden-bridge-9d2308', 'thatched-cottage-0e63f5', 'stilted-granary-3e7d7d',
  'two-story-house-40f6dc', 'water-mill-b31972', 'market-stall-94937d',
  'village-well-f8e361', 'clothes-line-ee47e4', 'lake-rowing-skiff-4916e7',
  'lily-pads-b0c5d0', 'reed-bed-bbbefb', 'tracked-excavator-8ebd3c',
  'scaffold-bay-4e051b', 'spoil-heap-9aaa11', 'material-pallet-6af263',
  'cement-mixer-on-a-8fb979', 'rebar-assembly-889031', 'site-traffic-cone-d3ce94',
  'wooden-fence-3d8ee7', 'wooden-crate-b9c96a', 'barrel-aadc94',
  'flower-bed-708e73', 'village-chicken-9ba715', 'oak-tree-50ee7c',
  'broadleaf-oak-997c22', 'orchard-apple-tree-b21f85', 'apple-tree-ef0ba0',
  'bush-8bb596', 'round-bush-cd2ac0', 'fern-plant-1559b8',
  'grass-tuft-5ccff0', 'wildflower-68d3a1',
  'site-manager-d60b95', 'neighborhood-child-8cc5ac', 'townswoman-5aa87f',
  'construction-worker-c1ad8c',
] as const;
export type Assets = Map<string, GLTF>;

const mat = (c: string, r = 0.95) =>
  new THREE.MeshStandardMaterial({color: c, roughness: r, flatShading: true});

let seed = 13;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

function canvasTex(draw: (g: CanvasRenderingContext2D, s: number) => void, s = 512, rep = 8) {
  const c = document.createElement('canvas');
  c.width = c.height = s;
  draw(c.getContext('2d')!, s);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---- aktor: clip Idle/Walk + aim tulang pose ----
export type PoseName = 'point' | 'signal' | 'cheer' | 'wave' | 'carry' | 'shock';
const POSE_DIRS: Record<PoseName, [string, string, [number, number, number]][]> = {
  point: [
    ['RightArm', 'RightForeArm', [-0.58, 0.3, 0.82]],
    ['RightForeArm', 'RightHand', [-0.6, 0.34, 0.85]],
  ],
  signal: [
    ['RightArm', 'RightForeArm', [-0.3, 1, 0.32]],
    ['RightForeArm', 'RightHand', [-0.22, 1, 0.36]],
  ],
  cheer: [
    ['RightArm', 'RightForeArm', [-0.62, 1, 0.1]],
    ['RightForeArm', 'RightHand', [-0.5, 1, 0.1]],
    ['LeftArm', 'LeftForeArm', [0.62, 1, 0.1]],
    ['LeftForeArm', 'LeftHand', [0.5, 1, 0.1]],
  ],
  wave: [
    ['RightArm', 'RightForeArm', [-0.55, 1, 0.15]],
    ['RightForeArm', 'RightHand', [-0.15, 1, 0.2]],
  ],
  carry: [
    ['RightArm', 'RightForeArm', [-0.35, -0.15, 1]],
    ['RightForeArm', 'RightHand', [-0.3, 0.25, 1]],
    ['LeftArm', 'LeftForeArm', [0.35, -0.15, 1]],
    ['LeftForeArm', 'LeftHand', [0.3, 0.25, 1]],
  ],
  shock: [
    ['RightArm', 'RightForeArm', [-1, 0.45, 0.1]],
    ['RightForeArm', 'RightHand', [-0.55, 1, 0.25]],
    ['LeftArm', 'LeftForeArm', [1, 0.45, 0.1]],
    ['LeftForeArm', 'LeftHand', [0.55, 1, 0.25]],
  ],
};

export interface Actor {
  root: THREE.Group;
  footOffset: number;
  setState: (o: {
    x: number; y: number; z: number; ry: number;
    walkW: number; phase: number;
    pose?: PoseName | null; poseK?: number; waveOsc?: number;
    tiltX?: number; tiltZ?: number;
  }) => void;
}

type RecolorRule = [string, (r: number, g: number, b: number) => boolean, [number, number, number]];
function recolor(root: THREE.Object3D, rules: RecolorRule[]) {
  root.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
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
}

function makeActor(gltf: GLTF, scale: number, rules: RecolorRule[]): Actor {
  const root = skClone(gltf.scene) as THREE.Group;
  recolor(root, rules);
  root.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
  });
  const mixer = new THREE.AnimationMixer(root);
  const idleClip = gltf.animations.find((a) => a.name === 'Idle') || gltf.animations[0];
  const walkClip = gltf.animations.find((a) => a.name === 'Walk') || idleClip;
  const idle = mixer.clipAction(idleClip);
  const walk = mixer.clipAction(walkClip);
  idle.play();
  walk.play();
  root.scale.setScalar(scale);
  idle.weight = 1;
  walk.weight = 0;
  idle.time = 0.4;
  mixer.update(0);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const footOffset = -box.min.y;

  const aim = (name: string, child: string, dir: [number, number, number], ry: number, k: number) => {
    root.updateMatrixWorld(true);
    const b = root.getObjectByName(name);
    const c = root.getObjectByName(child);
    if (!b || !c || !b.parent) return;
    const p1 = new THREE.Vector3();
    const p2 = new THREE.Vector3();
    b.getWorldPosition(p1);
    c.getWorldPosition(p2);
    const cur = p2.sub(p1).normalize();
    const want = new THREE.Vector3(...dir)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), ry)
      .normalize();
    const dq = new THREE.Quaternion().setFromUnitVectors(cur, want);
    const bw = new THREE.Quaternion();
    b.getWorldQuaternion(bw);
    const target = dq.multiply(bw);
    const pq = new THREE.Quaternion();
    b.parent.getWorldQuaternion(pq);
    const local = pq.invert().multiply(target);
    b.quaternion.slerp(local, Math.min(1, k));
    root.updateMatrixWorld(true);
  };

  return {
    root,
    footOffset,
    setState(o) {
      root.position.set(o.x, o.y + footOffset, o.z);
      root.rotation.set(o.tiltX || 0, o.ry, o.tiltZ || 0);
      const w = Math.min(1, Math.max(0, o.walkW));
      idle.weight = 1 - w;
      walk.weight = w;
      idle.time = o.phase % idleClip.duration;
      walk.time = o.phase % walkClip.duration;
      mixer.update(0);
      if (o.pose && (o.poseK || 0) > 0.001) {
        for (const [bone, child, dir] of POSE_DIRS[o.pose]) {
          const d: [number, number, number] = [...dir];
          if (o.waveOsc && child === 'RightHand') d[0] += o.waveOsc;
          aim(bone, child, d, o.ry, o.poseK || 0);
        }
      }
      root.updateMatrixWorld(true);
    },
  };
}

// Deck lengkung prosedural: tinggi permukaan jalan di z (span -2.3..2.3).
export const deckY = (z: number) => 0.58 + 0.47 * Math.cos((Math.PI * z) / 4.6);
export const PLANK_Y = 0.58;

export interface World {
  group: THREE.Group;
  waterTex: THREE.Texture;
  mandor: Actor;
  anak: Actor;
  istri: Actor;
  pekerja: Actor;
  pekerja2: Actor;
  bridgeGLB: THREE.Object3D;
  plankSouth: THREE.Group;
  plankNorth: THREE.Group;
  cracks: THREE.Group;
  archPieces: {group: THREE.Group; targetY: number; rope: THREE.Mesh}[];
  deckGroup: THREE.Group;
  deckTargetY: number;
  excavator: {
    wrap: THREE.Group;
    turntable: THREE.Object3D | null;
    boom: THREE.Object3D | null;
    dipper: THREE.Object3D | null;
    bucket: THREE.Object3D | null;
    base: {x: number; z: number; ry: number};
  };
  arrows: {beban: THREE.Group; tumpuanL: THREE.Group; tumpuanR: THREE.Group};
  labels: {beban: THREE.Sprite; tumpuanL: THREE.Sprite; tumpuanR: THREE.Sprite};
  splash: {points: THREE.Points; vel: [number, number, number][]; ring: THREE.Mesh};
  foreground: THREE.Group[];
  chickens: THREE.Object3D[];
}

export function buildWorld(assets: Assets): World {
  seed = 13;
  const group = new THREE.Group();
  const get = (id: string) => {
    const g = assets.get(id);
    if (!g) throw new Error(`aset belum termuat: ${id}`);
    return g;
  };

  const grassTex = canvasTex((g, s) => {
    g.fillStyle = '#83ba63';
    g.fillRect(0, 0, s, s);
    const cols = ['#7ab25c', '#8cc46c', '#74a856', '#94c873', '#86b95f'];
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = cols[i % 5];
      g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 3, 4 + rnd() * 7);
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = i % 3 ? '#e8d98a' : '#f2e7b8';
      g.beginPath();
      g.arc(rnd() * s, rnd() * s, 1.6, 0, 7);
      g.fill();
    }
  }, 512, 24);
  const waterTex = canvasTex((g, s) => {
    g.fillStyle = '#2b9db4';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 130; i++) {
      const y = rnd() * s;
      const x = rnd() * s;
      const l = 24 + rnd() * 70;
      g.strokeStyle = i % 3 ? 'rgba(190,240,245,0.5)' : 'rgba(20,110,135,0.45)';
      g.lineWidth = 2 + rnd() * 2.5;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + l / 2, y - 4 - rnd() * 5, x + l, y);
      g.stroke();
    }
  }, 512, 6);
  const woodTex = canvasTex((g, s) => {
    g.fillStyle = '#9c6b3d';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = i % 3 ? 'rgba(120,78,40,0.65)' : 'rgba(196,146,88,0.7)';
      g.lineWidth = 1.5 + rnd() * 2.5;
      const y = rnd() * s;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(s * 0.3, y + (rnd() - 0.5) * 14, s * 0.7, y + (rnd() - 0.5) * 14, s, y + (rnd() - 0.5) * 8);
      g.stroke();
    }
  }, 256, 1);
  const stoneTex = canvasTex((g, s) => {
    g.fillStyle = '#9aa3a8';
    g.fillRect(0, 0, s, s);
    const cols = ['#8b959c', '#aab3b8', '#7e8a91', '#b4bcbf'];
    for (let i = 0; i < 420; i++) {
      g.fillStyle = cols[i % 4];
      g.beginPath();
      g.ellipse(rnd() * s, rnd() * s, 3 + rnd() * 11, 2 + rnd() * 7, rnd() * 3, 0, 7);
      g.fill();
    }
  }, 256, 1);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(42, 56),
    new THREE.MeshStandardMaterial({map: grassTex, roughness: 1}),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 3.7),
    new THREE.MeshStandardMaterial({map: waterTex, roughness: 0.22, metalness: 0.05}),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.07;
  water.receiveShadow = true;
  group.add(water);
  for (const s of [-1, 1]) {
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(60, 0.85), mat('#dec491'));
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(0, 0.05, s * 2.22);
    bank.receiveShadow = true;
    group.add(bank);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(60, 0.16, 0.5), mat('#8a9a68'));
    lip.position.set(0, 0.06, s * 2.75);
    lip.receiveShadow = true;
    group.add(lip);
  }
  for (let i = 0; i < 9; i++) {
    for (const s of [-1, 1]) {
      const st = new THREE.Mesh(
        new THREE.CylinderGeometry(0.33 + rnd() * 0.12, 0.4, 0.09, 7),
        mat(i % 2 ? '#bfae8d' : '#c9b183'),
      );
      st.position.set((rnd() - 0.5) * 0.5, 0.05, s * (2.9 + i * 0.72));
      st.rotation.y = rnd() * 3;
      st.receiveShadow = true;
      group.add(st);
    }
  }
  const hills: [number, number, number, string][] = [
    [-14, -21, 11, '#5d9a5e'], [-2, -24, 14, '#4f8f63'], [11, -21, 11, '#639f66'],
    [21, -17, 9, '#6fae6d'], [-23, -16, 9, '#6fae6d'], [-21, -6, 10, '#5d9a5e'],
    [-22, 5, 11, '#4f8f63'], [-20, 14, 9, '#639f66'],
  ];
  for (const [x, z, s, c] of hills) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(s, s * 0.6, 7), mat(c));
    hill.position.set(x, s * 0.28, z);
    group.add(hill);
  }

  const place = (
    id: string, x: number, z: number,
    o: {s?: number; ry?: number; y?: number; shadow?: boolean; parent?: THREE.Object3D} = {},
  ): THREE.Object3D => {
    const obj = skClone(get(id).scene);
    obj.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = o.shadow !== false;
        mesh.receiveShadow = true;
      }
    });
    obj.scale.setScalar(o.s ?? 1);
    obj.rotation.y = o.ry ?? 0;
    obj.position.set(x, o.y ?? 0, z);
    (o.parent ?? group).add(obj);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const ctr = box.getCenter(new THREE.Vector3());
    obj.position.x += x - ctr.x;
    obj.position.z += z - ctr.z;
    obj.position.y += (o.y ?? 0) - box.min.y;
    return obj;
  };

  // ---- dunia tetap (persis camera-views.html) ----
  const bridgeGLB = place('wooden-bridge-9d2308', 0, 0, {s: 1.5, ry: Math.PI / 2, y: 0.1});
  place('thatched-cottage-0e63f5', -4.9, -7.4, {s: 0.74, ry: 0.32});
  place('stilted-granary-3e7d7d', 4.7, -7.4, {s: 1.05, ry: -0.38});
  place('two-story-house-40f6dc', 8.6, -10.5, {s: 0.58, ry: -0.3});
  place('water-mill-b31972', -9.4, -9.6, {s: 0.5, ry: 0.55});
  place('market-stall-94937d', -7.6, -3.9, {s: 0.95, ry: 0.55});
  place('village-well-f8e361', -2.0, -4.3, {s: 0.85, ry: 0.2});
  place('clothes-line-ee47e4', -8.0, -7.6, {s: 0.85, ry: 0.9});
  place('lake-rowing-skiff-4916e7', -5.8, 0.5, {s: 0.85, ry: 1.3, y: 0.03});
  place('lily-pads-b0c5d0', 4.4, 0.7, {s: 1.05, y: 0.11});
  place('lily-pads-b0c5d0', -3.6, -0.9, {s: 0.85, ry: 2, y: 0.11});
  for (const [x, z, ry] of [[-3.2, 2.5, 0], [3.4, -2.5, 2], [-6.4, -2.4, 1], [6.8, 2.5, 3]] as const)
    place('reed-bed-bbbefb', x, z, {s: 1.15, ry});

  // zona konstruksi timur laut; excavator dibungkus agar bisa bergeser di S5
  const exWrap = new THREE.Group();
  group.add(exWrap);
  const exObj = place('tracked-excavator-8ebd3c', 5.2, -3.6, {s: 0.72, ry: -2.25, parent: exWrap});
  place('scaffold-bay-4e051b', 9.0, -5.6, {s: 0.92, ry: -0.4});
  place('spoil-heap-9aaa11', 4.0, -5.4, {s: 0.8});
  place('material-pallet-6af263', 7.4, -1.9, {s: 1.0, ry: 0.4});
  place('cement-mixer-on-a-8fb979', 4.6, -1.7, {s: 1.1, ry: -0.6});
  place('rebar-assembly-889031', 9.2, -2.6, {s: 0.78, ry: 0.3});
  for (const [x, z] of [[3.4, -2.9], [5.2, -1.35], [7.0, -3.1], [8.4, -1.5], [3.1, 3.1], [4.6, 3.5]] as const)
    place('site-traffic-cone-d3ce94', x, z, {s: 1.05});
  {
    const pts = [
      new THREE.Vector3(2.9, 0.62, 3.1),
      new THREE.Vector3(3.9, 0.5, 3.35),
      new THREE.Vector3(4.9, 0.62, 3.5),
    ];
    const rope = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.035, 6),
      mat('#e86a17', 0.7),
    );
    rope.castShadow = true;
    group.add(rope);
    for (const p of [pts[0], pts[2]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.68, 7), mat('#7a5230'));
      post.position.set(p.x, 0.34, p.z);
      post.castShadow = true;
      group.add(post);
    }
  }
  for (let i = 0; i < 4; i++) place('wooden-fence-3d8ee7', -8.6 + i * 2.0, -2.9, {s: 0.92, ry: 0.05});
  place('wooden-crate-b9c96a', -6.2, -5.0, {s: 1.15, ry: 0.4});
  place('barrel-aadc94', -5.5, -5.4, {s: 1.05});
  place('flower-bed-708e73', -3.4, -5.2, {s: 1.5});
  place('flower-bed-708e73', 2.8, -5.6, {s: 1.35, ry: 1});
  const chickens = [
    place('village-chicken-9ba715', -3.0, -3.3, {s: 2.0, ry: -0.7}),
    place('village-chicken-9ba715', -2.45, -3.8, {s: 1.75, ry: 0.9}),
  ];

  const trees = ['oak-tree-50ee7c', 'broadleaf-oak-997c22', 'orchard-apple-tree-b21f85', 'apple-tree-ef0ba0'];
  for (let i = 0; i < 16; i++)
    place(trees[i % 4], -17 + rnd() * 34, -14.5 + rnd() * 4, {s: 0.8 + rnd() * 0.5, ry: rnd() * 6.28, shadow: false});
  for (const [x, z, s] of [
    [-10.5, -5, 0.95], [11, -6.5, 0.9], [-4.2, -10.5, 0.9], [2.2, -11, 1.0],
    [-11.5, 1.5, 0.85], [11.8, 0.5, 0.9], [-8.6, 6.8, 0.92], [8.8, 6.6, 0.88],
    [-7.5, -12.5, 1.45], [-1.5, -13, 1.55], [4.5, -12.5, 1.45], [9.5, -11.5, 1.35],
  ] as const)
    place(trees[Math.floor(rnd() * 4)], x, z, {s, ry: rnd() * 6.28, shadow: false});

  const veg = ['bush-8bb596', 'round-bush-cd2ac0', 'fern-plant-1559b8', 'grass-tuft-5ccff0', 'wildflower-68d3a1'];
  for (let i = 0; i < 90; i++) {
    const x = -14 + rnd() * 28;
    const z = -12 + rnd() * 21;
    if (Math.abs(z) < 2.9) continue;
    if (Math.abs(x) < 1.5 && Math.abs(z) < 9) continue;
    if (x > 2.6 && x < 10 && z > -7 && z < -0.8) continue;
    if (x > 5.5 && Math.abs(z) < 5.5) continue;
    const id = veg[i % 5];
    place(id, x, z, {s: (id.includes('wildflower') ? 1.5 : 0.95) + rnd() * 0.8, ry: rnd() * 6.28, shadow: false});
  }
  {
    const tuft = new THREE.ConeGeometry(0.16, 0.42, 5);
    const inst = new THREE.InstancedMesh(tuft, mat('#679c4c'), 520);
    const m4 = new THREE.Matrix4();
    const qt = new THREE.Quaternion();
    const eu = new THREE.Euler();
    let n = 0;
    while (n < 520) {
      const x = -15 + rnd() * 30;
      const z = -13 + rnd() * 23;
      if (Math.abs(z) < 2.7 || (Math.abs(x) < 1.3 && Math.abs(z) < 9)) continue;
      eu.set((rnd() - 0.5) * 0.35, rnd() * 6.28, (rnd() - 0.5) * 0.35);
      qt.setFromEuler(eu);
      const s = 0.42 + rnd() * 0.6;
      m4.compose(new THREE.Vector3(x, 0.17 * s, z), qt, new THREE.Vector3(s, s, s));
      inst.setMatrixAt(n++, m4);
    }
    inst.receiveShadow = true;
    group.add(inst);
  }

  // ---- papan datar prosedural (S1-S4): dua belah, engsel di tepi sungai ----
  const woodMat = new THREE.MeshStandardMaterial({map: woodTex, roughness: 0.9});
  const makePlankHalf = (dir: 1 | -1) => {
    const g = new THREE.Group();
    g.position.set(0, PLANK_Y, dir * 2.35);
    for (const xo of [-0.24, 0.24]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.09, 2.4), woodMat);
      beam.position.set(xo, -0.045, -dir * 1.18);
      beam.castShadow = true;
      beam.receiveShadow = true;
      g.add(beam);
    }
    for (let i = 0; i < 5; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.3), woodMat);
      slat.position.set(0, 0.025, -dir * (0.28 + i * 0.46));
      slat.castShadow = true;
      g.add(slat);
    }
    // tumpuan batu di ujung tepi
    const stone = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, PLANK_Y, 0.55),
      new THREE.MeshStandardMaterial({map: stoneTex, roughness: 1}),
    );
    stone.position.set(0, -PLANK_Y / 2 - 0.02, dir * 0.12);
    stone.castShadow = true;
    stone.receiveShadow = true;
    g.add(stone);
    group.add(g);
    return g;
  };
  const plankSouth = makePlankHalf(1);
  const plankNorth = makePlankHalf(-1);
  // garis retak di tengah papan
  const cracks = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.045), mat('#2e1c0e', 1));
    seg.position.set(-0.4 + i * 0.16, PLANK_Y + 0.06, (rnd() - 0.5) * 0.22);
    seg.rotation.y = (rnd() - 0.5) * 1.1;
    cracks.add(seg);
  }
  cracks.visible = false;
  group.add(cracks);

  // ---- kepingan lengkung prosedural (dibangun di S5) ----
  const stoneMat = new THREE.MeshStandardMaterial({map: stoneTex, roughness: 1, flatShading: true});
  const archPieces: World['archPieces'] = [];
  const addPiece = (mesh: THREE.Mesh, x: number, y: number, z: number, rotX = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.x = rotX;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    // tali crane ke atas (keluar frame) + kait
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6), mat('#4a4238', 0.8));
    rope.position.y = 0.5;
    g.add(rope);
    group.add(g);
    archPieces.push({group: g, targetY: y, rope});
    return g;
  };
  // 2 tumpuan batu bertingkat
  for (const s of [-1, 1]) {
    const ab = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 0.8), stoneMat);
    addPiece(ab, 0, 0.31, s * 2.18);
  }
  // 7 segmen rusuk lengkung mengikuti deckY
  for (let i = 0; i < 7; i++) {
    const z = -1.8 + i * 0.6;
    const slope = Math.atan2(deckY(z + 0.3) - deckY(z - 0.3), 0.6);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.68), stoneMat);
    addPiece(seg, 0, deckY(z) - 0.24, z, -slope);
  }
  // dek papan + pagar, diturunkan sebagai satu keping terakhir
  const deckGroup = new THREE.Group();
  for (let i = 0; i < 11; i++) {
    const z = -2.2 + i * 0.44;
    const slope = Math.atan2(deckY(z + 0.22) - deckY(z - 0.22), 0.44);
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.07, 0.42), woodMat);
    slat.position.set(0, deckY(z) - 0.035, z);
    slat.rotation.x = -slope;
    slat.castShadow = true;
    slat.receiveShadow = true;
    deckGroup.add(slat);
    if (i % 2 === 0) {
      for (const xo of [-0.48, 0.48]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 6), woodMat);
        post.position.set(xo, deckY(z) + 0.27, z);
        post.castShadow = true;
        deckGroup.add(post);
      }
    }
  }
  for (const xo of [-0.48, 0.48]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const z = -2.2 + i * 0.44;
      pts.push(new THREE.Vector3(xo, deckY(z) + 0.55, z));
    }
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.04, 6),
      woodMat,
    );
    rail.castShadow = true;
    deckGroup.add(rail);
  }
  {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6), mat('#4a4238', 0.8));
    rope.position.set(0, 2.1, 0);
    rope.name = 'deckRope';
    deckGroup.add(rope);
  }
  group.add(deckGroup);

  // ---- panah + label diagram (S6) ----
  const makeArrow = (from: THREE.Vector3, to: THREE.Vector3, color: string) => {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    dir.normalize();
    const grp = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len - 0.55, 10), mat(color, 0.6));
    shaft.position.y = (len - 0.55) / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 12), mat(color, 0.6));
    head.position.y = len - 0.31;
    grp.add(shaft, head);
    grp.position.copy(from);
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    grp.traverse((m) => {
      (m as THREE.Mesh).castShadow = true;
    });
    group.add(grp);
    return grp;
  };
  const arrows = {
    beban: makeArrow(new THREE.Vector3(1.15, 4.15, 0.1), new THREE.Vector3(1.15, 2.72, 0.1), '#d93a2b'),
    tumpuanL: makeArrow(new THREE.Vector3(1.15, 2.55, 0.1), new THREE.Vector3(1.15, 1.45, 1.95), '#12808f'),
    tumpuanR: makeArrow(new THREE.Vector3(1.15, 2.55, 0.1), new THREE.Vector3(1.15, 1.45, -1.95), '#12808f'),
  };
  const makeLabel = (text: string, x: number, y: number, z: number, color: string, w = 2.15) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgba(255,252,240,0.95)';
    g.beginPath();
    g.roundRect(10, 18, 492, 124, 34);
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 7;
    g.stroke();
    g.fillStyle = color;
    g.font = '900 74px system-ui,sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 84);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, depthTest: false}));
    sp.position.set(x, y, z);
    sp.scale.set(w, w * 0.3125, 1);
    sp.renderOrder = 10;
    group.add(sp);
    return sp;
  };
  const labels = {
    beban: makeLabel('BEBAN', 1.15, 4.62, 0.1, '#b02a1e', 1.85),
    tumpuanL: makeLabel('TUMPUAN', 1.15, 0.62, 1.02, '#0d6472', 1.45),
    tumpuanR: makeLabel('TUMPUAN', 1.15, 0.62, -1.02, '#0d6472', 1.45),
  };

  // ---- cipratan anak tercebur ----
  const N = 140;
  const pos = new Float32Array(N * 3);
  const vel: [number, number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2;
    const sp = 0.6 + rnd() * 1.7;
    vel.push([Math.cos(a) * sp, 2.2 + rnd() * 2.4, Math.sin(a) * sp]);
  }
  const splashGeo = new THREE.BufferGeometry();
  splashGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const splashPoints = new THREE.Points(
    splashGeo,
    new THREE.PointsMaterial({color: '#dff6fb', size: 0.09, transparent: true, opacity: 0.95}),
  );
  splashPoints.frustumCulled = false;
  splashPoints.visible = false;
  group.add(splashPoints);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.55, 28),
    new THREE.MeshBasicMaterial({color: '#eafcff', transparent: true, opacity: 0, side: THREE.DoubleSide}),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.1, 0.1);
  group.add(ring);

  // ---- aktor ----
  const mandor = makeActor(get('site-manager-d60b95'), 1.32, [
    ['attach-hat', (r, g) => r > 0.7 && g > 0.7, [0.92, 0.52, 0.03]],
    ['attach-coat', (r, g, b) => g > 0.8 && b < 0.2, [0.9, 0.2, 0.03]],
  ]);
  const anak = makeActor(get('neighborhood-child-8cc5ac'), 1.32, []);
  const istri = makeActor(get('townswoman-5aa87f'), 1.28, [
    ['attach-coat', (r, g, b) => b > 0.15 && r < 0.25, [0.06, 0.42, 0.44]],
  ]);
  const pekerja = makeActor(get('construction-worker-c1ad8c'), 1.3, []);
  const pekerja2 = makeActor(get('construction-worker-c1ad8c'), 1.3, []);
  for (const a of [mandor, anak, istri, pekerja, pekerja2]) group.add(a.root);

  // ---- foreground tepi frame per view (persis camera-views.html) ----
  const fgDefs: [string, number, number, number, number][][] = [
    [['broadleaf-oak-997c22', -4.4, 10.6, 1.12, 0.4], ['oak-tree-50ee7c', 5.2, 11.2, 1.0, 1], ['fern-plant-1559b8', -3.2, 10.9, 2.2, 0.4], ['flower-bed-708e73', 3.4, 12.0, 1.8, 2]],
    [['fern-plant-1559b8', -2.5, 8.4, 2.1, 0.3], ['flower-bed-708e73', 2.7, 8.9, 1.6, 0]],
    [['fern-plant-1559b8', -2.2, 7.9, 1.9, 0.5], ['round-bush-cd2ac0', 2.5, 8.2, 1.6, 2]],
    [['reed-bed-bbbefb', 3.3, 3.5, 1.3, 0.4], ['fern-plant-1559b8', 4.6, 6.4, 1.8, 1.2], ['broadleaf-oak-997c22', -3.6, -4.6, 1.15, 0.7]],
    [['fern-plant-1559b8', -2.3, 7.6, 2.0, 0.2], ['flower-bed-708e73', 2.9, 8.0, 1.5, 1]],
    [['reed-bed-bbbefb', 6.2, 3.6, 1.4, 0.3], ['reed-bed-bbbefb', 6.2, -3.7, 1.4, 2.2]],
    [['fern-plant-1559b8', -4.3, 10.4, 2.3, 0.6], ['round-bush-cd2ac0', 4.0, 10.8, 1.9, 0], ['flower-bed-708e73', -3.1, 11.6, 1.7, 1]],
  ];
  const foreground = fgDefs.map((list) => {
    const g = new THREE.Group();
    for (const [id, x, z, s, ry] of list) place(id, x, z, {s, ry, shadow: false, parent: g});
    group.add(g);
    return g;
  });

  return {
    group,
    waterTex,
    mandor,
    anak,
    istri,
    pekerja,
    pekerja2,
    bridgeGLB,
    plankSouth,
    plankNorth,
    cracks,
    archPieces,
    deckGroup,
    deckTargetY: 0,
    excavator: {
      wrap: exWrap,
      turntable: exObj.getObjectByName('turntable') ?? null,
      boom: exObj.getObjectByName('boom') ?? null,
      dipper: exObj.getObjectByName('dipper') ?? null,
      bucket: exObj.getObjectByName('bucket') ?? null,
      base: {x: 5.2, z: -3.6, ry: -2.25},
    },
    arrows,
    labels,
    splash: {points: splashPoints, vel, ring},
    foreground,
    chickens,
  };
}
