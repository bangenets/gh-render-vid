// Timeline test shot 10 detik 9:16. Tanpa VO, jadi tidak ada words.json;
// STYLE2_WORDS kosong membuat speechOpen() diam (mulut tidak lip-sync).
export const FPS = 30;
export const DURATION_SEC = 20;
export const TOTAL_FRAMES = FPS * DURATION_SEC; // 600
export const STYLE2_WORDS: [number, number, number][] = [];

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const spanProgress = (t: number, t0: number, t1: number) =>
  clamp((t - t0) / Math.max(1e-5, t1 - t0), 0, 1);
export const smoother = (x: number) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (6 * u - 15) + 10);
};
