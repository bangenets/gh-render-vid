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

console.log('prepare-vo selesai.');
