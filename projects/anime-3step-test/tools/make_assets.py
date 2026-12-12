"""Bedah 3 gambar babak anime jadi lapisan cutout + background inpaint,
lalu sematkan base64 teroptimasi ke src/assets.ts.

Babak 1: lengan+bucket ekskavator cutout (berputar menggali), bg ditambal.
Babak 2: gambar utuh (gerak aliran beton + isi bekisting digambar di kode).
Babak 3: panel bekisting + kait cutout (turun diangkat crane), bg ditambal.
Koordinat dalam ruang sumber 756x1344.
"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, base64, io, os

ROOT = os.path.expanduser('~/workspace')
OUT = os.path.join(ROOT, 'github-video-render/projects/anime-3step-test/src/assets.ts')
os.makedirs('/tmp/anime3', exist_ok=True)


def clone_fill(src, mask, dx):
    # tambal dengan kloning tekstur dari offset horizontal (pagar/langit/kolom berulang)
    a=np.array(src).astype(np.float32); sh=np.roll(a,dx,axis=1)
    alpha=np.array(mask.filter(ImageFilter.GaussianBlur(2))).astype(np.float32)[...,None]/255
    out=a*(1-alpha)+sh*alpha
    return Image.fromarray(np.clip(out,0,255).astype(np.uint8))


def inpaint(src, mask, box, iters=2200):
    arr = np.array(src.crop(box)).astype(np.float32)
    m = np.array(mask.crop(box)) > 0
    for y in range(arr.shape[0]):
        row = arr[y]; ok = ~m[y]
        if ok.any():
            row[m[y]] = row[ok].mean(0)
    for _ in range(iters):
        avg = (np.roll(arr, 1, 0) + np.roll(arr, -1, 0) +
               np.roll(arr, 1, 1) + np.roll(arr, -1, 1)) / 4
        arr[m] = avg[m]
    bg = src.copy()
    bg.paste(Image.fromarray(arr.astype(np.uint8)), box[:2])
    rng = np.random.default_rng(7)
    a = np.array(bg).astype(np.int16); mm = np.array(mask) > 0
    noise = rng.normal(0, 1.1, a.shape[:2])[..., None]
    a[mm] = np.clip(a[mm] + noise[mm], 0, 255)
    return Image.fromarray(a.astype(np.uint8))


def cutout(src, poly, box, extra=None):
    crop = src.crop(box).convert('RGBA')
    cm = Image.new('L', crop.size, 0); cd = ImageDraw.Draw(cm)
    ox, oy = box[0], box[1]
    cd.polygon([(x - ox, y - oy) for x, y in poly], fill=255)
    if extra:
        extra(cd, ox, oy)
    cm = cm.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    crop.putalpha(cm)
    return crop


def b64_jpeg(im, width=576, q=62):
    h = round(im.height * width / im.width)
    buf = io.BytesIO()
    im.resize((width, h), Image.LANCZOS).save(buf, 'JPEG', quality=q)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode(), len(buf.getvalue())


def b64_png(im):
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=82, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode(), len(buf.getvalue())


# ---------- Babak 1: lengan ekskavator ----------
s1 = Image.open(f'{ROOT}/your_files/anime-langkah1-tanah-kosong.jpg').convert('RGB')
ARM = [(615, 498), (580, 472), (542, 462), (524, 478), (518, 540),
       (512, 592), (482, 612), (496, 640), (530, 642), (550, 620),
       (536, 586), (546, 524), (556, 508), (590, 532), (614, 540)]
mask = Image.new('L', s1.size, 0)
ImageDraw.Draw(mask).polygon(ARM, fill=255)
mask = mask.filter(ImageFilter.MaxFilter(5))
bg1 = clone_fill(s1, mask, 180)
arm = cutout(s1, ARM, (470, 455, 620, 650))
bg1.save('/tmp/anime3/bg1.jpg', quality=90); arm.save('/tmp/anime3/arm.png')

# ---------- Babak 2: utuh ----------
s2 = Image.open(f'{ROOT}/your_files/anime-langkah2-fondasi.jpg').convert('RGB')

# ---------- Babak 3: panel bekisting + kait ----------
s3 = Image.open(f'{ROOT}/your_files/anime-langkah3-kolom-naik.jpg').convert('RGB')
PANEL = [(442, 648), (498, 640), (508, 652), (502, 792), (492, 802),
         (440, 798), (432, 788), (436, 660)]
mask3 = Image.new('L', s3.size, 0); d3 = ImageDraw.Draw(mask3)
d3.polygon(PANEL, fill=255)
d3.line([(478, 448), (472, 568)], fill=255, width=7)   # kabel crane
d3.line([(486, 448), (478, 568)], fill=255, width=7)
d3.ellipse([458, 566, 486, 602], fill=255)              # kait
for a, b in [((472, 600), (448, 646)), ((472, 600), (496, 642))]:  # sling
    d3.line([a, b], fill=255, width=5)
d3.line([(440, 742), (408, 806)], fill=255, width=4)    # tagline kiri
d3.line([(504, 738), (534, 798)], fill=255, width=4)    # tagline kanan
mask3 = mask3.filter(ImageFilter.MaxFilter(5))
bg3 = clone_fill(s3, mask3, 150)


def hook_extra(cd, ox, oy):
    cd.polygon([(464-ox,570-oy),(480-ox,574-oy),(483-ox,592-oy),(472-ox,603-oy),(461-ox,594-oy)], fill=255)
    cd.line([(470 - ox, 598 - oy), (448 - ox, 646 - oy)], fill=255, width=3)
    cd.line([(474 - ox, 598 - oy), (496 - ox, 642 - oy)], fill=255, width=3)


panel = cutout(s3, PANEL, (428, 562, 514, 806), extra=hook_extra)
bg3.save('/tmp/anime3/bg3.jpg', quality=90); panel.save('/tmp/anime3/panel.png')

assets = {}
for name, im, fn in [('BG1', bg1, b64_jpeg), ('ARM', arm, b64_png),
                     ('BG2', s2, b64_jpeg), ('BG3', bg3, b64_jpeg),
                     ('PANEL', panel, b64_png)]:
    uri, size = fn(im)
    assets[name] = uri
    print(name, size, 'bytes, base64', len(uri))

with open(OUT, 'w') as f:
    f.write('// Aset 3 babak anime disematkan base64 (push konektor GitHub hanya teks UTF-8).\n')
    f.write('// BG1: tanah kosong, lengan ekskavator dihapus+inpaint. ARM: cutout lengan+bucket.\n')
    f.write('// BG2: fondasi utuh. BG3: kolom, panel/kait/kabel dihapus+inpaint. PANEL: cutout panel+kait.\n')
    for k, v in assets.items():
        f.write(f'export const {k}_IMAGE = "{v}";\n')
print('assets.ts', os.path.getsize(OUT))
