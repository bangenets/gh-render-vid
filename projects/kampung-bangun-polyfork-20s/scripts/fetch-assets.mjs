// Unduh GLB Polyfork yang dipakai scene dari CDN resmi ke public/assets/.
// GLB mentah tidak disimpan di repo (lihat .gitignore + CREDITS.md).
// Skip bila file sudah ada dan ukuran > 0.
import {mkdir, stat, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

// Daftar persis aset dunia + karakter yang dipakai src/world.ts.
export const ASSET_IDS = [
  // dunia
  'wooden-bridge-9d2308',
  'thatched-cottage-0e63f5',
  'stilted-granary-3e7d7d',
  'two-story-house-40f6dc',
  'water-mill-b31972',
  'market-stall-94937d',
  'village-well-f8e361',
  'clothes-line-ee47e4',
  'lake-rowing-skiff-4916e7',
  'lily-pads-b0c5d0',
  'reed-bed-bbbefb',
  'tracked-excavator-8ebd3c',
  'scaffold-bay-4e051b',
  'spoil-heap-9aaa11',
  'material-pallet-6af263',
  'cement-mixer-on-a-8fb979',
  'rebar-assembly-889031',
  'site-traffic-cone-d3ce94',
  'wooden-fence-3d8ee7',
  'wooden-crate-b9c96a',
  'barrel-aadc94',
  'flower-bed-708e73',
  'village-chicken-9ba715',
  'oak-tree-50ee7c',
  'broadleaf-oak-997c22',
  'orchard-apple-tree-b21f85',
  'apple-tree-ef0ba0',
  'bush-8bb596',
  'round-bush-cd2ac0',
  'fern-plant-1559b8',
  'grass-tuft-5ccff0',
  'wildflower-68d3a1',
  // karakter
  'site-manager-d60b95',
  'neighborhood-child-8cc5ac',
  'townswoman-5aa87f',
  'construction-worker-c1ad8c',
];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'assets');
await mkdir(outDir, {recursive: true});

let downloaded = 0;
let skipped = 0;
for (const id of ASSET_IDS) {
  const dest = join(outDir, `${id}.glb`);
  try {
    const st = await stat(dest);
    if (st.size > 0) {
      skipped++;
      continue;
    }
  } catch {
    // belum ada, unduh di bawah
  }
  const url = `https://polyfork.dev/cdn/${id}.glb`;
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) throw new Error('file kosong');
      await writeFile(dest, buf);
      downloaded++;
      console.log(`unduh ${id}.glb (${buf.length} byte)`);
      lastErr = null;
      break;
    } catch (e) {
      lastErr = e;
      console.warn(`gagal ${id} percobaan ${attempt}: ${e.message}`);
    }
  }
  if (lastErr) {
    console.error(`GAGAL total mengunduh ${url}: ${lastErr.message}`);
    process.exit(1);
  }
}
console.log(`fetch-assets selesai: ${downloaded} diunduh, ${skipped} sudah ada, total ${ASSET_IDS.length}.`);
