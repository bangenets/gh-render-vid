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
