"""sit.json: místa ve východních Krušných horách (souřadnice a výšky z OSM). bezky.json: běžecké trasy z OSM, i německé kolem Altenbergu, Rehefeldu a Holzhau, protože na ty české navazují.
Kdy se které okruhy u Dlouhé Louky upravovaly, čte stránka z kbstopa.cz (lib/kbstopa.ts). Ke čarám na mapě to nepřiřazujeme: OSM u nich jména okruhů nemá."""
import re,collections
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
import forest as _les

def mlady_les():
    """Po imisní kalamitě se hřeben znovu zalesnil: při lidarovém měření tu byly stromky pod 4 m, podle ortofota je to dnes souvislý les. Doplní ho do porost.npy. U hranice navíc chybí povrchový model, tam les bereme z OSM jako v Německu. Opakované spuštění nic nezmění."""
    c=_les.current_canopy().copy(); _,_,known=rasters(); o=np.array(Image.open(f'{RAW}/orto-cela.jpg').convert('RGB'),np.float32)
    lum=ndi.gaussian_filter(o@np.array([.3,.59,.11],np.float32),1.6); r=ndi.gaussian_filter(o[...,0]-o[...,1],1.6)
    wood=_les.poly_mask(lambda t:t.get('landuse')=='forest' or t.get('natural')=='wood'); bld=ndi.binary_dilation(_les.poly_mask(lambda t:'building' in t),iterations=1)
    low=wood&known&~bld&(c<=4); kraj=low&(ndi.distance_transform_edt(known)*STEP<45); new=low&~kraj&(r<-6)&(lum<92)      # hnědé a světlé plochy jsou skutečné paseky a rašeliniště
    n=ndi.gaussian_filter(np.random.default_rng(5).normal(size=c.shape),1.5); n/=n.std(); c[new]=np.clip(6+1.2*n[new],4.3,9); c[kraj]=17+3*n[kraj]
    np.save(f'{RAW}/porost.npy',c); _les._c=c; print('mladý les: doplněno %.1f %% desky, pruh u hranice %.1f %%'%(new.mean()*100,kraj.mean()*100))
mlady_les()
from sit import *

# ---------- místa: nejdřív ta čtyři, kvůli kterým mapa je, pak výchozí místa a cíle okruhů ----------
def find(n,ok):
    e=next(e for e in osm() if e['tags'].get('name')==n and ok(e['tags'])); return np.atleast_2d(e['xz']).mean(0),e['tags'].get('ele')
def put(name,kind,p,ele=None,lim=18):
    assert abs(p).max()<HALF-20,name; t=H(p); assert ele is None or abs(t-float(ele))<lim,(name,ele,t); pl.append(dict(name=name,kind=kind,at=out([p])[0],elevation=round(float(ele or t)))); print('  ',pl[-1],'terén %.0f'%t)
TAB=lambda t: t.get('information')=='guidepost'
PEAK=lambda t: t.get('natural')=='peak'
put('Cínovec','sluzba',*find('Cínovec - hotel Pomezí',TAB)); put('Nové Město','sluzba',*find('Nové Město v Krušných hor. (trafostanice)',TAB)); put('Dlouhá Louka','sluzba',*find('Dlouhá Louka',TAB))
put('Fláje','sluzba',find('Fláje - přehrada',TAB)[0])           # tabule udává 710 m (pod hrází), koruna hráze je podle výškopisu 740 m
for n,o in(('Vitiška','Vitiška - horská chata'),('Zadní Cínovec',None),('Žebrácký roh',None),('Vrch Tří pánů','Vrch tří pánů'),('Moldava, nádraží','Moldava (železniční stanice)'),('Nové Město, nádraží','Nové Město (žst)'),('Fláje, hájovna','Fláje (háj.)'),('Oberholzhau',None)): put(n,'sluzba',*find(o or n,TAB))
put('Vlčí hora','vrchol',*find('Vlčí hora (rozhl.)',TAB))
for n in('Loučná','Pramenáč','Bouřňák','Stropník','Puklá skála','Großer Lugstein','Kahleberg'): put(n,'vrchol',*find(n,PEAK),lim=30)     # Kahleberg je v Německu, tam je terén hrubší
for n in('Mikulov','Moldava','Rehefeld-Zaunhaus','Holzhau','Zinnwald-Georgenfeld','Hermsdorf/Erzgebirge'): put(n,'obec',find(n,lambda t:'place' in t)[0])
write_json('sit.json',dict(pistes=[],lifts=[],cameras=[],lamps=[],places=pl))

# ---------- běžecké trasy ----------
def zjednodus(g,tol=1.6):
    """Douglas–Peucker: na 16km desce by čáry se vším všudy byly zbytečně velké"""
    if len(g)<3: return g
    a,b=g[0],g[-1]; v=b-a; L=np.hypot(*v); d=np.abs(v[0]*(g[:,1]-a[1])-v[1]*(g[:,0]-a[0]))/L if L>1e-6 else np.hypot(*(g-a).T); i=int(d.argmax())
    return np.vstack([zjednodus(g[:i+1],tol)[:-1],zjednodus(g[i:],tol)]) if d[i]>tol else g[[0,-1]]
okruh={}
for e in osm():
    if e['type']=='relation' and e['tags'].get('piste:type')=='nordic' and e['tags'].get('name'):
        for m in e['members']: okruh.setdefault(m['ref'],re.sub(r'^\[\w\] Ski ','',e['tags']['name']))
DN={'novice':'modra','easy':'modra','intermediate':'cervena','advanced':'cerna'}; useky=[]
for e in osm():
    t=e['tags']
    if e['type']!='way' or 'nordic' not in t.get('piste:type',''): continue
    g=e['xz']; idx=np.where(np.abs(g).max(1)<HALF)[0]
    for run in np.split(idx,np.where(np.diff(idx)>1)[0]+1) if len(idx) else []:
        if len(run)>1: useky.append(dict(name=t.get('piste:name') or okruh.get(e['id']) or t.get('name'),difficulty=DN.get(t.get('piste:difficulty')),grooming=t.get('piste:grooming'),g=g[run]))
# souvislé kusy: co na síť nenavazuje a nemá ani kilometr, vynecháme
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
B=np.vstack([u['g'] for u in useky]); W=np.repeat(np.arange(len(useky)),[len(u['g']) for u in useky]); q=cKDTree(B).query_pairs(12,output_type='ndarray')
kus=connected_components(coo_matrix((np.ones(len(q)),(W[q[:,0]],W[q[:,1]])),shape=(len(useky),)*2),directed=False)[1]
km=collections.Counter()
for k,u in zip(kus,useky): km[k]+=length(u['g'])
pryc=[u for k,u in zip(kus,useky) if km[k]<1000]; useky=[u for k,u in zip(kus,useky) if km[k]>=1000]
write_json('bezky.json',dict(tracks=[dict(name=u['name'],difficulty=u['difficulty'],grooming=u['grooming'],line=[[int(round(x)),int(round(z))] for x,z in zjednodus(u['g'])]) for u in useky]))
upr=lambda u: re.search('classic|skating',u['grooming'] or ''); suma=lambda x: sum(length(u['g']) for u in x)/1000
def cz(u): q=px(u['g']).round().astype(int).clip(0,N-1); return known[q[:,1],q[:,0]].mean()>.5
print('běžky: %d úseků, upravované %.1f km (z toho v Česku %.1f km), ostatní %.1f km; vynecháno %.1f km osamělých kousků'%(len(useky),suma([u for u in useky if upr(u)]),suma([u for u in useky if upr(u) and cz(u)]),suma([u for u in useky if not upr(u)]),suma(pryc)))
