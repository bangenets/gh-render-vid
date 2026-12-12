# Anime 3-step construction test

15 detik, 1080x1920, 30fps. Tiga babak anime (gambar Flow gaya 4 Anime,
maskot teknisi berkacamata + rompi oranye) yang strukturnya bergerak:

1. Tanah kosong — garis batas lahan tergambar, bendera patok muncul,
   lengan ekskavator cutout berputar menggali.
2. Fondasi — aliran beton dari chute mixer, permukaan beton di dalam
   bekisting naik, sapuan cahaya di tulangan kolom.
3. Kolom naik — panel bekisting cutout turun diangkat crane (kabel,
   sling, tagline digambar ulang mengikuti panel), ayunan teredam.

Aset disematkan base64 di `src/assets.ts` (push konektor GitHub hanya
file teks UTF-8); dibuat oleh `tools/make_assets.py` dari
`~/workspace/your_files/anime-langkah{1,2,3}-*.jpg` (756x1344, di-upscale
ke 1080x1920). Background babak 1 & 3 ditambal kloning tekstur setelah
elemen bergeraknya dipotong jadi lapisan transparan.

Render hanya di GitHub Actions (repo bangenets/gh-render-vid);
di VM hanya still QC.

## v2 — mandor presenter + VO (revisi masukan Hendra)

Mandor dibedah 3 lapisan per babak (badan/kepala/lengan menunjuk, pivot
leher + bahu; `tools/mandor_poly.py`), background bekas maskot diisi
tekstur tanah asli. Gerak menjelaskan amplitudo besar: gestur lengan
menyapu + mengetuk, kepala menoleh/angguk, badan condong/bernapas,
mulut buka-tutup mengikuti envelope VO, kedip berkala. Kamera tiap
babak membuka dekat ke mandor lalu melebar ke struktur.

VO Bahasa Indonesia via switch `local-vo-indonesia` — mesin yang bunyi:
**Gemini Achird** (21 dtk mentah, jeda panjang dipotong + atempo 1,35
jadi 15 dtk, -14,9 LUFS, TP -1,0). Naskah: "Lihat ya. Kita mulai dari
tanah kosong, lahannya ditandai dulu. Kedua, fondasinya dicor yang
kuat. Baru setelah itu, kolom pertama naik. Begini urutan bangun
gedung yang benar." Audio + envelope disematkan base64 di assets.ts
(sumber: `tools/vo-mandor.mp3`, `tools/vo-envelope.json`).
