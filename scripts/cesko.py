"""Mapa Česka na úvodní stránku: stínovaný reliéf z výškopisu DMR 5G (ČÚZK, CC BY 4.0), za hranicí průhledno. Obrys je okraj dat, žádný jiný zdroj netřeba.
Použití: python3 scripts/cesko.py → src/uvod/cesko-760.webp, cesko-1400.webp a pozadí sdíleného obrázku public/og/uvod.jpg. Výřez VYREZ musí sedět s src/uvod/mapa.ts."""
import os,urllib.request
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
HERE=os.path.dirname(os.path.abspath(__file__)); RAW=os.path.join(HERE,'..','data-raw','cesko'); OUT=os.path.join(HERE,'..','src','uvod')
VYREZ=(289000,5375000,782000,5660000)                          # UTM 33N: západ, jih, východ, sever
W,H=1972,1140                                                  # 250 m na bod
os.makedirs(RAW,exist_ok=True); os.makedirs(OUT,exist_ok=True); tif=f'{RAW}/dmr5g.tif'
if not os.path.exists(tif):
    u=f'https://ags.cuzk.gov.cz/arcgis2/rest/services/dmr5g/ImageServer/exportImage?bbox={",".join(map(str,VYREZ))}&bboxSR=32633&imageSR=32633&size={W},{H}&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image'
    with urllib.request.urlopen(urllib.request.Request(u,headers={'user-agent':'Mozilla/5.0 (compatible; ceske-hory/1.0)'}),timeout=55) as r: open(tif,'wb').write(r.read())
a=np.array(Image.open(tif)).astype(np.float64); assert a.shape==(H,W)
ok=np.isfinite(a)&(a>100)&(a<1650); ok=ndi.binary_opening(ok,np.ones((5,5)))      # mimo data jsou náhodná čísla, některá vypadají jako výška
lab,n=ndi.label(ok); ok=ndi.binary_fill_holes(lab==1+np.argmax(ndi.sum(ok,lab,range(1,n+1))))
print(f'plocha {ok.sum()*.0625:.0f} km² (Česko má 78 871)'); assert 77500<ok.sum()*.0625<80500
i=ndi.distance_transform_edt(~(ok&np.isfinite(a)&(a>100)&(a<1650)),return_indices=True)[1]; h=a[i[0],i[1]]
# světlo ze severozápadu; dvě měřítka, ať je vidět tvar pohoří i jednotlivá údolí
def shade(s,k):
    gy,gx=np.gradient(ndi.gaussian_filter(h,s)*k,250,250); az,alt=np.radians(315),np.radians(45); sl=np.arctan(np.hypot(gx,gy))
    return np.sin(alt)*np.cos(sl)+np.cos(alt)*np.sin(sl)*np.cos(az-np.arctan2(-gx,gy))
v=np.clip((.6*shade(1.6,3.4)+.4*shade(5,7)-.42)/.52,0,1); snow=np.clip((ndi.gaussian_filter(h,3)-330)/650,0,1)**.8    # nížiny do modra, hory bílé
low,high,dark=(np.array(c,float) for c in((196,214,234),(255,255,255),(126,156,194)))
base=low+(high-low)*(.35+.65*snow)[...,None]; rgb=dark+(base-dark)*(.25+.75*v)[...,None]; rgb=np.where((v>.72)[...,None],rgb+(255-rgb)*((v-.72)/.28*.7)[...,None],rgb)
im=Image.fromarray(np.dstack([np.clip(rgb,0,255),np.clip(ndi.gaussian_filter(ok.astype(float),.8)*255,0,255)]).astype('u1'),'RGBA')
for w,q in((760,68),(1400,64)):
    f=f'{OUT}/cesko-{w}.webp'; im.resize((w,round(w*H/W)),Image.LANCZOS).save(f,'WEBP',quality=q,alpha_quality=70,method=6); print(f,os.path.getsize(f)//1024,'kB')
# sdílený obrázek: stejná obloha jako na stránce a mapa vpravo; kam přesně, ví i lib/og-uvod.ts (MAPA)
X,Y,MW=476,104,700; y=np.linspace(0,1,630)[:,None]; stops=((0,(127,176,222)),(.62,(220,235,246)),(1,(255,255,255)))
sky=np.hstack([np.interp(y,[s for s,_ in stops],[c[k] for _,c in stops]) for k in range(3)]); bg=Image.fromarray(np.repeat(sky[:,None],1200,1).round().astype('u1'),'RGB'); m=im.resize((MW,round(MW*H/W)),Image.LANCZOS); bg.paste(m,(X,Y),m)
f=os.path.join(HERE,'..','public','og','uvod.jpg'); bg.save(f,quality=88); print(f,os.path.getsize(f)//1024,'kB')
