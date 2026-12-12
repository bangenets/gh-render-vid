from PIL import Image, ImageDraw, ImageFilter
import numpy as np, os
src=Image.open('/home/hatch/workspace/your_files/flow-style-4-anime.jpg').convert('RGB')
# removal mask full size
mask=Image.new('L',src.size,0); d=ImageDraw.Draw(mask)
d.line([(463,572),(466,686)],fill=255,width=7)
d.line([(480,572),(479,686)],fill=255,width=7)
d.ellipse([458,678,488,722],fill=255)
for a,b in [((470,718),(434,800)),((474,718),(448,798)),((474,718),(502,784)),((478,718),(516,782))]:
    d.line([a,b],fill=255,width=7)
d.polygon([(402,806),(548,774),(552,786),(546,798),(412,828),(403,820)],fill=255)
# tagline curve
pts=[(508+37*(i/40)**1.3,802+44*(i/40)) for i in range(41)]
d.line(pts,fill=255,width=5)
mask=mask.filter(ImageFilter.MaxFilter(5))
# diffusion inpaint in bbox
box=(390,560,575,875)
arr=np.array(src.crop(box)).astype(np.float32)
m=np.array(mask.crop(box))>0
# init masked with row-wise horizontal interpolation approx: mean of unmasked row
for y in range(arr.shape[0]):
    row=arr[y]; ok=~m[y]
    if ok.any(): row[m[y]]=row[ok].mean(0)
for it in range(2500):
    avg=(np.roll(arr,1,0)+np.roll(arr,-1,0)+np.roll(arr,1,1)+np.roll(arr,-1,1))/4
    arr[m]=avg[m]
bg=src.copy(); bg.paste(Image.fromarray(arr.astype(np.uint8)),box[:2])
# add painterly grain in inpainted area to blend
rng=np.random.default_rng(7)
a=np.array(bg).astype(np.int16); mm=np.array(mask)>0
noise=rng.normal(0,1.1,a.shape[:2])[...,None]
a[mm]=np.clip(a[mm]+noise[mm],0,255)
bg=Image.fromarray(a.astype(np.uint8))
bg.save('/tmp/cutout/bg.jpg',quality=90)
# cutout tight
cbox=(398,674,556,832)
crop=src.crop(cbox).convert('RGBA')
cm=Image.new('L',crop.size,0); cd=ImageDraw.Draw(cm); ox,oy=cbox[0],cbox[1]
def P(pts): return [(x-ox,y-oy) for x,y in pts]
cd.polygon(P([(464,686),(474,681),(483,688),(484,702),(476,713),(466,712),(461,700)]),fill=255)
cd.ellipse([466-ox,706-oy,480-ox,722-oy],fill=255)
for a,b in [((470,718),(434,800)),((474,718),(448,798)),((474,718),(502,784)),((478,718),(516,782))]:
    cd.line(P([a,b]),fill=255,width=2)
cd.polygon(P([(405,807),(547,776),(550,785),(544,796),(413,826),(405,819)]),fill=255)
cm=cm.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
crop.putalpha(cm); crop.save('/tmp/cutout/beam.png',optimize=True)
prev=Image.new('RGB',crop.size,(255,0,255)); prev.paste(crop,(0,0),crop)
prev.resize((632,632)).save('/tmp/cutout/beam_prev.jpg',quality=90)
bg.crop((330,520,640,920)).resize((620,800)).save('/tmp/cutout/bg_prev.jpg',quality=90)
for f in ['bg.jpg','beam.png']: print(f,os.path.getsize('/tmp/cutout/'+f))
