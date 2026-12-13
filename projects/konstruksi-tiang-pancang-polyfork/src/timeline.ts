// Timeline tiang pancang di dunia Polyfork terkunci. Timing shot mengikuti VO
// Achird (timestamp kata-per-kata faster-whisper, src/words.json):
// hook 0-4.31 | konteks 4.31-12.17 | pembanding 12.17-19.19 |
// mekanisme 19.19-34.83 | jawaban 34.83-39.93 | pengaman 39.93-46.11 |
// penutup 46.11-53. Camera = 7 view terkunci Polyfork (posisi/FOV sama).
export const FPS = 30;
export const DURATION_SEC = 53;
export const TOTAL_FRAMES = FPS * DURATION_SEC;
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const span = (t: number, t0: number, t1: number) => clamp((t - t0) / Math.max(1e-5, t1 - t0), 0, 1);
export const smoother = (x: number) => { const u = clamp(x); return u*u*u*(u*(6*u-15)+10); };
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
export const easeIn = (x: number) => Math.pow(clamp(x), 2.2);
export const easeOutBack = (x: number) => { const u=clamp(x); const c=1.9; return 1+(c+1)*Math.pow(u-1,3)+c*Math.pow(u-1,2); };
export const track = (t: number, keys: [number, number][]): number => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return mix(keys[i-1][1], keys[i][1], smoother(span(t, keys[i-1][0], keys[i][0])));
  return keys[keys.length-1][1];
};
export const poseWeight = (t: number, t0: number, t1: number): number => {
  if (t < t0 || t > t1) return 0;
  return clamp(Math.min(easeOutBack(span(t,t0,t0+0.45)),1.12) * (1-smoother(span(t,t1-0.4,t1))), 0, 1.12);
};
export interface Shot { t0:number;t1:number;fov:number;fg:number;cam0:[number,number,number];cam1:[number,number,number];look0:[number,number,number];look1:[number,number,number]; }
export const SHOTS: Shot[] = [
  {t0:0,t1:4.31,fov:50,fg:0,cam0:[1.7,4.3,15.8],cam1:[1.45,4.05,14.1],look0:[1.2,1.7,-3.2],look1:[1.6,1.7,-3.4]},
  {t0:4.31,t1:12.17,fov:40,fg:1,cam0:[0.9,2.5,11.2],cam1:[0.7,2.45,10.7],look0:[1.6,1.7,-0.5],look1:[2.2,1.7,-1.5]},
  {t0:12.17,t1:19.19,fov:38,fg:2,cam0:[0.9,2.4,10.4],cam1:[0.8,2.35,9.9],look0:[1.7,1.75,-0.5],look1:[2.3,1.75,-1.6]},
  {t0:19.19,t1:29.11,fov:44,fg:4,cam0:[-0.7,3.45,10.6],cam1:[0.4,3.5,10.15],look0:[3.4,1.6,-2.4],look1:[4.2,1.7,-3.0]},
  {t0:29.11,t1:34.83,fov:48,fg:4,cam0:[6.2,2.9,6.8],cam1:[6.3,2.7,6.0],look0:[6.4,1.9,-3.8],look1:[6.4,1.85,-3.8]},
  {t0:34.83,t1:39.93,fov:44,fg:3,cam0:[2.6,1.9,5.2],cam1:[3.0,1.8,4.4],look0:[5.6,2.1,-3.7],look1:[6.0,2.3,-3.8]},
  {t0:39.93,t1:46.11,fov:48,fg:4,cam0:[6.2,3.0,6.8],cam1:[6.3,2.85,6.0],look0:[6.4,2.0,-3.8],look1:[6.4,2.05,-3.8]},
  {t0:46.11,t1:53,fov:50,fg:6,cam0:[-2.4,4.2,15.4],cam1:[-2.75,4.6,16.7],look0:[1.4,1.8,-3.0],look1:[1.4,1.8,-3.0]},
];
export const shotAt = (t:number):number => { for (let i=SHOTS.length-1;i>=0;i--) if (t>=SHOTS[i].t0) return i; return 0; };
