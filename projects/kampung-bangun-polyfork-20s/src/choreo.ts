// Koreografi 20 detik: fungsi murni t -> pose dunia + kamera.
// Cerita: papan datar -> anak menyeberang -> retak -> sinyal berhenti ->
// papan patah, anak tercebur -> sinyal, excavator + pekerja bangun lengkung
// -> diagram beban menyebar ke tumpuan -> anak menyeberang kokoh.
import * as THREE from 'three';
import {SHOTS, clamp, easeIn, easeOut, mix, poseWeight, shotAt, smoother, span, storyTime, track} from './timeline';
import {PLANK_Y, deckY, type PoseName, type World} from './world';

interface PoseSpan {
  name: PoseName;
  t0: number;
  t1: number;
  wave?: boolean;
}
const pickPose = (t: number, spans: PoseSpan[]): {name: PoseName | null; k: number; waveOsc: number} => {
  let best: PoseSpan | null = null;
  let bestK = 0;
  for (const s of spans) {
    const k = poseWeight(t, s.t0, s.t1);
    if (k > bestK) {
      bestK = k;
      best = s;
    }
  }
  if (!best) return {name: null, k: 0, waveOsc: 0};
  return {
    name: best.name,
    k: bestK,
    waveOsc: best.wave ? Math.sin(t * 7) * 0.35 * Math.min(1, bestK) : 0,
  };
};
const bounce = (t: number, k: number) => Math.abs(Math.sin(t * 5.2)) * 0.07 * Math.min(1, k);

export function applyChoreo(td: number, w: World, camera: THREE.PerspectiveCamera) {
  const shot = shotAt(td);
  const S = SHOTS[shot];
  const u = smoother(span(td, S.t0, S.t1));
  const t = storyTime(td); // koreografi asli, durasi beat v2
  camera.fov = S.fov;
  camera.position.set(mix(S.cam0[0], S.cam1[0], u), mix(S.cam0[1], S.cam1[1], u), mix(S.cam0[2], S.cam1[2], u));
  camera.lookAt(mix(S.look0[0], S.look1[0], u), mix(S.look0[1], S.look1[1], u), mix(S.look0[2], S.look1[2], u));
  camera.updateProjectionMatrix();

  w.waterTex.offset.x = (t * 0.018) % 1;
  const inDiagramShot = shot === 5;
  w.mandor.root.visible = !inDiagramShot;
  w.istri.root.visible = !inDiagramShot && shot !== 1 && shot !== 2;
  w.pekerja.root.visible = !inDiagramShot;
  w.pekerja2.root.visible = !inDiagramShot && t >= 11.5;
  w.foreground.forEach((g, i) => (g.visible = i === shot));
  w.chickens.forEach((c, i) => {
    c.rotation.z = Math.max(0, Math.sin(t * 2.4 + i * 2.1)) * 0.12;
    c.position.y = Math.abs(Math.sin(t * 3.1 + i)) * 0.02;
  });

  // ---- jembatan: papan datar S1-S4, kepingan lengkung dibangun S5,
  // lengkung prosedural menyatu S6, GLB wooden-bridge S7 (cut tegas) ----
  const bend = track(t, [[0, 0], [5.0, 0.012], [6, 0.03], [8.5, 0.045], [9.35, 0.085], [9.45, 0]]);
  const brk = easeIn(span(t, 9.4, 10.05));
  const plankVisible = t < 11.5;
  w.plankSouth.visible = plankVisible;
  w.plankNorth.visible = plankVisible;
  // engsel di tepi sungai: ujung tengah turun saat menekuk, lalu patah ke air
  w.plankSouth.rotation.x = -(bend + brk * 0.62);
  w.plankNorth.rotation.x = bend + brk * 0.55;
  w.plankSouth.position.y = PLANK_Y - brk * 0.18;
  w.plankNorth.position.y = PLANK_Y - brk * 0.12;
  w.cracks.visible = t >= 5.0 && t < 9.45;
  const crackScale = 0.4 + 0.6 * span(t, 5.0, 9.35);
  w.cracks.scale.set(crackScale, 1, crackScale);

  // kepingan: tumpuan 12.35-13.1, rusuk 13.05-14.35, dek 14.3-15.0
  const pieceTimes: [number, number][] = [
    [12.35, 13.05], [12.6, 13.3],
    [13.05, 13.7], [13.25, 13.9], [13.45, 14.1], [13.65, 14.3],
    [13.85, 14.5], [14.0, 14.62], [14.12, 14.72],
  ];
  w.archPieces.forEach((p, i) => {
    const [a, b] = pieceTimes[i];
    const k = smoother(span(t, a, b));
    p.group.visible = t >= a - 0.01 && t < 17.5;
    const drop = (1 - k) * 2.6;
    p.group.position.y = p.targetY + drop;
    p.group.position.x = Math.sin(t * 2.2 + i * 1.7) * 0.05 * (1 - k);
    const ropeLen = 2.6 * (1 - k) + 0.001;
    p.rope.scale.y = ropeLen + 2.2;
    p.rope.position.y = (ropeLen + 2.2) / 2 + 0.15;
    p.rope.visible = k < 0.98;
  });
  const deckK = smoother(span(t, 14.3, 15.0));
  w.deckGroup.visible = t >= 14.29 && t < 17.5;
  w.deckGroup.position.y = (1 - deckK) * 2.6;
  w.deckGroup.position.x = Math.sin(t * 2.0) * 0.04 * (1 - deckK);
  const deckRope = w.deckGroup.getObjectByName('deckRope');
  if (deckRope) deckRope.visible = deckK < 0.98;
  w.bridgeGLB.visible = t >= 17.5;

  // ---- diagram S6: panah BEBAN lalu TUMPUAN berurutan ----
  const bebanK = easeOut(span(t, 15.3, 15.95));
  const tumpK = easeOut(span(t, 16.25, 16.95));
  const inDiagram = shot === 5;
  w.arrows.beban.visible = inDiagram && bebanK > 0.01;
  w.arrows.beban.scale.setScalar(Math.max(0.001, bebanK));
  w.labels.beban.visible = inDiagram && bebanK > 0.5;
  for (const key of ['tumpuanL', 'tumpuanR'] as const) {
    w.arrows[key].visible = inDiagram && tumpK > 0.01;
    w.arrows[key].scale.setScalar(Math.max(0.001, tumpK));
    w.labels[key].visible = inDiagram && tumpK > 0.5;
  }

  // ---- excavator: diam sebelum sinyal, bergerak setelah 12.3 ----
  const ex = w.excavator;
  const exMove = smoother(span(t, 12.3, 14.6));
  ex.wrap.position.set(-0.55 * exMove, 0, 0.45 * exMove);
  ex.wrap.rotation.y = 0.1 * exMove;
  const dig = span(t, 12.3, 15.0);
  const digCycle = dig > 0 && dig < 1 ? Math.sin(dig * Math.PI * 4) : 0;
  if (ex.turntable) ex.turntable.rotation.y = -0.35 * smoother(span(t, 12.3, 13.4)) + 0.12 * digCycle * span(t, 13.4, 14.0);
  if (ex.boom) ex.boom.rotation.x = 0.16 * digCycle * smoother(span(t, 12.3, 12.9));
  if (ex.dipper) ex.dipper.rotation.x = -0.22 * digCycle * smoother(span(t, 12.3, 12.9));
  if (ex.bucket) ex.bucket.rotation.x = 0.3 * Math.sin(dig * Math.PI * 4 + 1.2) * smoother(span(t, 12.3, 12.9));

  // ---- cipratan saat anak tercebur 9.55 ----
  const splashT = t - 9.55;
  const splashOn = splashT >= 0 && splashT < 1.15;
  w.splash.points.visible = splashOn;
  if (splashOn) {
    const pos = w.splash.points.geometry.attributes.position as THREE.BufferAttribute;
    w.splash.vel.forEach((v, i) => {
      const tt = splashT;
      pos.setXYZ(
        i,
        v[0] * tt * 0.75,
        Math.max(0.09, 0.12 + v[1] * tt - 4.6 * tt * tt),
        0.1 + v[2] * tt * 0.75,
      );
    });
    pos.needsUpdate = true;
    (w.splash.points.material as THREE.PointsMaterial).opacity = 0.95 * (1 - splashT / 1.15);
  }
  const ringK = span(t, 9.55, 11.3);
  const ringMat = w.splash.ring.material as THREE.MeshBasicMaterial;
  ringMat.opacity = t >= 9.55 && t < 11.3 ? 0.75 * (1 - ringK) : 0;
  const ringScale = 0.6 + ringK * 3.2;
  w.splash.ring.scale.set(ringScale, ringScale, 1);

  // ================= AKTOR =================
  // Mandor: jalan masuk S1, menunjuk S2, sinyal S3, kaget S4,
  // sinyal ke excavator S5, cheer S7.
  {
    const x = track(t, [[0, -2.15], [2.3, -1.15], [3, -0.55], [6, -0.7], [8.49, -0.7], [8.5, -2.25], [11.49, -2.25], [11.5, 1.55], [17.49, 1.55], [17.5, -1.15], [20, -1.15]]);
    const z = track(t, [[0, 5.5], [2.3, 4.5], [3, 4.1], [8.49, 4.25], [8.5, -3.5], [11.49, -3.5], [11.5, 4.35], [17.49, 4.35], [17.5, 4.0], [20, 4.0]]);
    const ry = track(t, [[0, 0.9], [2.3, 0.55], [3, 0.5], [6, 0.42], [8.49, 0.42], [8.5, 0.5], [11.49, 0.5], [11.5, 2.6], [17.49, 2.6], [17.5, 0.35], [20, 0.35]]);
    const walkW = clamp(span(t, 0, 0.25) * (1 - span(t, 2.05, 2.45)));
    const pose = pickPose(t, [
      {name: 'point', t0: 3.15, t1: 5.9},
      {name: 'signal', t0: 6.05, t1: 8.45, wave: true},
      {name: 'point', t0: 8.55, t1: 9.38},
      {name: 'shock', t0: 9.45, t1: 10.6},
      {name: 'signal', t0: 11.55, t1: 12.9, wave: true},
      {name: 'point', t0: 13.1, t1: 14.9},
      {name: 'wave', t0: 17.6, t1: 20, wave: true},
    ]);
    w.mandor.setState({
      x, z, ry, walkW,
      y: bounce(t, pose.name === 'wave' ? pose.k : 0),
      phase: t < 2.5 ? t * 1.05 : t * 0.45,
      pose: pose.name, poseK: pose.k, waveOsc: pose.waveOsc,
    });
  }
  // Anak: di papan S1, menyeberang S2, berhenti S3, patah+tercebur S4,
  // basah di tepi S5 (latar), di puncak lengkung S6, menyeberang+lompat S7.
  {
    const fall = easeIn(span(t, 9.42, 9.62));
    const climb = smoother(span(t, 10.7, 11.4));
    const x = track(t, [[0, 0.1], [11.49, 0.1], [11.5, 0.85], [14.99, 0.85], [15, 0.05], [20, 0.05]]);
    const zWalk = track(t, [[0, 1.75], [3, 1.7], [5.9, 0.25], [8.5, 0.18], [14.99, 0.18], [15, 0.1], [17.49, 0.1], [17.5, 1.85], [19.0, 0.1], [20, -1.5]]);
    const z = t < 11.5 ? mix(zWalk, 2.9, climb) : t < 15 ? 3.15 : zWalk;
    const plankSag = PLANK_Y - bend * 2.2;
    const yPlank = t < 15 ? plankSag : deckY(clamp(zWalk, -2.3, 2.3));
    const jump = t >= 18.85 && t <= 19.45 ? Math.sin(span(t, 18.85, 19.45) * Math.PI) * 0.42 : 0;
    let y = yPlank + jump;
    if (fall > 0 && climb < 1) y = mix(yPlank, -0.34, fall) + climb * 0.36;
    if (t >= 11.4 && t < 15) y = 0.02;
    const ry = track(t, [[0, 0.15], [2.99, 0.15], [3, Math.PI], [9.42, Math.PI], [9.8, 0.4], [14.99, 0.4], [15, 1.5], [17.49, 1.5], [17.5, Math.PI], [20, Math.PI]]);
    const walkW = clamp(
      span(t, 3.1, 3.4) * (1 - span(t, 5.7, 6.0)) +
        span(t, 17.6, 17.9) * (1 - span(t, 18.8, 19.0)) +
        span(t, 19.45, 19.6) * (1 - span(t, 19.95, 20)),
    );
    const pose = pickPose(t, [
      {name: 'wave', t0: 0.3, t1: 2.9, wave: true},
      {name: 'cheer', t0: 8.55, t1: 9.38},
      {name: 'shock', t0: 9.42, t1: 10.5},
      {name: 'wave', t0: 10.6, t1: 11.45, wave: true},
      {name: 'cheer', t0: 15.15, t1: 17.45},
      {name: 'cheer', t0: 18.85, t1: 19.6},
    ]);
    w.anak.setState({
      x, y: y + bounce(t, pose.name === 'cheer' && shot !== 3 ? pose.k : 0), z, ry, walkW,
      phase: t < 6 ? t * 1.15 : t > 17.5 ? (t - 17.5) * 1.15 : t * 0.5,
      pose: pose.name, poseK: pose.k, waveOsc: pose.waveOsc,
      tiltX: fall > 0 && climb < 1 ? -0.5 * fall * (1 - climb) : 0,
      tiltZ: t >= 8.5 && t < 9.42 ? Math.sin(t * 9) * 0.05 : 0,
    });
  }
  // Istri: kampung utara S1, tepi selatan cheer S7.
  {
    const x = track(t, [[0, -3.45], [17.49, -3.45], [17.5, -2.35], [20, -2.35]]);
    const z = track(t, [[0, -3.35], [17.49, -3.35], [17.5, 3.8], [20, 3.8]]);
    const pose = pickPose(t, [
      {name: 'wave', t0: 0.6, t1: 2.9, wave: true},
      {name: 'shock', t0: 9.5, t1: 10.6},
      {name: 'wave', t0: 17.6, t1: 20, wave: true},
    ]);
    w.istri.setState({
      x, z, y: bounce(t, pose.name === 'wave' ? pose.k * 0.6 : 0),
      ry: t < 15 ? 0.45 : 0.3, walkW: 0, phase: t * 0.45 + 1.1,
      pose: pose.name, poseK: pose.k, waveOsc: pose.waveOsc,
    });
  }
  // Pekerja 1: zona konstruksi S5 memasang kepingan sisi utara, cheer S7.
  {
    const x = track(t, [[0, 5.9], [11.5, 5.9], [12.6, 1.45], [17.49, 1.45], [17.5, 1.4], [20, 1.4]]);
    const z = track(t, [[0, -0.9], [11.5, -0.9], [12.6, -2.75], [17.49, -2.75], [17.5, 3.9], [20, 3.9]]);
    const ry = track(t, [[0, -2.5], [12.6, -0.7], [17.49, -0.7], [17.5, -0.45], [20, -0.45]]);
    const walkW = span(t, 11.55, 11.85) * (1 - span(t, 12.35, 12.65));
    const pose = pickPose(t, [
      {name: 'wave', t0: 11.55, t1: 12.2, wave: true},
      {name: 'carry', t0: 12.7, t1: 14.95},
      {name: 'cheer', t0: 17.6, t1: 20},
    ]);
    w.pekerja.setState({
      x, z, ry, walkW, y: bounce(t, pose.name === 'cheer' ? pose.k : 0),
      phase: t > 11.5 && t < 12.7 ? t * 1.05 : t * 0.45 + 0.7,
      pose: pose.name, poseK: pose.k, waveOsc: pose.waveOsc,
    });
  }
  // Pekerja 2: sisi selatan jembatan S5, cheer S7.
  {
    const x = track(t, [[0, -2.7], [11.5, -2.7], [12.7, -0.85], [17.49, -0.85], [17.5, 2.15], [20, 2.15]]);
    const z = track(t, [[0, 3.7], [11.5, 3.7], [12.7, 2.85], [17.49, 2.85], [17.5, 4.1], [20, 4.1]]);
    const ry = track(t, [[0, 0.6], [12.7, 2.75], [17.49, 2.75], [17.5, -0.6], [20, -0.6]]);
    const walkW = span(t, 11.6, 11.9) * (1 - span(t, 12.45, 12.75));
    const pose = pickPose(t, [
      {name: 'carry', t0: 12.8, t1: 14.95},
      {name: 'cheer', t0: 17.65, t1: 20},
    ]);
    w.pekerja2.setState({
      x, z, ry, walkW, y: bounce(t, pose.name === 'cheer' ? pose.k : 0),
      phase: t > 11.5 && t < 12.8 ? t * 1.05 : t * 0.45 + 1.9,
      pose: pose.name, poseK: pose.k, waveOsc: pose.waveOsc,
    });
  }
}
