// Unduh GLB Polyfork dari CDN resmi saat render. GLB mentah tidak disimpan di repo.
import {mkdir, stat, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
export const ASSET_IDS = [
  "apple-tree-ef0ba0",
  "barrel-aadc94",
  "broadleaf-oak-997c22",
  "bush-8bb596",
  "cement-mixer-on-a-8fb979",
  "clothes-line-ee47e4",
  "construction-worker-c1ad8c",
  "fern-plant-1559b8",
  "fisherman-in-waders-6dc25e",
  "flower-bed-708e73",
  "grass-tuft-5ccff0",
  "groundworker-083f5c",
  "lake-rowing-skiff-4916e7",
  "lily-pads-b0c5d0",
  "market-stall-94937d",
  "material-pallet-6af263",
  "oak-tree-50ee7c",
  "orchard-apple-tree-b21f85",
  "rebar-assembly-889031",
  "reed-bed-bbbefb",
  "round-bush-cd2ac0",
  "scaffold-bay-4e051b",
  "site-manager-d60b95",
  "site-traffic-cone-d3ce94",
  "spoil-heap-9aaa11",
  "stilted-granary-3e7d7d",
  "thatched-cottage-0e63f5",
  "townswoman-5aa87f",
  "tracked-excavator-8ebd3c",
  "two-story-house-40f6dc",
  "village-chicken-9ba715",
  "village-child-bef09e",
  "village-well-f8e361",
  "water-mill-b31972",
  "wildflower-68d3a1",
  "wooden-bridge-9d2308",
  "wooden-crate-b9c96a",
  "wooden-fence-3d8ee7"
];
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'assets');
await mkdir(outDir, {recursive: true});
let downloaded = 0, skipped = 0;
for (const id of ASSET_IDS) {
  const dest = join(outDir, `${id}.glb`);
  try { const st = await stat(dest); if (st.size > 0) { skipped++; continue; } } catch {}
  const url = `https://polyfork.dev/cdn/${id}.glb`;
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) throw new Error('file kosong');
      await writeFile(dest, buf); downloaded++; lastErr = null; break;
    } catch (e) { lastErr = e; console.warn(`gagal ${id} percobaan ${attempt}: ${e.message}`); }
  }
  if (lastErr) { console.error(`GAGAL total ${url}: ${lastErr.message}`); process.exit(1); }
}
console.log(`fetch-assets selesai: ${downloaded} diunduh, ${skipped} sudah ada, total ${ASSET_IDS.length}.`);
