"""Dnešní les: korunový model z lidaru (starší) opravený podle aktuálního ortofota ČÚZK (paseky pryč, mladý les přidán)."""
from common import *
from PIL import ImageDraw
def rings_of(ms):
    """spojí členské cesty relace do uzavřených prstenců"""
    ms=[np.asarray(m) for m in ms]; out=[]
    while ms:
        r=ms.pop(0)
        while np.hypot(*(r[0]-r[-1]))>1:
            for i,m in enumerate(ms):
                if np.hypot(*(m[0]-r[-1]))<1: r=np.vstack([r,m[1:]]); ms.pop(i); break
                if np.hypot(*(m[-1]-r[-1]))<1: r=np.vstack([r,m[::-1][1:]]); ms.pop(i); break
            else: break
        out.append(r)
    return out
def poly_mask(tags):
    tot=np.zeros((N,N),bool)
    for e in osm():
        if not tags(e['tags']) or e['type']=='node': continue
        im=Image.new('L',(N,N),0); d=ImageDraw.Draw(im)
        if e['type']=='way': rings=[(e['xz'],255)]
        else:
            mm=[(m['xz'],m.get('role')=='inner') for m in e.get('members',[]) if 'xz' in m]
            rings=[(r,255) for r in rings_of([g for g,i in mm if not i])]+[(r,0) for r in rings_of([g for g,i in mm if i])]
        for g,v in rings:
            if len(g)>2: d.polygon([tuple(q) for q in px(g)],fill=v)
        tot|=np.array(im)>127
    return tot
_c=None
def current_canopy():
    global _c
    if _c is not None: return _c
    f=f'{RAW}/porost.npy'
    if os.path.exists(f): _c=np.load(f); return _c
    dtm,can,known=rasters(); o=np.array(Image.open(f'{RAW}/orto-cela.jpg').convert('RGB'),np.float32)
    lum=ndi.gaussian_filter(o@np.array([.3,.59,.11],np.float32),1.6); r=ndi.gaussian_filter(o[...,0]-o[...,1],1.6)
    b=ndi.binary_dilation(poly_mask(lambda t:'building' in t),iterations=1); wood=poly_mask(lambda t:t.get('landuse')=='forest' or t.get('natural')=='wood')
    c=can.copy(); c[b]=0
    logged=known&(lum>96)&((r>-4)|(lum>112)); c[logged]=np.minimum(c[logged],0)
    rng=np.random.default_rng(3); noise=ndi.gaussian_filter(rng.normal(size=(N,N)),2); noise/=noise.std()
    young=(lum<72)&(c<4)&wood&known&~b&~(can>4); c[young]=6+1.5*noise[young]
    pol=~known&wood; c[pol]=17+3*noise[pol]          # Polsko: bez povrchového modelu i ortofota, les podle OSM
    _c=c.astype(np.float32); np.save(f,_c); print('les: lidar %.1f %%, dnes %.1f %%, vykáceno %.1f %%'%((can>4).mean()*100,(c>4).mean()*100,((can>4)&(c<=4)&known).mean()*100)); return _c
def luminance():
    return ndi.gaussian_filter(np.array(Image.open(f'{RAW}/orto-cela.jpg').convert('L'),np.float32),1.2)
def current_forest(): return ndi.gaussian_filter((current_canopy()>4).astype(np.float32),1.2)>.45
if __name__=='__main__': current_canopy()
