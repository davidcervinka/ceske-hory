"""Polská strana desky: výšky NMT a povrch NMPT (oboje lidar, mřížka 1 m) a ortofoto od GUGiK (geoportal.gov.pl, bezplatné a k libovolnému užití).
fetch.sh ho spouští po stažení dat ČÚZK; středisko bez POLSKO=True přeskočí. Všechno je v polském systému PL-1992 (EPSG:2180), proto se to převzorkuje na naši mřížku. Povrch bereme po celých mapových
listech (asi 40 MB každý), protože výřezová služba NMPT při více dotazech přestává odpovídat.
Kde má data ČÚZK, platí ČÚZK. Do orto-cela.jpg se polská polovina přidá v barvách laděných podle lesa na české, ať na hranici není vidět šev a prahy ve forest.py platí i za ní."""
import glob,re,subprocess
from concurrent.futures import ThreadPoolExecutor
from common import *
from common import _mosaic
W='https://mapy.geoportal.gov.pl/wss/service/PZGIK'
ZDROJ={'nmt':f'{W}/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&CRS=EPSG:2180&COVERAGE=DTM_PL-KRON86-NH_TIFF&FORMAT=image/tiff',
       'orto':f'{W}/ORTO/WMS/StandardResolution?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=Raster&STYLES=&SRS=EPSG:2180&FORMAT=image/jpeg'}
LISTY=f'{W}/NumerycznyModelPokryciaTerenuEVRF2007/WFS/Skorowidze?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&SRSNAME=urn:ogc:def:crs:EPSG::2180'
KROK={'nmt':2,'orto':1.25}; DIL=8                              # metrů na bod a dlaždic na hranu
pl92=lambda la,lo: geo.utm(la,lo,math.radians(19),.9993,500000.,-5300000.)
def mrizka():
    """souřadnice PL-1992 bodů naší mřížky: kubický převod proložený body po celé desce, chyba pod 2 cm"""
    g=np.linspace(-.03,.03,9); P=[(M.LAT+a,M.LON+1.6*b) for a in g for b in g]
    L=np.array([geo.local(*p) for p in P])/1000; T=np.array([pl92(*p) for p in P]); f=lambda x,z: np.stack([np.ones_like(x),x,z,x*x,x*z,z*z,x**3,x*x*z,x*z*z,z**3],-1)
    k=np.linalg.lstsq(f(*L.T),T,rcond=None)[0]; assert np.abs(f(*L.T)@k-T).max()<.02
    c=(-HALF+(np.arange(N)+.5)*STEP)/1000; q=f(*np.meshgrid(c,c))@k; return q[...,0],q[...,1]
X,Y=mrizka(); X0,Y0=math.floor(X.min()/10)*10-20,math.floor(Y.min()/10)*10-20; H=math.ceil((max(X.max()-X0,Y.max()-Y0)+20)/DIL/10)*10
def curl(u,f,navaz=False):
    """navaz: velký soubor z pomalého serveru, po přerušení se pokračuje tam, kde se skončilo"""
    for pokus in range(0 if os.path.exists(f) else 12):
        if not subprocess.run(['curl','-sf','-m','120','-A','ceske-hory',*(['-C','-'] if navaz else []),'-o',f+'.cast',u]).returncode: return os.replace(f+'.cast',f)
    assert os.path.exists(f),'nestaženo: '+u
def stahni():
    d=f'{RAW}/gugik'; os.makedirs(d,exist_ok=True); b=lambda i,j: f'{X0+i*H},{Y0+j*H},{X0+i*H+H},{Y0+j*H+H}'; n={k:int(H/KROK[k]) for k in KROK}
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda a: curl(f'{ZDROJ[a[0]]}&BBOX={b(*a[1:])}&WIDTH={n[a[0]]}&HEIGHT={n[a[0]]}',f'{d}/{a[0]}-{a[1]}{a[2]}'),[(k,i,j) for k in KROK for i in range(DIL) for j in range(DIL)]))
        # seznam listů je po rocích měření, platí nejnovější
        for rok in range(2026,2018,-1):
            f=f'{d}/listy-{rok}.xml'; curl(f'{LISTY}&TYPENAMES=gugik:SkorowidzNMPT{rok}&BBOX={Y.min():.0f},{X.min():.0f},{Y.max():.0f},{X.max():.0f},urn:ogc:def:crs:EPSG::2180',f)
            u=sorted(set(re.findall(r'https://opendata\.geoportal\.gov\.pl/[^<\s]+\.asc',open(f).read())))
            if u: print('NMPT',rok,len(u),'listů'); list(ex.map(lambda u: curl(u,f'{d}/{os.path.basename(u)}',True),u)); break
def dlazdice(k,i,j): return np.array(Image.open(f'{RAW}/gugik/{k}-{i}{j}').convert('RGB') if k=='orto' else Image.open(f'{RAW}/gugik/{k}-{i}{j}'),np.float32)
def prevzorkuj(a,x0,y1,krok):
    """a = rastr v PL-1992 s levým horním rohem x0, y1 → naše mřížka; kde chybí data, je nan"""
    q=[(y1-Y)/krok-.5,(X-x0)/krok-.5]
    if a.ndim==3: return np.stack([ndi.map_coordinates(ndi.uniform_filter(a[...,c],2),q,order=1) for c in range(3)],-1)
    ok=(a>M.VYSKY[0])&(a<M.VYSKY[1]+60); v=ndi.map_coordinates(np.where(ok,a,0),q,order=1); w=ndi.map_coordinates(ok.astype(np.float32),q,order=1); return np.where(w>.999,v,np.nan).astype(np.float32)
def na_mrizku(k): return prevzorkuj(np.vstack([np.hstack([dlazdice(k,i,j) for i in range(DIL)]) for j in range(DIL)][::-1]),X0,Y0+DIL*H,KROK[k])
def povrch():
    """NMPT z listů ARC/INFO ASCII GRID; z metrových bodů průměr 2 × 2"""
    out=np.full((N,N),np.nan,np.float32)
    for f in sorted(glob.glob(f'{RAW}/gugik/*.asc')):
        with open(f) as s: t=s.read()
        h=dict(re.findall(r'^([a-z_]+)\s+(\S+)\s*$',t[:400],re.M|re.I)); h={k.lower():float(v) for k,v in h.items()}; r,c=int(h['nrows']),int(h['ncols']); p=[m.end() for m in re.finditer(r'^[a-z_]+\s+\S+\s*$',t[:400],re.M|re.I)][-1]
        a=np.array(t[p:].split(),np.float32).reshape(r,c); krok=h['cellsize']; x0=h.get('xllcorner',h.get('xllcenter',0)-krok/2); y1=h.get('yllcorner',h.get('yllcenter',0)-krok/2)+r*krok
        if x0>X.max() or x0+c*krok<X.min() or y1<Y.min() or y1-r*krok>Y.max(): continue
        a=a[:r//2*2,:c//2*2]; a=a.reshape(r//2,2,c//2,2); a=np.where(a.min((1,3))>M.VYSKY[0],a.mean((1,3)),0); out=np.fmax(out,prevzorkuj(a,x0,y1,krok*2))
    i=ndi.distance_transform_edt(np.isnan(out),return_distances=True,return_indices=True); return np.where(i[0]<4,out[i[1][0],i[1][1]],out)   # spáry mezi listy
def doplnit(dtm,dsm):
    """do výšek ČÚZK doplní polské; země měří od různých nul (Balt po vyrovnání, Kronštadt 86, EVRF2007), rozdíly se srovnají podle překryvu a podle holých luk"""
    t,s=na_mrizku('nmt'),povrch(); cz=~np.isnan(dtm); d=(t-dtm)[cz&~np.isnan(t)]; o=float(np.median(d)) if len(d)>500 else 0.
    e=(s-t)[~np.isnan(s-t)]; hole=float(np.median(e[np.abs(e)<1])); print('GUGiK proti ČÚZK v překryvu %d bodů: medián %+.2f m, σ %.2f m; povrch proti terénu na loukách %+.2f m; bez výšek zůstává %.3f %%, bez povrchu %.2f %% desky'%(len(d),o,d.std() if len(d) else 0,hole,(~cz&np.isnan(t)).mean()*100,(~cz&np.isnan(s)).mean()*100))
    return np.where(cz,dtm,t-o).astype(np.float32),np.where(cz,dsm,s-o-hole).astype(np.float32)
if __name__=='__main__' and getattr(M,'POLSKO',False):
    stahni(); cuzk,cela=f'{RAW}/orto-cuzk.jpg',f'{RAW}/orto-cela.jpg'
    if not os.path.exists(cuzk): os.replace(cela,cuzk)
    cz=~np.isnan(_mosaic('dmr5g')); les=rasters()[1]>12; a=np.array(Image.open(cuzk).convert('RGB'),np.float32); b=na_mrizku('orto')
    for c in range(3): p,q=a[...,c][cz&les],b[...,c][~cz&les]; b[...,c]=(b[...,c]-q.mean())*p.std()/q.std()+p.mean()
    a[~cz]=b[~cz]; Image.fromarray(np.clip(a,0,255).astype('u1')).save(cela,quality=92); print('ortofoto: ČÚZK %.0f %% desky, zbytek GUGiK'%(cz.mean()*100))
