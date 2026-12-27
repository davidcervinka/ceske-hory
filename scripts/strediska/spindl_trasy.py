"""skialp.json: skialpové trasy kolem Špindlu. Spouští se až po spindl_sit.py (STREDISKO=spindl python3 scripts/strediska/spindl_trasy.py).
Trasy 1–4 jsou oficiální trasy Správy KRNAP (krnap.cz, Zimní aktivity → Skialpy → Popis tras), soubory GPX patří do data-raw/spindl/trasy/:
  1.gpx  krkonose.eu, prosinec 2025 – vyhýbá se sjezdovce Stoh, na které skiareál skialp zakazuje (starší GPX KRNAP po ní vede)
  2.gpx, 4.gpx  KRNAP
  trasa 3 GPX nemá: KRNAP zrušil úsek Hrazeným dolem, skládá se proto z cest v OSM podle platného popisu (osm3.json)
Délky a převýšení se počítají z celé trasy, do souboru jde jen část uvnitř desky."""
import os,sys,io,json,math,heapq,urllib.request; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import xml.etree.ElementTree as ET
from common import *
import geo
T=f'{RAW}/trasy'; os.makedirs(T,exist_ok=True)
def gpx(f): return [(float(p.get('lat')),float(p.get('lon'))) for p in ET.parse(f'{T}/{f}').getroot().iter() if p.tag.endswith(('trkpt','rtept'))]
def rovne(ll): return np.array([geo.local(*p) for p in ll])

# ---------- trasa 3 po cestách z OSM ----------
ways=[e for e in json.load(open(f'{T}/osm3.json'))['elements'] if e.get('geometry')]
G={}
for e in ways:
    g=[(p['lat'],p['lon']) for p in e['geometry']]; k=.2 if any(n in e['tags'].get('name','') for n in('Dřevařská cesta','Weberova cesta','Stará Bucharova cesta')) else 1
    for a,b in zip(g,g[1:]):
        d=math.dist(geo.local(*a),geo.local(*b))*k; G.setdefault(a,[]).append((b,d)); G.setdefault(b,[]).append((a,d))
def uzel(p): return min(G,key=lambda q:(q[0]-p[0])**2+((q[1]-p[1])*.633)**2)
def cesta(a,b):
    a,b=uzel(a),uzel(b); D={a:0}; prev={}; h=[(0,a)]
    while h:
        d,u=heapq.heappop(h)
        if u==b: break
        if d>D[u]: continue
        for v,w in G[u]:
            if d+w<D.get(v,9e9): D[v]=d+w; prev[v]=u; heapq.heappush(h,(d+w,v))
    out=[b]
    while out[-1]!=a: out.append(prev[out[-1]])
    return out[::-1]
START=(50.7274591,15.6147664); BILE_LABE=(50.7409198,15.6470685); LUCNI=(50.7341276,15.6968977); PETR=(50.722584,15.636165)
trasa3=cesta(START,BILE_LABE)+cesta(BILE_LABE,LUCNI)[1:]+cesta(LUCNI,PETR)[1:]

# ---------- výšky z dlaždic Terrarium, i mimo desku ----------
_t={}
def vyska(la,lo,z=13):
    n=2**z; x=(lo+180)/360*n; y=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n; k=(int(x),int(y))
    if k not in _t:
        f=f'{RAW}/terrarium/{z}-{k[0]}-{k[1]}.png'
        if not os.path.exists(f): open(f,'wb').write(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{k[0]}/{k[1]}.png',timeout=20).read())
        a=np.array(Image.open(f).convert('RGB'),float); _t[k]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    a=_t[k]; return a[min(255,int((y-k[1])*256)),min(255,int((x-k[0])*256))]
def profil(ll):
    g=rovne(ll); s=np.r_[0,np.cumsum(np.hypot(*np.diff(g,axis=0).T))]; u=np.arange(0,s[-1],25); la=np.interp(u,s,[p[0] for p in ll]); lo=np.interp(u,s,[p[1] for p in ll])
    h=ndi.gaussian_filter1d(np.array([vyska(a,b) for a,b in zip(la,lo)]),3); d=np.diff(h); return s[-1],d[d>0].sum(),h.max()

HALF=geo.SIZE/2-6
def kusy(g):
    g=resample(g,18); idx=np.where(np.abs(g).max(1)<HALF)[0]
    return [[[round(float(x),1),round(float(z),1)] for x,z in g[r]] for r in np.split(idx,np.where(np.diff(idx)>1)[0]+1) if len(r)>3]
def trasa(no,ll):
    km,up,top=profil(ll); g=rovne(ll); L=kusy(g); uvnitr=sum(length(np.array(l)) for l in L); n=max(L,key=len)
    print(f'trasa {no}: {km/1000:.1f} km, stoupání {up:.0f} m, nejvýš {top:.0f} m, v desce {uvnitr/km*100:.0f} %, kusů {len(L)}')
    return dict(id=f'skialp:{no}',code=str(no),lengthKm=round(km/1000,1),upM=int(round(up,-1)),topM=int(round(top,-1)),whole=bool(uvnitr/km>.985),lines=L,label=n[len(n)//2])
t19=next(p for p in json.load(open(f'{OUT}/sit.json'))['pistes'] if p['id']=='sjezdovka:19'); g19=np.array(max(t19['lines'],key=len),float)
dtm,_,_=rasters(); h19=sample(dtm,resample(g19,25)); h19=ndi.gaussian_filter1d(h19,3)
items=[trasa(1,gpx('1.gpx')),trasa(2,gpx('2.gpx')),trasa(3,trasa3),trasa(4,gpx('4.gpx'))]
items.append(dict(id='skialp:19',code='19',lengthKm=round(length(g19)/1000,1),upM=int(round(h19.max()-h19.min(),-1)),topM=int(round(h19.max(),-1)),whole=True,lines=kusy(g19),label=t19['label']))
print(items[-1]['lengthKm'],items[-1]['upM'],items[-1]['topM'])
write_json('skialp.json',dict(tours=items)); print(os.path.getsize(f'{OUT}/skialp.json'),'B')
