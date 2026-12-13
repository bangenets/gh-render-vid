# Kampung Bangun — Jembatan Lengkung v2 (20 detik, anti-slop)

Buat ulang v1 yang ditolak ("masih terlihat ai slop") mengikuti
`standar-anti-slop-referensi.md`: 6 shot berbeda (close tepi sungai,
low close papan+kaki, diagram cutaway panah beban, medium bangun,
tracking rendah menyeberang, wide payoff singkat), tokoh besar di
frame, caption maks 4 kata tanpa kotak hitam, label menempel benda,
foreground daun/batang, tekstur prosedural, palet terbatas.

Cerita sama: anak mau menyeberang, papan datar menekuk/retak/patah
(anak tercebur dangkal, aman), bukti beban di tengah vs lengkung ke
tumpuan, bangun jembatan lengkung, anak menyeberang + lompat kokoh,
keluarga senyum. Konsep orisinal.

Render: GitHub Actions (antrean render-queue.json), output out/video.mp4.
Rig lineless dari hideaway007/lineless-3d-video (MIT, lihat
LICENSE-lineless-3d-video). Properti prosedural sendiri (tanpa aset
eksternal) supaya render offline dan ringan.
