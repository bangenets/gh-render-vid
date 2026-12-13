// Timeline Kampung Bangun Polyfork 20 detik, 7 shot = 7 camera view terkunci
// (~/workspace/your_files/polyfork-camera-views.md).
// S1 0-3 wide pembuka | S2 3-6 medium mandor | S3 6-8.5 close sinyal |
// S4 8.5-11.5 low tracking papan patah | S5 11.5-15 over-shoulder bangun |
// S6 15-17.5 diagram beban/tumpuan | S7 17.5-20 wide payoff.
// Semua gerak fungsi murni t = frame / FPS, seed tetap.
export const FPS = 30;
export const DURATION_SEC = 20;
export const TOTAL_FRAMES = FPS * DURATION_SEC; // 600

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const span = (t: number, t0: number, t1: number) =>
  clamp((t - t0) / Math.max(1e-5, t1 - t0), 0, 1);
export const smoother = (x: number) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (6 * u - 15) + 10);
};
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
export const easeIn = (x: number) => Math.pow(clamp(x), 2.2);
// Overshoot kecil untuk antisipasi/settle pose akting.
export const easeOutBack = (x: number) => {
  const u = clamp(x);
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
};
// Keyframe track: nilai di antara kunci diinterpolasi smoother.
export const track = (t: number, keys: [number, number][]): number => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1];
      const [t1, v1] = keys[i];
      return mix(v0, v1, smoother(span(t, t0, t1)));
    }
  }
  return keys[keys.length - 1][1];
};
// Envelope pose: masuk dengan overshoot (antisipasi), keluar halus (settle).
export const poseWeight = (t: number, t0: number, t1: number): number => {
  if (t < t0 || t > t1) return 0;
  const inW = easeOutBack(span(t, t0, t0 + 0.45));
  const outW = 1 - smoother(span(t, t1 - 0.4, t1));
  return clamp(Math.min(inW, 1.12) * outW, 0, 1.12);
};

export interface Shot {
  t0: number;
  t1: number;
  fov: number;
  cam0: [number, number, number];
  cam1: [number, number, number];
  look0: [number, number, number];
  look1: [number, number, number];
}
// Posisi kamera + FOV persis tabel view terkunci; cam1/look1 = gerak kamera
// yang direncanakan di tabel (push-in, tracking, orbit kecil, pull-back).
export const SHOTS: Shot[] = [
  {t0: 0, t1: 3, fov: 50, cam0: [1.7, 4.3, 15.8], cam1: [1.45, 4.05, 14.1], look0: [-0.1, 1.58, -3.2], look1: [0.3, 1.55, -3.0]},
  {t0: 3, t1: 6, fov: 40, cam0: [1.9, 2.4, 10.9], cam1: [1.3, 2.4, 10.55], look0: [-0.2, 1.8, 4.0], look1: [-0.35, 1.78, 3.55]},
  {t0: 6, t1: 8.5, fov: 38, cam0: [1.35, 2.35, 9.9], cam1: [1.08, 2.32, 9.15], look0: [-0.18, 1.92, 4.2], look1: [-0.28, 1.95, 4.25]},
  {t0: 8.5, t1: 11.5, fov: 44, cam0: [4.5, 1.8, 5.1], cam1: [4.05, 1.6, 3.35], look0: [0, 1.7, 0.8], look1: [0, 1.05, 0.15]},
  {t0: 11.5, t1: 15, fov: 44, cam0: [-0.7, 3.45, 10.6], cam1: [0.4, 3.5, 10.15], look0: [1.7, 1.55, -2.0], look1: [2.35, 1.62, -2.4]},
  {t0: 15, t1: 17.5, fov: 48, cam0: [9.4, 3.6, 0.5], cam1: [9.15, 3.35, -0.95], look0: [-0.3, 1.82, 0], look1: [-0.3, 1.75, -0.2]},
  {t0: 17.5, t1: 20, fov: 50, cam0: [-2.4, 4.2, 15.4], cam1: [-2.75, 4.6, 16.7], look0: [0.35, 1.52, -2.8], look1: [0.35, 1.5, -2.8]},
];
export const shotAt = (t: number): number => {
  for (let i = SHOTS.length - 1; i >= 0; i--) if (t >= SHOTS[i].t0) return i;
  return 0;
};

// Caption maks 4 kata, putih outline tanpa kotak hitam, ganti tiap beat.
export const CAPTIONS: [number, number, string][] = [
  [0.25, 2.9, 'PAPAN DATAR'],
  [3.2, 4.9, 'PELAN-PELAN YA'],
  [5.0, 6.0, 'AWAS RETAK!'],
  [6.1, 8.4, 'BERHENTI! AWAS!'],
  [8.6, 9.35, 'RETAK...'],
  [9.45, 10.3, 'PATAH!'],
  [10.4, 11.4, 'ANAK BASAH!'],
  [11.6, 12.9, 'SINYAL DULU!'],
  [13.0, 14.9, 'BANGUN MELENGKUNG'],
  [15.2, 16.1, 'BEBAN TURUN'],
  [16.2, 17.4, 'BEBAN MENYEBAR'],
  [17.6, 18.8, 'NAIK LAGI'],
  [18.9, 20.0, 'KOKOH!'],
];
export const captionAt = (t: number): {text: string; pop: number} | null => {
  for (const [t0, t1, text] of CAPTIONS) {
    if (t >= t0 && t <= t1) return {text, pop: easeOutBack(span(t, t0, t0 + 0.22))};
  }
  return null;
};
