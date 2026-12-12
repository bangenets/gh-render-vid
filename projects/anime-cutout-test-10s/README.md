# Anime cutout-rig test shot (10s, 9:16)

Versi bergerak dari `anime-construction-test-10s`: gambar anime Flow yang sama
(`flow-style-4-anime.jpg`, 756x1344, pilihan Hendra) dibedah jadi lapisan
cutout supaya subjeknya bergerak, bukan hanya kamera.

- Background: balok + kait + kabel + sling + tagline dihapus dari gambar,
  lubangnya ditambal inpaint difusi (iterasi Laplace) + grain tipis.
- Lapisan balok: cutout transparan balok baja + kait + sling (polygon mask,
  tepi di-feather), berayun pendulum teredam mengelilingi kait lalu turun
  perlahan 40px sumber ke arah gedung dan berhenti halus.
- Kabel utama troli->kait dan tagline balok->tangan pekerja digambar ulang
  di kode (SVG), jadi panjang/posisinya selalu mengikuti balok.
- Kamera push-in jauh lebih pelan dari versi diam; teks 3 babak sama.
- Tidak digerakkan: lengan pekerja (segmentasi terlalu kecil, rawan cacat),
  awan (menyatu dengan langit hasil inpaint), truk/roda (diam memang benar).
- Aset disematkan base64 di `src/assets.ts` (background JPEG q72 124KB +
  balok PNG transparan 44KB) karena push konektor GitHub hanya menerima
  file teks UTF-8. Script pembuat aset: `tools/make_assets.py`.
- Deviasi: gambar 756x1344 di-upscale ke 1080x1920; render hanya di
  GitHub Actions, VM hanya still QC.
