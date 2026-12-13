import React, {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {FPS, clamp, mix, smoother, spanProgress} from './timeline';

// 2.5D low-poly SEMUA 3D: tokoh mandor juga model 3D bervolume berengsel,
// bukan sprite 2D. Satu aksi utama: sinyal -> excavator menggali di dalam
// garis tali -> angguk + jempol. Checklist anti-bug wajib lolos di still.
const mat = (c: string) => new THREE.MeshStandardMaterial({color: c, roughness: 0.95, metalness: 0, flatShading: true});
function box(w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
function cyl(rt: number, rb: number, h: number, c: string, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
function sph(r: number, c: string, x = 0, y = 0, z = 0, w = 10, h = 8) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, w, h), mat(c));
  m.position.set(x, y, z); m.castShadow = true; return m;
}
const UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3(), MID = new THREE.Vector3();
function stretch(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  DIR.subVectors(b, a); const l = Math.max(0.001, DIR.length());
  MID.addVectors(a, b).multiplyScalar(0.5);
  m.position.copy(MID); m.scale.set(1, l, 1);
  m.quaternion.setFromUnitVectors(UP, DIR.normalize());
}
function beam(c: string, r: number) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), mat(c));
  m.castShadow = true; return m;
}
// Segmen mesin: dari pivot (0,0) memanjang ke -x sepanjang len; joint
// berikutnya tepat di (-len,0) -> pivot bersama, tidak melambung.
function segment(len: number, h: number, d: number, c: string) {
  return box(len, h, d, c, -len / 2, 0, 0);
}
function pin(r: number, d: number, c: string) {
  const m = cyl(r, r, d, c, 0, 0, 0, 12); m.rotation.x = Math.PI / 2; return m;
}

const LINE_Z = 1.1; // garis tali; area galian z < LINE_Z, mandor z > LINE_Z

interface World {
  root: THREE.Group; boom: THREE.Group; stick: THREE.Group; bucket: THREE.Group;
  soil: THREE.Mesh; dust: THREE.Mesh[];
  armR: THREE.Group; foreR: THREE.Group; armL: THREE.Group; foreL: THREE.Group;
  head: THREE.Group; torso: THREE.Group;
}

function buildMandor(): Pick<World, 'armR' | 'foreR' | 'armL' | 'foreL' | 'head' | 'torso'> & {root: THREE.Group} {
  // Mandor low-poly bervolume, tinggi total ~3.1 unit.
  const root = new THREE.Group();
  const SKIN = '#c98a5e', VEST = '#f2762e', VESTD = '#d95f1e', SHIRT = '#e8e2d4',
    PANTS = '#4a5568', BOOT = '#3a2e24', HELM = '#f7c948', STRIPE = '#e8edf2';
  // Kaki berengsel di pinggul (y=1.35), sepatu di tanah.
  for (const sx of [-0.21, 0.21]) {
    const leg = new THREE.Group(); leg.position.set(sx, 1.35, 0);
    leg.add(box(0.34, 1.15, 0.4, PANTS, 0, -0.58, 0));
    leg.add(box(0.36, 0.22, 0.62, BOOT, 0, -1.24, 0.1));
    root.add(leg);
  }
  root.add(box(0.78, 0.34, 0.48, PANTS, 0, 1.42, 0)); // pinggul
  const torso = new THREE.Group(); torso.position.y = 1.55; root.add(torso);
  torso.add(box(0.92, 1.05, 0.56, VEST, 0, 0.52, 0));
  torso.add(box(0.96, 0.16, 0.6, STRIPE, 0, 0.42, 0)); // strip reflektif
  torso.add(box(0.96, 0.16, 0.6, STRIPE, 0, 0.82, 0));
  torso.add(box(0.2, 1.05, 0.6, VESTD, 0, 0.52, 0)); // belahan rompi
  torso.add(box(0.5, 0.3, 0.58, SHIRT, 0, 1.12, 0)); // kerah kemeja
  // Lengan: bahu pivot, lengan atas turun, siku pivot, lengan bawah + tangan.
  const mkArm = (side: 1 | -1) => {
    const arm = new THREE.Group(); arm.position.set(side * 0.56, 0.98, 0);
    arm.add(sph(0.24, VEST, 0, 0, 0));
    arm.add(box(0.3, 0.72, 0.34, SHIRT, 0, -0.36, 0));
    const fore = new THREE.Group(); fore.position.y = -0.72; arm.add(fore);
    fore.add(box(0.26, 0.62, 0.3, SKIN, 0, -0.31, 0));
    fore.add(sph(0.17, SKIN, 0, -0.68, 0));
    torso.add(arm);
    return {arm, fore};
  };
  const R = mkArm(1), L = mkArm(-1);
  // Clipboard di tangan kiri, menempel lengan bawah.
  const clip = new THREE.Group(); clip.position.set(0, -0.72, 0.16); clip.rotation.x = -0.5;
  clip.add(box(0.55, 0.75, 0.06, '#8a6a48'));
  clip.add(box(0.46, 0.64, 0.03, '#f7f3e8', 0, -0.02, 0.04));
  clip.add(box(0.2, 0.09, 0.05, '#9aa3ab', 0, 0.36, 0.03));
  L.fore.add(clip);
  // Kepala + helm.
  const head = new THREE.Group(); head.position.y = 1.32; torso.add(head);
  head.add(cyl(0.16, 0.18, 0.24, SKIN, 0, 0.02, 0));
  const skull = sph(0.42, SKIN, 0, 0.48, 0, 12, 10); skull.scale.set(0.92, 1.05, 0.95); head.add(skull);
  head.add(sph(0.09, SKIN, 0, 0.42, 0.4)); // hidung
  for (const sx of [-0.15, 0.15]) head.add(sph(0.045, '#26221e', sx, 0.56, 0.37, 8, 6)); // mata
  head.add(box(0.18, 0.045, 0.04, '#7a4a30', 0, 0.28, 0.39)); // mulut
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(HELM));
  dome.position.y = 0.62; dome.castShadow = true; head.add(dome);
  head.add(cyl(0.58, 0.58, 0.07, HELM, 0, 0.62, 0, 16)); // brim helm
  head.add(box(0.16, 0.14, 0.7, '#eab308', 0, 0.98, 0)); // ridge helm
  return {root, armR: R.arm, foreR: R.fore, armL: L.arm, foreL: L.fore, head, torso};
}

function buildWorld(): World {
  const root = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.BoxGeometry(70, 0.5, 64), mat('#d9c096'));
  ground.position.set(0, -0.25, -14); ground.receiveShadow = true; root.add(ground);
  const patch = (w: number, d: number, c: string, x: number, z: number) => {
    const p = box(w, 0.06, d, c, x, 0.03, z); p.castShadow = false; root.add(p);
  };
  patch(12, 7.5, '#cdb088', 0, -1.4); patch(13, 3, '#bfa87e', 0, 4.6);
  const dig = cyl(1.05, 1.2, 0.16, '#8a6a48', -0.55, 0.05, -1.9, 18);
  dig.scale.set(1.3, 1, 0.85); root.add(dig);
  root.add(sph(0.55, '#a07a4e', 1.0, 0.18, -2.7)); // gundukan tanah galian
  root.add(sph(0.4, '#96703f', 1.6, 0.12, -2.2));

  // Garis tali patok oranye (pembatas zona aman)
  const posts: [number, number][] = [[-4.4, LINE_Z], [-2.2, LINE_Z], [0, LINE_Z], [2.2, LINE_Z], [4.4, LINE_Z], [-4.4, -4], [4.4, -4]];
  for (const [x, z] of posts) {
    root.add(cyl(0.045, 0.055, 0.95, '#7a5a3c', x, 0.48, z, 8));
    root.add(box(0.36, 0.22, 0.04, '#f2762e', x + 0.19, 0.82, z));
  }
  const rope = (a: [number, number], b: [number, number]) => {
    const r = beam('#f2762e', 0.028);
    stretch(r, new THREE.Vector3(a[0], 0.88, a[1]), new THREE.Vector3(b[0], 0.88, b[1]));
    root.add(r);
  };
  rope([-4.4, LINE_Z], [4.4, LINE_Z]); rope([-4.4, LINE_Z], [-4.4, -4]);
  rope([4.4, LINE_Z], [4.4, -4]); rope([-4.4, -4], [4.4, -4]);

  // Foreground: pembatas oranye-putih + kerucut (lapisan depan)
  for (const bx of [-3.4, 3.6]) {
    const bar = new THREE.Group(); bar.position.set(bx, 0, 5.6); bar.rotation.y = bx < 0 ? 0.35 : -0.35;
    for (let i = 0; i < 4; i++) bar.add(box(0.55, 0.34, 0.1, i % 2 ? '#f4f1e8' : '#f2762e', -0.83 + i * 0.55, 0.85, 0));
    bar.add(box(0.12, 0.85, 0.12, '#6b7280', -0.95, 0.43, 0));
    bar.add(box(0.12, 0.85, 0.12, '#6b7280', 0.95, 0.43, 0));
    root.add(bar);
  }
  for (const [cx, cz] of [[-1.5, 5.4], [2.5, 5.2]] as [number, number][]) {
    root.add(cyl(0.06, 0.3, 0.75, '#f2762e', cx, 0.38, cz, 12));
    root.add(cyl(0.19, 0.24, 0.18, '#f4f1e8', cx, 0.42, cz, 12));
    root.add(box(0.62, 0.08, 0.62, '#d95f1e', cx, 0.04, cz));
  }

  // Latar: pagar + kota kecil low-poly (<=35% tinggi frame)
  for (let x = -9; x <= 9; x += 2) root.add(box(0.1, 1.5, 0.1, '#8a8f94', x, 0.75, -6.2));
  root.add(box(18.4, 0.08, 0.06, '#a7adb3', 0, 1.4, -6.2));
  root.add(box(18.4, 0.08, 0.06, '#a7adb3', 0, 0.55, -6.2));
  const bgCols = ['#a8c3d4', '#bcd0da', '#9fb8c8', '#c4d6de', '#aec9d8'];
  ([[-11, -26, 4.4, 3.4], [-5, -28, 5, 4.2], [1.5, -27, 4, 3.2], [7.5, -28, 5, 3.9], [13, -26, 4, 3.0]] as [number, number, number, number][])
    .forEach(([x, z, w, h], i) => {
      const b = box(w, h, 3.4, bgCols[i % 5], x, h / 2, z); b.castShadow = false; root.add(b);
      const roof = box(w * 0.7, 0.5, 2.6, '#8fb0c2', x, h + 0.25, z); roof.castShadow = false; root.add(roof);
      for (let wy = 1.2; wy < h - 0.6; wy += 1.15)
        for (let wx = -w / 2 + 0.8; wx < w / 2 - 0.4; wx += 1.1) {
          const win = box(0.55, 0.7, 0.06, '#e8f2f7', x + wx, wy, z + 1.73);
          win.castShadow = false; root.add(win);
        }
    });
  const cloud = (x: number, y: number, z: number, s: number) => {
    const g = new THREE.Group();
    for (const [dx, dy, r] of [[0, 0, 1.15], [1.05, -0.14, 0.78], [-1.05, -0.16, 0.72], [0.3, 0.3, 0.68]] as [number, number, number][]) {
      const m = sph(r, '#ffffff', dx, dy, 0, 10, 8); m.scale.y = 0.55; m.castShadow = false; g.add(m);
    }
    g.position.set(x, y, z); g.scale.setScalar(s); root.add(g);
  };
  cloud(-6, 10.5, -15, 1.35); cloud(5.5, 11.5, -17, 1.65); cloud(0.5, 12.5, -19, 1.1);

  // Excavator low-poly, engsel pivot bersama
  const ex = new THREE.Group();
  const YEL = '#f2b531', YELD = '#d99a1f', DARK = '#3c4148';
  for (const dz of [-0.62, 0.62]) {
    ex.add(box(2.7, 0.66, 0.56, DARK, 0, 0.33, dz));
    for (let i = -2; i <= 2; i++) {
      const w = cyl(0.25, 0.25, 0.6, '#565d66', i * 0.56, 0.33, dz, 12);
      w.rotation.x = Math.PI / 2; ex.add(w);
    }
  }
  ex.add(box(2.2, 0.3, 1.55, YELD, 0, 0.81, 0));
  const body = new THREE.Group(); body.position.y = 0.96; ex.add(body);
  body.add(box(2.4, 1.0, 1.65, YEL, 0.28, 0.5, 0));
  body.add(box(0.74, 1.2, 1.0, '#f4f1e8', -0.55, 1.08, 0.32));
  body.add(box(0.07, 0.72, 0.8, '#7fb6c9', -0.94, 1.22, 0.32));
  body.add(box(0.58, 0.64, 0.07, '#7fb6c9', -0.55, 1.24, 0.84));
  body.add(box(0.52, 0.3, 0.52, DARK, 1.0, 1.15, -0.32));
  const boom = new THREE.Group(); boom.position.set(-0.98, 1.02, -0.1); body.add(boom);
  boom.add(segment(1.95, 0.44, 0.36, YEL)); boom.add(pin(0.19, 0.48, DARK));
  const hyd = beam('#c8ccd0', 0.07);
  stretch(hyd, new THREE.Vector3(-0.3, 0.25, 0.14), new THREE.Vector3(-1.7, 0.85, 0.14));
  body.add(hyd);
  const stick = new THREE.Group(); stick.position.set(-1.95, 0, 0); boom.add(stick);
  stick.add(segment(1.5, 0.32, 0.28, YELD)); stick.add(pin(0.16, 0.42, DARK));
  const bucket = new THREE.Group(); bucket.position.set(-1.5, 0, 0); stick.add(bucket);
  bucket.add(pin(0.14, 0.92, DARK));
  const bk = box(0.74, 0.56, 0.92, '#6b4a2f', -0.27, -0.22, 0); bk.rotation.z = 0.45; bucket.add(bk);
  const lip = box(0.56, 0.14, 0.92, '#54381f', -0.62, -0.47, 0); lip.rotation.z = 0.45; bucket.add(lip);
  for (let i = 0; i < 4; i++) bucket.add(box(0.34, 0.1, 0.15, '#4a3826', -0.88, -0.62, -0.36 + i * 0.24));
  const soil = sph(0.37, '#7a5a3c', -0.36, 0.06, 0);
  soil.scale.set(1.2, 0.7, 1.5); soil.visible = false; bucket.add(soil);
  ex.position.set(1.85, 0, -2.6); ex.rotation.y = 0.32; ex.scale.setScalar(0.82); root.add(ex);

  const dust: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.09 + (i % 3) * 0.035, 8, 6),
      new THREE.MeshBasicMaterial({color: '#d9c49a', transparent: true, opacity: 0}));
    root.add(d); dust.push(d);
  }

  const mandor = buildMandor();
  mandor.root.position.set(-0.95, 0, 3.2);
  mandor.root.scale.setScalar(1.22);
  mandor.root.rotation.y = 0.38; // tiga perempat: menghadap excavator + kamera
  root.add(mandor.root);

  return {root, boom, stick, bucket, soil, dust,
    armR: mandor.armR, foreR: mandor.foreR, armL: mandor.armL, foreL: mandor.foreL,
    head: mandor.head, torso: mandor.torso};
}

function Scene() {
  const frame = useCurrentFrame(); const t = frame / FPS;
  const {scene, camera, gl, advance} = useThree();
  const ready = useMemo(() => delayRender(`lowpoly25d ${frame}`), [frame]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      advance(performance.now());
      (gl.getContext() as WebGL2RenderingContext).finish();
      continueRender(ready);
    });
    return () => { cancelAnimationFrame(id); continueRender(ready); };
  }, [ready, advance, gl]);
  const world = useMemo(buildWorld, []);
  const sunTarget = useMemo(() => new THREE.Object3D(), []);

  // Kamera 2.5D: fov sempit (mendekati ortografik), miring isometrik,
  // dolly/pan halus mengikuti aksi.
  const cam = camera as THREE.PerspectiveCamera;
  const camP = smoother(spanProgress(t, 0, 6));
  cam.position.set(mix(11.5, 10.2, camP), mix(10.0, 9.2, camP), mix(31.5, 29.0, camP));
  cam.fov = 25; cam.near = 0.1; cam.far = 160;
  cam.lookAt(mix(-0.1, 0.3, camP), 1.55, -0.5);
  cam.updateProjectionMatrix();
  scene.fog = new THREE.Fog(new THREE.Color('#d7e9f2'), 34, 85);
  gl.setClearColor(new THREE.Color('#bfe0f0'));
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  sunTarget.position.set(0, 1, -1); sunTarget.updateMatrixWorld();

  // Excavator: diam total sebelum sinyal selesai (1.5 dtk).
  const dig = smoother(spanProgress(t, 1.6, 3.4));
  const curl = smoother(spanProgress(t, 3.0, 4.0));
  const lift = smoother(spanProgress(t, 4.0, 4.8));
  world.boom.rotation.z = mix(-0.45, -0.08, dig) - mix(0, 0.27, lift);
  world.stick.rotation.z = mix(0.85, 1.18, dig) - mix(0, 0.28, lift);
  world.bucket.rotation.z = mix(-0.3, 0.35, dig) - mix(0, 0.9, curl);
  world.soil.visible = t > 3.7;
  world.dust.forEach((d, i) => {
    const p = spanProgress(t, 3.1 + i * 0.04, 4.3);
    const a = i * 2.399;
    d.position.set(-0.55 + Math.cos(a) * p * 0.95, 0.14 + p * 0.8, -1.9 + Math.sin(a) * p * 0.55);
    (d.material as THREE.MeshBasicMaterial).opacity = p > 0 && p < 1 ? 0.5 * (1 - p) : 0;
    d.scale.setScalar(1 + p * 2);
  });

  // Mandor: sinyal lengan kanan terangkat (0-1.5), awasi (1.5-4.5),
  // angguk + jempol (4.5-6). Clipboard tetap di tangan kiri.
  const signal = smoother(spanProgress(t, 0.25, 0.9)) - smoother(spanProgress(t, 1.5, 2.1));
  const thumb = smoother(spanProgress(t, 4.7, 5.2));
  const nod = Math.sin(clamp(spanProgress(t, 4.5, 5.6)) * Math.PI * 2) * 0.14 * spanProgress(t, 4.5, 4.8);
  world.armR.rotation.z = mix(0.12, 2.55, Math.max(signal, thumb));
  world.armR.rotation.x = mix(0, -0.25, signal);
  world.foreR.rotation.z = mix(-0.15, -0.35, signal) + mix(0, -0.5, thumb);
  world.armL.rotation.z = -0.35; world.armL.rotation.x = -0.45;
  world.foreL.rotation.x = -0.85;
  world.head.rotation.x = nod + mix(0, 0.1, dig);
  world.head.rotation.y = mix(0.25, -0.1, smoother(spanProgress(t, 0.2, 1.2))) + mix(0, 0.35, thumb);
  world.torso.rotation.x = mix(0, 0.05, dig);

  return (<>
    <primitive object={sunTarget} />
    <directionalLight position={[10, 16, 8]} target={sunTarget} intensity={2.6} color="#fff0d2" castShadow
      shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03}
      shadow-camera-near={1} shadow-camera-far={60} shadow-camera-left={-16} shadow-camera-right={16}
      shadow-camera-top={18} shadow-camera-bottom={-6} />
    <ambientLight intensity={0.75} color="#f5ebd8" />
    <hemisphereLight args={['#dcecf7', '#8a6b48', 0.45]} />
    <primitive object={world.root} />
  </>);
}

const CAPTIONS: {t0: number; t1: number; text: string}[] = [
  {t0: 0.15, t1: 1.6, text: 'Sinyal dulu. Mesin menunggu.'},
  {t0: 1.6, t1: 4.5, text: 'Excavator menggali di dalam garis.'},
  {t0: 4.5, t1: 6, text: 'Galian beres. Kerja aman.'},
];
function Overlay() {
  const frame = useCurrentFrame(); const t = frame / FPS;
  const cap = CAPTIONS.find((c) => t >= c.t0 && t < c.t1);
  const capIn = cap ? clamp((t - cap.t0) / 0.3) : 0;
  const titleIn = clamp(t / 0.6);
  return (<AbsoluteFill style={{pointerEvents: 'none', fontFamily: 'Arial, Helvetica, sans-serif'}}>
    <div style={{position: 'absolute', top: 64, left: 56, opacity: titleIn,
      transform: `translateY(${(1 - titleIn) * -18}px)`,
      backgroundColor: 'rgba(24,28,34,0.82)', color: '#fff7ea', borderRadius: 16, padding: '16px 24px'}}>
      <div style={{fontSize: 40, fontWeight: 800, letterSpacing: 1}}>MANDOR &amp; EXCAVATOR</div>
      <div style={{fontSize: 29, opacity: 0.85, marginTop: 2}}>2.5D low-poly · semua 3D</div>
    </div>
    {cap ? <div style={{position: 'absolute', bottom: 72, left: 0, right: 0, display: 'flex',
      justifyContent: 'center', opacity: capIn, transform: `translateY(${(1 - capIn) * 22}px)`}}>
      <div style={{backgroundColor: 'rgba(24,28,34,0.86)', color: '#fff', fontSize: 52, fontWeight: 700,
        borderRadius: 20, padding: '22px 38px', maxWidth: 920, textAlign: 'center', lineHeight: 1.25}}>{cap.text}</div>
    </div> : null}
  </AbsoluteFill>);
}
export const LowpolyMandor: React.FC = () => (
  <AbsoluteFill style={{backgroundColor: '#bfe0f0'}}>
    <ThreeCanvas width={1080} height={1920} shadows
      gl={{antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping}}>
      <Scene />
    </ThreeCanvas>
    <Overlay />
  </AbsoluteFill>
);
