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

# ---------- Mandor presenter: badan/kepala/lengan per babak ----------
# Maskot dibedah 3 lapisan (pivot leher + bahu), background ditambal inpaint
# difusi di bekas maskot (mask diperbesar supaya tidak ada sisa bayangan tangan).
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mandor_poly import SCENES as MANDOR


def mask_of(size, poly, grow=0):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    if grow > 0:
        m = m.filter(ImageFilter.MaxFilter(grow * 2 + 1))
    if grow < 0:
        m = m.filter(ImageFilter.MinFilter(-grow * 2 + 1))
    return m


def layer_of(src, poly):
    m = mask_of(src.size, poly, -1).filter(ImageFilter.GaussianBlur(0.8))
    im = src.convert('RGBA')
    im.putalpha(m)
    return im


def bbox(poly, pad=8):
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
    return (max(0, min(xs) - pad), max(0, min(ys) - pad),
            min(756, max(xs) + pad), min(1344, max(ys) + pad))


def mandor_layers(i, src, bg):
    c = MANDOR[i]
    union = np.maximum(np.array(mask_of(src.size, c['full'], 6)),
                       np.array(mask_of(src.size, c['arm'], 9)))
    union = np.maximum(union, np.array(mask_of(src.size, c['head'], 6)))
    # Isi bekas maskot dengan tekstur tanah asli (tile mirror), bukan blur difusi
    # yang meninggalkan smudge berbentuk lengan.
    patch_box = {1: (480, 760, 680, 900), 2: (480, 1080, 680, 1230), 3: (380, 1020, 560, 1150)}[i]
    patch = np.array(src.crop(patch_box)).astype(np.float32)
    ph, pw = patch.shape[:2]
    yy, xx = np.mgrid[0:1344, 0:756]
    mx = np.where((xx // pw) % 2 == 0, xx % pw, pw - 1 - (xx % pw))
    my = np.where((yy // ph) % 2 == 0, yy % ph, ph - 1 - (yy % ph))
    tex = patch[my, mx]
    alpha = np.array(Image.fromarray(union.astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(2))).astype(np.float32)[..., None] / 255
    arr = np.array(bg).astype(np.float32)
    bg = Image.fromarray(np.clip(arr * (1 - alpha) + tex * alpha, 0, 255).astype(np.uint8))
    sx, sy = c['shoulder']; nx, ny = c['neck']
    arm_sub = [(sx + (x - sx) * 0.92, sy + (y - sy) * 0.92) for x, y in c['arm']]
    bm = np.array(mask_of(src.size, c['full'], -1)).astype(np.int16)
    hm = np.array(mask_of(src.size, c['head'], 1)).astype(np.int16)
    am = np.array(mask_of(src.size, arm_sub, 0)).astype(np.int16)
    body_mask = Image.fromarray(np.clip(bm - hm - am, 0, 255).astype(np.uint8))
    stub = Image.new('L', src.size, 0)
    ImageDraw.Draw(stub).polygon(
        [(nx - 14, ny + 16), (nx - 10, ny - 24), (nx + 14, ny - 24), (nx + 18, ny + 18)], fill=255)
    body_src = src.copy()
    ImageDraw.Draw(body_src).polygon(
        [(nx - 14, ny + 16), (nx - 10, ny - 24), (nx + 14, ny - 24), (nx + 18, ny + 18)],
        fill=tuple(int(v * 0.72) for v in c['skin']))
    body_mask = Image.fromarray(
        np.maximum(np.array(body_mask), np.array(stub)).astype(np.uint8)
    ).filter(ImageFilter.GaussianBlur(0.8))
    body = body_src.convert('RGBA'); body.putalpha(body_mask)
    out = {}
    for part, im, poly in [('BODY', body, c['full']), ('HEAD', layer_of(src, c['head']), c['head']),
                           ('ARM', layer_of(src, c['arm']), c['arm'])]:
        box = bbox(poly)
        crop = im.crop(box)
        crop = crop.resize((round(crop.width * 0.8), round(crop.height * 0.8)), Image.LANCZOS)
        out[part] = (crop, box)
        print(f'M{i}_{part} box={box} size={crop.size}')
    return bg, out


bg1, m1 = mandor_layers(1, s1, bg1)
bg2, m2 = mandor_layers(2, s2, s2.copy())
bg3, m3 = mandor_layers(3, s3, bg3)

assets = {}
for name, im, fn in [('BG1', bg1, b64_jpeg), ('ARM', arm, b64_png),
                     ('BG2', bg2, b64_jpeg), ('BG3', bg3, b64_jpeg),
                     ('PANEL', panel, b64_png),
                     ('M1_BODY', m1['BODY'][0], b64_png), ('M1_HEAD', m1['HEAD'][0], b64_png),
                     ('M1_ARM', m1['ARM'][0], b64_png),
                     ('M2_BODY', m2['BODY'][0], b64_png), ('M2_HEAD', m2['HEAD'][0], b64_png),
                     ('M2_ARM', m2['ARM'][0], b64_png),
                     ('M3_BODY', m3['BODY'][0], b64_png), ('M3_HEAD', m3['HEAD'][0], b64_png),
                     ('M3_ARM', m3['ARM'][0], b64_png)]:
    uri, size = fn(im)
    assets[name] = uri
    print(name, size, 'bytes, base64', len(uri))

with open(OUT, 'w') as f:
    f.write('// Aset 3 babak anime disematkan base64 (push konektor GitHub hanya teks UTF-8).\n')
    f.write('// BG1: tanah kosong, lengan ekskavator dihapus+inpaint. ARM: cutout lengan+bucket.\n')
    f.write('// BG2: fondasi utuh. BG3: kolom, panel/kait/kabel dihapus+inpaint. PANEL: cutout panel+kait.\n')
    f.write('// M{1,2,3}_{BODY,HEAD,ARM}: lapisan mandor presenter; BG sudah tanpa mandor (inpaint).\n')
    for k, v in assets.items():
        f.write(f'export const {k}_IMAGE = "{v}";\n')
    # VO mandor (Gemini Achird, dipadatkan 15 dtk, -14,9 LUFS) + envelope per frame
    here = os.path.dirname(os.path.abspath(__file__))
    mp3 = open(os.path.join(here, 'vo-mandor.mp3'), 'rb').read()
    f.write('export const VO_AUDIO = "data:audio/mpeg;base64,'
            + base64.b64encode(mp3).decode() + '";\n')
    env = open(os.path.join(here, 'vo-envelope.json')).read()
    f.write(f'export const VO_ENVELOPE: number[] = {env};\n')
    print('VO mp3', len(mp3), 'bytes')
print('assets.ts', os.path.getsize(OUT))
