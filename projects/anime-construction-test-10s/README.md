# Anime Construction Test Shot (10s, 9:16)

Test shot jalur anime untuk dibandingkan dengan test lineless-3d-video:
satu gambar diam dianimasikan 2.5D (push-in kamera, parallax lapisan
blur, cahaya senja, burung + debu overlay, grain + vignette) lalu
dirender Remotion di GitHub Actions. Crane di gambar TIDAK bergerak;
yang bergerak kamera, lapisan, dan grafis.

- Format: 1080x1920, 30fps, 300 frame (10 detik).
- Sumber gambar: hasil generate Google Flow gaya 4 Anime pilihan Hendra
  (12 Des 2026), file asli `flow-style-4-anime.jpg` 756x1344 —
  di-upscale ke 1080x1920 oleh komposisi (deviasi ketajaman dicatat).
- Gambar disematkan sebagai base64 di `src/animeImage.ts` karena push
  konektor GitHub hanya menerima file teks UTF-8; salinan JPG juga ada
  di `public/anime-construction.jpg` untuk referensi lokal.
- Render hanya di GitHub Actions (`npm run render` menulis
  `out/video.mp4`); di VM hanya still QC.
