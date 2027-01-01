"""Upeče terén, masky, stromy a budovy do public/data. Nejdřív spusť strediska/<středisko>_sit.py (sit.json určuje sjezdovky a lampy)."""
import io
from common import *
from forest import current_canopy,poly_mask,rings_of
from PIL import ImageDraw
rng=np.random.default_rng(7)
dtm,can0,known=rasters(); can=current_canopy().copy()
net=json.load(open(f'{OUT}/sit.json'))

def raster_lines(lines,w=1):
    im=Image.new('L',(N,N),0); d=ImageDraw.Draw(im)
    for g in lines:
        if len(g)>1: d.line([tuple(q) for q in px(g)],fill=255,width=w)
    return np.array(im)>127
def dist(lines): return ndi.distance_transform_edt(~raster_lines(lines))*STEP if lines else np.full((N,N),1e9)   # mapa jen pro běžky nemá vleky ani sjezdovky

# ---------- sjezdovky ----------
bld=poly_mask(lambda t:'building' in t)
forest=ndi.gaussian_filter((can>4).astype(np.float32),1.2)>.45
HW=M.SIRKY
pis=np.zeros((N,N),bool); core=np.zeros((N,N),bool)
for p in net['pistes']:
    hw,c=HW[p['id']]
    for i,l in enumerate(p['lines']):
        if hw: d=dist([l]); k=.5 if i else 1; pis|=(d<hw*k)&~forest; core|=d<c*(1 if i==0 else .7)
kid=Image.new('L',(N,N),0)
for g in M.PLOCHY: ImageDraw.Draw(kid).polygon([tuple(q) for q in px(g)],fill=255)
kid=np.array(kid)>127
pis|=core|kid; pis=ndi.binary_opening(pis,iterations=1)|core; pis&=~bld
lab,n=ndi.label(pis); keep=np.unique(lab[core|kid]); pis=np.isin(lab,keep[keep>0])
piste=ndi.gaussian_filter(pis.astype(np.float32),1.1)

# ---------- koridory, cesty, voda ----------
corr=dist([l['line'] for l in net['lifts']])
RW={'secondary':7,'tertiary':6,'unclassified':5,'residential':5,'service':4,'track':3,'path':1.6,'footway':1.6,'steps':1.6}
road=np.zeros((N*2,N*2),np.float32)
im=Image.new('L',(N*2,N*2),0); d=ImageDraw.Draw(im)
for hw,w in sorted(RW.items(),key=lambda x:x[1]):
    val=255 if w>=4 else (150 if hw=='track' else 90)
    for e in osm():
        if e['type']=='way' and e['tags'].get('highway')==hw: d.line([tuple(q*2+.5) for q in px(e['xz'])],fill=val,width=max(1,round(w/STEP*2)),joint='curve')
for e in osm():
    if e['type']=='way' and e['tags'].get('amenity')=='parking': d.polygon([tuple(q*2+.5) for q in px(e['xz'])],fill=255)
road=np.array(im.resize((N,N),Image.BOX),np.float32)/255
im=Image.new('L',(N*2,N*2),0); d=ImageDraw.Draw(im)
for e in osm():
    t=e['tags']
    if e['type']=='relation' and t.get('natural')=='water':       # jen se zapnutým RELACE
        for inner in(False,True):
            for r in rings_of([m['xz'] for m in e.get('members',[]) if 'xz' in m and (m.get('role')=='inner')==inner]):
                if len(r)>2: d.polygon([tuple(q*2+.5) for q in px(r)],fill=0 if inner else 255)
    if e['type']!='way': continue
    if t.get('natural')=='water': d.polygon([tuple(q*2+.5) for q in px(e['xz'])],fill=255)
    elif 'waterway' in t: d.line([tuple(q*2+.5) for q in px(e['xz'])],fill=230 if t['waterway']=='river' else 150,width=3 if t['waterway']=='river' else 1)
water=ndi.gaussian_filter(np.array(im.resize((N,N),Image.BOX),np.float32)/255,.7)

# ---------- porost ----------
roadc=ndi.maximum_filter((road>.3),3); clear=pis|(corr<7)|roadc|ndi.binary_dilation(bld,iterations=1)|(water>.3)
can[clear]=0; density=ndi.gaussian_filter((can>3).astype(np.float32),2)
density*=1-np.clip(piste*1.5,0,1)

# ---------- otevřenost oblohy (horizonty v 16 směrech, převýšení 1,6) ----------
h=ndi.zoom(dtm,.5,order=1)*1.6; occ=h+ndi.gaussian_filter(ndi.zoom(can,.5,order=1),1)*1.1; op=np.zeros_like(h)
for k in range(16):
    a=k*np.pi/8; mx=np.zeros_like(h)
    for r in(1,2,4,8,16,32,64,128):
        sh=ndi.shift(occ,(np.sin(a)*r,np.cos(a)*r),order=0,mode='nearest') if r<3 else np.roll(np.roll(occ,round(np.sin(a)*r),0),round(np.cos(a)*r),1)
        mx=np.maximum(mx,(sh-h)/(r*STEP*2))
    op+=1-mx/np.sqrt(1+mx*mx)
ao=np.clip((ndi.zoom(op/16,2,order=1)-.25)/.7,0,1)

# ---------- lampy ----------
c=-HALF+(np.arange(N)+.5)*STEP; X,Z=np.meshgrid(c,c); lamp=np.zeros((N,N),np.float32)
pl={p['id']:np.vstack([resample(l,4) for l in p['lines']]) for p in net['pistes']}
for L in net['lamps']:
    if L.get('bezZare'): continue   # záře v masce svítí každý večer pro celé středisko; trať, která večer většinou nejede, má jen body lamp
    p=np.array(L['at']); g=np.vstack([pl[k] for k in L['lights'] if k in pl]); q=g[np.hypot(*(g-p).T).argmin()]; v=q-p; v=v/max(1,np.hypot(*v))
    m=p+v*9; r0,c0=[int(t) for t in px(m)[::-1]]; w=slice(max(0,r0-40),r0+40),slice(max(0,c0-40),c0+40)
    D=np.hypot(X[w]-m[0],Z[w]-m[1]); lamp[w]=np.maximum(lamp[w],np.clip(np.exp(-(D/27)**2)*1.05,0,1))
lamp*=1-.75*np.clip(density*1.4,0,1)

def webp(name,chs,size=N,quality=75):
    b=io.BytesIO(); im=Image.fromarray((np.stack([np.clip(x,0,1) for x in chs],-1)*255+.5).astype('uint8')); im=im if size==N else im.resize((size,size),Image.LANCZOS); im.save(b,'WEBP',quality=quality,method=6); write(name,b.getvalue())
webp('maska1.webp',[piste,density,lamp]); webp('maska2.webp',[road,water,ao],*getattr(M,'MASKA2',()))

# ---------- výšky ----------
n=getattr(M,'VYSKY_N',641); g=ndi.gaussian_filter(dtm,1.3); v=np.linspace(-HALF,HALF,n); XX,ZZ=np.meshgrid(v,v)
hh=sample(g,np.c_[XX.ravel(),ZZ.ravel()]).reshape(n,n); lo,hi=float(np.floor(hh.min())),float(np.ceil(hh.max()))
write('vysky.bin',pack_heights(hh-lo))

# ---------- stromy: vrcholy korun ----------
jit=can+rng.random(can.shape)*.4*(can>0); top=(jit==ndi.maximum_filter(jit,3))&(can>3.2); r,co=np.where(top)
x=-HALF+(co+.5+rng.uniform(-.42,.42,len(r)))*STEP; z=-HALF+(r+.5+rng.uniform(-.42,.42,len(r)))*STEP
near=sum(v*np.exp(-(np.hypot((x-a)/ex,(z-b)/ez)/r_)**2) for v,a,b,ex,ez,r_ in M.OHNISKA); w=.16+near
key=-np.log(rng.random(len(r)))/w; K=min(M.STROMU,len(r)); sel=np.argsort(key)[:K]; rng.shuffle(sel)
# druh podle jarního ortofota: smrk je tmavý, listnáč světlý; v Polsku bez ortofota jehličnany
from forest import luminance
L_=luminance()[r,co]; hgt=can[r,co]; elev=dtm[r,co]
wood=ndi.binary_dilation(poly_mask(lambda t:t.get('landuse')=='forest' or t.get('natural')=='wood'),iterations=2)[r,co]
kind=known[r,co]&(elev<M.LISTNACE_DO)&((L_>84)|(~wood&(L_>66)&(rng.random(len(r))<.75)))
for i,(a,b) in enumerate(zip(DILY,DILY[1:])): p=sel[int(K*a):int(K*b)]; write(f'stromy-{i+1}.bin',pack_trees(x[p],z[p],hgt[p],kind[p]))
print('  korun nalezeno %d, vybráno %d, listnáčů %d, medián výšky %.1f m'%(len(r),K,kind[sel].sum(),np.median(hgt[sel])))

# ---------- budovy ----------
def rect(p):
    """nejmenší obdélník: střed, delší strana, kratší strana, úhel pro three.js rotation.y (delší strana = lokální osa x)"""
    from scipy.spatial import ConvexHull
    q=p[ConvexHull(p).vertices]; best=None
    for a,b in zip(q,np.roll(q,-1,0)):
        u=(b-a)/max(1e-6,np.hypot(*(b-a))); R=np.array([u,[-u[1],u[0]]]); t=q@R.T; mn,mx=t.min(0),t.max(0); A=np.prod(mx-mn)
        if best is None or A<best[0]: best=(A,((mn+mx)/2)@R,mx-mn,u)
    _,ce,s,u=best
    if s[0]<s[1]: s=s[::-1]; u=np.array([-u[1],u[0]])
    ang=math.atan2(-u[1],u[0]); return ce,s,(ang+math.pi/2)%math.pi-math.pi/2
stations=np.array([l['line'][i] for l in net['lifts'] if l['kind']!='pas' for i in(0,-1)]).reshape(-1,2); B=[]
for e in osm():
    t=e['tags']
    if e['type']!='way' or 'building' not in t or len(e['xz'])<4: continue
    p=e['xz']
    if np.abs(p.mean(0)).max()>HALF-15: continue
    try: ce,s,a=rect(p)
    except Exception: continue
    if s[1]<2: continue
    q=np.vstack([p*(1-u)+p.mean(0)*u for u in(.25,.5,.75)]+[p.mean(0)[None]]); ch=sample(can0,q); eave=np.percentile(ch,35)*.85
    b=t['building']; k=0
    if b=='bunker': k,eave=2,2.2
    elif b in('industrial','warehouse','retail','commercial') or s.prod()>700: k=2
    elif b not in('house','residential','detached','hotel','garage') and np.hypot(*(stations-ce).T).min(initial=1e9)<38: k=1
    eave=float(np.clip(eave,2.4,13)); 
    if b=='garage': eave=2.5
    B.append([round(float(ce[0]),1),round(float(ce[1]),1),round(float(s[0]),1),round(float(s[1]),1),round(a,3),round(eave,1),k])
if hasattr(M,'BUDOVY'):                                          # město na okraji velké desky: daleko od tratí jen větší domy a hrubší čísla
    from scipy.spatial import cKDTree
    small,far=M.BUDOVY; ln=[l for p in net['pistes'] for l in p['lines']]+[l['line'] for l in net['lifts']]+[t['line'] for t in json.load(open(f'{OUT}/bezky.json'))['tracks']]
    dd=cKDTree(np.vstack([resample(l,25) for l in ln])).query(np.array([b[:2] for b in B]))[0]
    B=[b if q<far else [round(v) for v in b[:4]]+[round(b[4],2),round(b[5]),b[6]] for b,q in zip(B,dd) if q<far or b[2]*b[3]>=small]
write_json('budovy.json',B); print('  budov',len(B),'typy',{k:sum(b[6]==k for b in B) for k in(0,1,2)},'okap medián',np.median([b[5] for b in B]))
kb=lambda *f: round(sum(os.path.getsize(f'{OUT}/{x}') for x in f)/1024)
write_json('teren.json',dict(size=int(geo.SIZE),n=n,hMin=lo,hMax=hi,center=dict(lat=M.LAT,lon=M.LON),trees=K)|(dict(kb=[kb('vysky.bin','budovy.json','sit.json','maska1.webp','maska2.webp'),*(kb(f'stromy-{i}.bin') for i in(1,2,3))]) if N!=2048 else {})); print('  hMin/hMax',lo,hi)
for l in net['lifts'][:1]:
  for x_,z_ in(l['line'][0],l['line'][-1]): print('  '+l['name']+' stanice',(x_,z_),'%.1f m'%sample(dtm,[[x_,z_]])[0])
np.savez(f'{RAW}/kontrola.npz',piste=piste,density=density,lamp=lamp,ao=ao,road=road,water=water)
