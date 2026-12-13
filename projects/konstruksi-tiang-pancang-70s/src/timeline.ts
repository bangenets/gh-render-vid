// Struktur alur skill konstruksi-explainer-video:
// hook 0-4 -> konteks 4-12 -> pembanding 12-20 -> mekanisme 20-48
// -> jawaban 48-55 -> pengaman 55-63 -> penutup 63-70.
// Satu kalimat = satu shot, tiap shot satu tugas cerita.

export const FPS = 30;
export const DURATION = 70;
export const TOTAL_FRAMES = FPS * DURATION;

export interface Shot {
  start: number;
  end: number;
  caption: string;
  keyword: string;
  label?: string;
  labelPos?: {left: number; top: number};
  tag: 'ILUSTRASI' | 'DIPERCEPAT';
  source?: string;
  // kamera: posisi dan target awal -> akhir shot
  camFrom: [number, number, number];
  camTo: [number, number, number];
  tgtFrom: [number, number, number];
  tgtTo: [number, number, number];
}

export const SHOTS: Shot[] = [
  {start: 0, end: 4, caption: 'Tanahnya lembek kayak bubur. Kok gedung 50 lantai nggak ambles?', keyword: 'nggak ambles',
   tag: 'ILUSTRASI', camFrom: [10, 16, 58], camTo: [7, 14, 50], tgtFrom: [0, 13, 0], tgtTo: [0, 12, 0]},
  {start: 4, end: 8, caption: 'Di Jakarta, lapisan atasnya endapan aluvial muda yang lunak.', keyword: 'aluvial muda',
   label: 'endapan aluvial lunak', labelPos: {left: 90, top: 980}, tag: 'ILUSTRASI',
   camFrom: [7, 14, 50], camTo: [6, 2, 46], tgtFrom: [0, 12, 0], tgtTo: [0, -6, 0]},
  {start: 8, end: 12, caption: 'Di beberapa titik, tanah turun rata-rata sekitar 5 cm per tahun.', keyword: '5 cm per tahun',
   label: '±5 cm/tahun', labelPos: {left: 640, top: 760}, tag: 'DIPERCEPAT',
   source: 'Sumber: Badan Geologi, Kementerian ESDM',
   camFrom: [6, 2, 46], camTo: [9, 0, 38], tgtFrom: [0, -6, 0], tgtTo: [2, -5, 0]},
  {start: 12, end: 16, caption: 'Kalau fondasinya dangkal, beban menekan tanah lunak itu.', keyword: 'fondasinya dangkal',
   label: 'fondasi dangkal', labelPos: {left: 110, top: 900}, tag: 'ILUSTRASI',
   camFrom: [9, 0, 38], camTo: [5, 4, 36], tgtFrom: [2, -5, 0], tgtTo: [0, -2, 0]},
  {start: 16, end: 20, caption: 'Tanah memampat tidak rata, gedung bisa miring dan retak.', keyword: 'miring dan retak',
   label: 'penurunan tidak rata', labelPos: {left: 90, top: 1080}, tag: 'ILUSTRASI',
   camFrom: [5, 4, 36], camTo: [-8, 8, 44], tgtFrom: [0, -2, 0], tgtTo: [0, 6, 0]},
  {start: 20, end: 25, caption: 'Karena itu, insinyur mengebor tanah dulu sampai lapisan keras.', keyword: 'mengebor tanah',
   label: 'penyelidikan tanah', labelPos: {left: 560, top: 820}, tag: 'DIPERCEPAT',
   camFrom: [-8, 8, 44], camTo: [8, -2, 42], tgtFrom: [0, 6, 0], tgtTo: [3, -9, 0]},
  {start: 25, end: 31, caption: 'Lalu tiang pancang panjang ditanam menembus lapisan lembek.', keyword: 'tiang pancang',
   label: 'tiang pancang', labelPos: {left: 620, top: 900}, tag: 'DIPERCEPAT',
   camFrom: [8, -2, 42], camTo: [6, -8, 44], tgtFrom: [3, -9, 0], tgtTo: [0, -12, 0]},
  {start: 31, end: 37, caption: 'Ujung tiang berhenti di lapisan yang jauh lebih keras.', keyword: 'lebih keras',
   label: 'lapisan keras', labelPos: {left: 600, top: 1120}, tag: 'ILUSTRASI',
   camFrom: [6, -8, 44], camTo: [4, -16, 34], tgtFrom: [0, -12, 0], tgtTo: [0, -23, 0]},
  {start: 37, end: 43, caption: 'Beban gedung mengalir turun lewat tiang-tiang itu.', keyword: 'Beban gedung',
   label: 'beban', labelPos: {left: 130, top: 760}, tag: 'ILUSTRASI',
   camFrom: [4, -16, 34], camTo: [6, -6, 46], tgtFrom: [0, -23, 0], tgtTo: [0, -11, 0]},
  {start: 43, end: 48, caption: 'Gesekan tanah di sepanjang tiang ikut menahan beban.', keyword: 'Gesekan tanah',
   label: 'gesekan selimut tiang', labelPos: {left: 520, top: 980}, tag: 'ILUSTRASI',
   camFrom: [6, -6, 46], camTo: [5, -10, 36], tgtFrom: [0, -11, 0], tgtTo: [0, -13, 0]},
  {start: 48, end: 52, caption: 'Jadi gedungnya tidak bertumpu pada tanah lembek.', keyword: 'tidak bertumpu',
   label: 'bukan di tanah lembek', labelPos: {left: 90, top: 860}, tag: 'ILUSTRASI',
   camFrom: [5, -10, 36], camTo: [8, -4, 54], tgtFrom: [0, -13, 0], tgtTo: [0, -8, 0]},
  {start: 52, end: 55, caption: 'Ia bertumpu jauh di bawah, pada lapisan keras.', keyword: 'lapisan keras',
   label: 'tumpuan di lapisan keras', labelPos: {left: 480, top: 1160}, tag: 'ILUSTRASI',
   camFrom: [8, -4, 54], camTo: [7, -8, 48], tgtFrom: [0, -8, 0], tgtTo: [0, -14, 0]},
  {start: 55, end: 59, caption: 'Sebelum dipakai, tiang diuji beban sungguhan.', keyword: 'diuji beban',
   label: 'uji beban', labelPos: {left: 620, top: 780}, tag: 'DIPERCEPAT',
   camFrom: [7, -8, 48], camTo: [10, 7, 40], tgtFrom: [0, -14, 0], tgtTo: [5, 1, 0]},
  {start: 59, end: 63, caption: 'Standar SNI mewajibkan uji pembebanan untuk fondasi tiang.', keyword: 'SNI',
   tag: 'ILUSTRASI', source: 'SNI 8460:2017 — Persyaratan Perancangan Geoteknik',
   camFrom: [10, 4, 38], camTo: [9, 3, 40], tgtFrom: [6, -2, 0], tgtTo: [5, -2, 0]},
  {start: 63, end: 67, caption: 'Yang terlihat cuma gedungnya. Kuncinya tersembunyi di bawah.', keyword: 'tersembunyi di bawah',
   tag: 'ILUSTRASI', camFrom: [9, 3, 40], camTo: [8, 14, 56], tgtFrom: [5, -2, 0], tgtTo: [0, 12, 0]},
  {start: 67, end: 70, caption: 'Tanah lembek di atas, tumpuan keras di bawah.', keyword: 'tumpuan keras',
   tag: 'ILUSTRASI', camFrom: [8, 14, 56], camTo: [10, 6, 82], tgtFrom: [0, 12, 0], tgtTo: [0, 1, 0]},
];

export function shotAt(t: number): {shot: Shot; index: number; p: number} {
  const i = SHOTS.findIndex((s) => t >= s.start && t < s.end);
  const index = i === -1 ? SHOTS.length - 1 : i;
  const shot = SHOTS[index];
  const p = Math.min(1, Math.max(0, (t - shot.start) / (shot.end - shot.start)));
  return {shot, index, p};
}

export const ease = (p: number) => p * p * (3 - 2 * p);
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
// progres halus di rentang waktu [a,b]
export const seg = (t: number, a: number, b: number) => ease(clamp01((t - a) / (b - a)));
