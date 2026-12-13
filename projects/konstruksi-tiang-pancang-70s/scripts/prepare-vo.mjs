// VO Indonesia (Gemini Achird) disematkan base64 teks (vo.b64) karena push
// konektor GitHub hanya menerima file teks; di sini didekode ke public/vo.mp3.
// Aset GLB Polyfork diunduh dari CDN resmi, tidak disimpan di repo.
import {mkdir, readFile, stat, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const b64 = await readFile(join(root, 'vo.b64'), 'utf8');
await mkdir(join(root, 'public'), {recursive: true});
await writeFile(join(root, 'public', 'vo.mp3'), Buffer.from(b64.replace(/\s/g, ''), 'base64'));
console.log('vo.mp3 didekode dari vo.b64');

const ASSET_IDS = [
  'site-manager-d60b95', 'construction-worker-c1ad8c', 'tracked-excavator-8ebd3c',
  'site-traffic-cone-d3ce94', 'scaffold-bay-4e051b', 'cement-mixer-on-a-8fb979',
];
const outDir = join(root, 'public', 'assets');
await mkdir(outDir, {recursive: true});
for (const id of ASSET_IDS) {
  const dest = join(outDir, `${id}.glb`);
  try { if ((await stat(dest)).size > 0) { console.log(`skip ${id}`); continue; } } catch {}
  const url = `https://polyfork.dev/cdn/${id}.glb`;
  let ok = false;
  for (let a = 1; a <= 3 && !ok; a++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length) throw new Error('file kosong');
      await writeFile(dest, buf);
      console.log(`unduh ${id}.glb (${buf.length} byte)`);
      ok = true;
    } catch (e) { console.warn(`gagal ${id} percobaan ${a}: ${e.message}`); }
  }
  if (!ok) { console.error(`GAGAL total ${url}`); process.exit(1); }
}
console.log('prepare-vo selesai.');
