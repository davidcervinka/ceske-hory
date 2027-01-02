"""Společné načítání: výšky, korunový model, OSM v lokálních metrech. Rastry 2048² (nebo RASTR střediska), krok SIZE/N (Deštné 2,5 m), řádek 0 = sever."""
import json,math,os,sys,tempfile
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
import geo
M=geo.M; RAW=os.path.join(HERE,'..','data-raw',geo.SLUG); OUT=os.path.join(HERE,'..','public','data',geo.SLUG)
N=geo.N; STEP=geo.SIZE/N; HALF=geo.SIZE/2
os.makedirs(OUT,exist_ok=True)

def write(name,data):
    """atomický zápis do public/data"""
    p=os.path.join(OUT,name); fd,t=tempfile.mkstemp(dir=OUT,prefix='.tmp-'); os.write(fd,data) if len(data)<1<<30 else None
    os.close(fd); os.chmod(t,0o644); os.replace(t,p); print(f'  {name}: {len(data)/1024:.0f} kB')
def pack_heights(h):
    """výšky v metrech nad hMin -> po 5 cm, rozdíl proti rovině sousedů, zvlášť dolní a horní bajty; po brotli čtvrtina proti holým u16"""
    q=np.round(h/.05).astype(np.int64); d=np.diff(np.diff(np.pad(q,((1,0),(1,0))),axis=0),axis=1); z=(d<<1)^(d>>63); assert z.max()<65536
    return (z&255).astype('u1').tobytes()+(z>>8).astype('u1').tobytes()
DILY=(0,.34,.6,1)                                              # stejné podíly jako TIERS.trees v src/scene/index.ts: slabší zařízení stáhne jen první díly
def pack_trees(x,z,h,k):
    """jeden díl: počty v 128 pásech od severu (u16), z v pásu, výška po půl metru <<1 | listnáč, rozestupy v x (255 = přičti 255 a čti dál); x, z na 14 bitů"""
    x,z=(np.clip((v+HALF)/geo.SIZE*16384,0,16383).astype(np.int64) for v in(x,z)); o=np.lexsort((x,z>>7)); x,z,h,k=x[o],z[o],h[o],k[o]; r=z>>7
    dx=np.where(np.r_[True,r[1:]!=r[:-1]],x,x-np.r_[0,x[:-1]]); xs=bytearray()
    for v in dx.tolist(): xs+=b'\xff'*(v//255)+bytes((v%255,))
    return np.bincount(r,minlength=128).astype('<u2').tobytes()+(z&127).astype('u1').tobytes()+(np.clip(np.round(h*2),0,127).astype(np.int64)*2+k).astype('u1').tobytes()+bytes(xs)
def unpack_trees(b):
    rows=np.frombuffer(b,'<u2',128); n=int(rows.sum()); r=np.repeat(np.arange(128),rows); z=r*128+np.frombuffer(b,'u1',n,256); hk=np.frombuffer(b,'u1',n,256+n); xs=np.frombuffer(b,'u1',-1,256+2*n)
    end=np.flatnonzero(xs<255); assert len(end)==n; acc=np.cumsum(xs.astype(np.int64))[end]; first=np.r_[0,np.cumsum(rows)][r]; x=acc-np.where(first>0,acc[first-1],0)
    m=lambda v:(v+.5)/16384*geo.SIZE-HALF
    return m(x),m(z),(hk>>1)*.5,hk&1
def write_json(name,obj): write(name,json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode())

def _mosaic(svc):
    a=np.zeros((N,N),np.float32); h=N//2
    for i in(0,1):
        for j in(0,1):
            f=f'{RAW}/{svc}-{i}{j}.tif'
            if os.path.getsize(f)<9999: continue                   # celá dlaždice za hranicí: server pošle jen hlavičku
            a[(1-j)*h:(2-j)*h,i*h:(i+1)*h]=np.array(Image.open(f))
    ok=ndi.binary_opening((a>M.VYSKY[0])&(a<M.VYSKY[1]),np.ones((5,5)))       # v ploše bez dat jsou náhodná čísla, některá vypadají jako výška
    lab,n=ndi.label(ok); ok=lab==1+np.argmax(ndi.sum(ok,lab,range(1,n+1))); a[~ok]=np.nan
    return a

def _terrarium():
    """Terrarium (SRTM/EU-DEM) převzorkované na naši mřížku, jen na výplň polského rohu bez dat ČÚZK."""
    z=14; n=2**z; xs,ys=M.TERRARIUM
    m=np.vstack([np.hstack([np.array(Image.open(f'{RAW}/terrarium/{z}-{x}-{y}.png').convert('RGB'),np.float64) for x in xs]) for y in ys])
    h=m[...,0]*256+m[...,1]+m[...,2]/256-32768
    # hrubá inverze UTM: lokální afinita z tří bodů stačí na 5 km (chyba < 1 m)
    la0,lo0=M.LAT,M.LON; d=0.02
    p0=np.array(geo.local(la0,lo0)); pe=(np.array(geo.local(la0,lo0+d))-p0)/d; pn=(np.array(geo.local(la0+d,lo0))-p0)/d
    inv=np.linalg.inv(np.array([pe,pn]).T)
    c=-HALF+(np.arange(N)+.5)*STEP; X,Z=np.meshgrid(c,c)
    lo=lo0+inv[0,0]*(X-p0[0])+inv[0,1]*(Z-p0[1]); la=la0+inv[1,0]*(X-p0[0])+inv[1,1]*(Z-p0[1])
    px=((lo+180)/360*n-xs[0])*256-.5; py=((1-np.arcsinh(np.tan(np.radians(la)))/math.pi)/2*n-ys[0])*256-.5
    return ndi.map_coordinates(ndi.gaussian_filter(h,1),[py,px],order=1,mode='constant',cval=np.nan)

def rasters():
    """(dtm, canopy, known) – výška terénu, výška porostu/budov nad ním, maska platných dat ČÚZK"""
    cache=f'{RAW}/rastry.npz'
    if os.path.exists(cache): d=np.load(cache); return d['dtm'],d['can'],d['known']
    dtm=_mosaic('dmr5g'); dsm=_mosaic('dmp1g')
    if getattr(M,'POLSKO',False): from gugik import doplnit; dtm,dsm=doplnit(dtm,dsm)      # za hranicí výšky polského GUGiK, stejně podrobné
    known=~np.isnan(dtm)
    if not M.TERRARIUM:                                         # celá deska v Česku: jen drobné díry doplnit od nejbližšího souseda
        if (~known).any(): print('děr v DMR5G: %.3f %%'%((~known).mean()*100)); i=ndi.distance_transform_edt(~known,return_indices=True)[1]; dtm=dtm[i[0],i[1]]
        can=np.clip(np.nan_to_num(dsm-dtm),0,45).astype(np.float32); known=np.ones_like(known); np.savez(cache,dtm=dtm,can=can,known=known); return dtm,can,known
    ter=_terrarium(); diff=np.where(known,dtm-ter,np.nan)
    print('terrarium vs DMR5G: medián %.1f m, σ %.1f m'%(np.nanmedian(diff),np.nanstd(diff)))
    # rozdíl na hranici protáhnout dovnitř a postupně utlumit k mediánu
    dist=ndi.distance_transform_edt(~known); med=np.nanmedian(diff); q=8
    dd=np.where(known,np.nan_to_num(diff-med),0)[::q,::q]; kk=(known&(ndi.distance_transform_edt(known)<60))[::q,::q].astype(float)
    corr=np.zeros_like(dd); wt=np.full_like(dd,1e-4)
    for s_ in(3,8,20): g=ndi.gaussian_filter(kk,s_); corr+=ndi.gaussian_filter(dd*kk,s_)/s_; wt+=g/s_
    corr=ndi.zoom(ndi.gaussian_filter(corr/wt,2),q,order=1); fill=ndi.gaussian_filter(np.nan_to_num(ter,nan=med+800),3)+med+corr*np.exp(-dist*STEP/500)
    # 40 m přechod, ať na hranici není schod
    edge=np.clip(dist*STEP/40,0,1); inner=ndi.distance_transform_edt(~known,return_indices=True)[1]; near=ndi.gaussian_filter(np.where(known,dtm,0)[inner[0],inner[1]],6)
    fill=near*(1-edge)+fill*edge
    dtm=np.where(known,dtm,fill).astype(np.float32)
    can=np.where(known,np.clip(dsm-dtm,0,45),0).astype(np.float32); can[np.isnan(can)]=0
    np.savez(cache,dtm=dtm,can=can,known=known); return dtm,can,known

def px(p): return (np.asarray(p,float)+HALF)/STEP-.5          # lokální metry -> index pixelu (x→sloupec, z→řádek)
def sample(a,pts):
    q=px(pts); return ndi.map_coordinates(a,[q[:,1],q[:,0]],order=1,mode='nearest')

_osm=None
def osm():
    global _osm
    if _osm is None:
        _osm=[e for e in json.load(open(f'{RAW}/osm.json'))['elements'] if e['type']!='relation']+json.load(open(f'{RAW}/osm-lesy.json'))['elements']
        if getattr(M,'RELACE',False): _osm+=json.load(open(f'{RAW}/osm-relace.json'))['elements']   # přehrady s ostrovy a běžecké okruhy
        for e in _osm:
            e.setdefault('tags',{})
            if 'geometry' in e: e['xz']=np.array([geo.local(p['lat'],p['lon']) for p in e['geometry'] if p])
            elif 'lat' in e: e['xz']=np.array(geo.local(e['lat'],e['lon']))
            for m in e.get('members',[]):
                if m.get('geometry'): m['xz']=np.array([geo.local(p['lat'],p['lon']) for p in m['geometry'] if p])
    return _osm
def way(i): return next(e['xz'] for e in osm() if e['type']=='way' and e['id']==i)
def length(p): p=np.asarray(p); return float(np.hypot(*np.diff(p,axis=0).T).sum())
def length3(p,dtm):
    p=resample(p,8); h=sample(dtm,p); return float(np.sqrt((np.diff(p,axis=0)**2).sum(1)+np.diff(h)**2).sum())
def resample(p,step):
    p=np.asarray(p,float); s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; k=max(2,int(round(s[-1]/step))+1); t=np.linspace(0,s[-1],k)
    return np.c_[np.interp(t,s,p[:,0]),np.interp(t,s,p[:,1])]
