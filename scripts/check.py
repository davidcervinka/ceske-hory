"""Kontrolní obrázky: shots/<středisko>-areal.png (areál) a shots/<středisko>-celek.png (celá deska)."""
from common import *
from PIL import ImageDraw,ImageFont
dtm,can0,known=rasters(); k=np.load(f'{RAW}/kontrola.npz'); net=json.load(open(f'{OUT}/sit.json')); bud=json.load(open(f'{OUT}/budovy.json'))
F=lambda s: ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',s)
gy,gx=np.gradient(ndi.gaussian_filter(dtm,1),STEP); sh=np.clip(.8-(gx+gy)*.9,0,1.1)
rgb=np.stack([sh*225,sh*230,sh*238],-1)
def mix(a,col,s=1): 
    global rgb; a=np.clip(a*s,0,1)[...,None]; rgb=rgb*(1-a)+np.array(col)*a
mix(k['road'],[190,170,140]); mix(k['water'],[60,130,220]); mix(k['piste'],[255,255,255]); mix(k['lamp'],[255,214,90],.6)
rgb*=(.55+.45*k['ao'])[...,None]
t=np.frombuffer(open(f'{OUT}/stromy.bin','rb').read(),dtype=[('x','<u2'),('z','<u2'),('h','u1'),('k','u1')])
C={'modra':(37,99,217),'cervena':(222,47,42),'cerna':(21,24,31),'detska':(30,158,98)}
def draw(x0,z0,w,size,name,labels=True):
    q=size/w; a,b=int((x0+HALF)/STEP),int((z0+HALF)/STEP); n=int(w/STEP)
    im=Image.fromarray(np.clip(rgb[b:b+n,a:a+n],0,255).astype('uint8')).resize((size,size),Image.LANCZOS); d=ImageDraw.Draw(im); T=lambda p:((p[0]-x0)*q,(p[1]-z0)*q)
    for r in t:
        x,z=T((r['x']/65535*geo.SIZE-HALF,r['z']/65535*geo.SIZE-HALF)); s=max(.7,r['h']/5*.13*q)
        if -5<x<size+5 and -5<z<size+5: d.ellipse([x-s,z-s,x+s,z+s],fill=(28,78,52) if r['k']==0 else (150,120,80))
    for x,z,bw,bd,ang,h,ty in bud:
        ux=np.array([np.cos(ang),-np.sin(ang)])*bw/2; uz=np.array([np.sin(ang),np.cos(ang)])*bd/2; c=np.array([x,z]); d.polygon([T(c+ux+uz),T(c+ux-uz),T(c-ux-uz),T(c-ux+uz)],fill=[(170,70,50),(240,150,0),(110,110,120)][ty])
    for p in net['pistes']:
        for l in p['lines']: d.line([T(v) for v in l],fill=C[p['difficulty']],width=3)
    for l in net['lifts']:
        d.line([T(v) for v in l['line']],fill=(255,0,200),width=2)
        for v in l['pylons']: x,z=T(v); d.rectangle([x-3,z-3,x+3,z+3],fill=(255,0,200))
        x,z=T(l['line'][0]); d.text((x+6,z-20),l['code'],fill=(200,0,150),font=F(20))
    for l in net['lamps']: x,z=T(l['at']); d.ellipse([x-4,z-4,x+4,z+4],fill=(255,190,0),outline=(120,70,0))
    for c in net['cameras']: x,z=T(c['at']); d.ellipse([x-8,z-8,x+8,z+8],fill=(255,80,0),outline=(255,255,255)); d.text((x+10,z-8),'cam '+c['id'],fill=(200,50,0),font=F(16))
    for p in net['pistes']: x,z=T(p['label']); d.ellipse([x-13,z-13,x+13,z+13],fill=C[p['difficulty']],outline=(255,255,255)); d.text((x,z),p['code'],fill=(255,255,255),font=F(15),anchor='mm')
    for p in net['places']: x,z=T(p['at']); d.text((x+6,z-7),f"{p['name']} {p['elevation']} [{p['kind'][:3]}]",fill=(120,0,60) if p['kind']=='stanice' else (0,0,0),font=F(14)); d.ellipse([x-3,z-3,x+3,z+3],fill=(120,0,60))
    im.save(os.path.join(HERE,'..','shots',name))
os.makedirs(os.path.join(HERE,'..','shots'),exist_ok=True); draw(*M.KONTROLA,1400,geo.SLUG+'-areal.png'); draw(-HALF,-HALF,geo.SIZE,1700,geo.SLUG+'-celek.png')
