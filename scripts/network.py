"""sit.json: oficiální sjezdovky a vleky (číslování a provoz podle destne.cz/mapa) na skutečné geometrii z OSM.
Malovaná mapa se na terén převádí homografií z konců vleků a zpřesní se thin-plate splinem podle dvojic
oficiální křivka ↔ cesta v OSM. Takto se přenášejí lampy, kamery a to, co OSM nemá."""
import re,html
from scipy.interpolate import RBFInterpolator
from common import *
dtm,can,known=rasters()
H=lambda p: float(sample(dtm,np.atleast_2d(p))[0])

# ---------- oficiální mapa ----------
S=open(f'{RAW}/mapa.html',errors='replace').read()
def bez(d):
    t=re.findall(r'[MLC]|-?[\d.]+',d); out=[]; i=0; cur=None; c='M'
    while i<len(t):
        if t[i] in 'MLC': c=t[i]; i+=1
        if c in 'ML': cur=np.array([float(t[i]),float(t[i+1])]); i+=2; out.append(cur)
        else:
            a,b,e=[np.array([float(t[i+2*k]),float(t[i+2*k+1])]) for k in range(3)]; i+=6
            for u in(.25,.5,.75,1): out.append((1-u)**3*cur+3*(1-u)**2*u*a+3*(1-u)*u*u*b+u**3*e)
            cur=e
    return np.array(out)
off={}; meta={}
for m in re.finditer(r'<g class="(sm-obj[^"]*)" data-k="([^"]+)" data-nazev="([^"]*)" data-popis="([^"]*)"[^>]*><path class="sm-cara" d="([^"]+)"',S):
    off.setdefault(m[2],[]).append(bez(m[5])); meta[m[2]]=(html.unescape(m[3]),html.unescape(m[4]))
bod=lambda m: np.array([float(x) for x in re.search(r'--x:\s*([\d.]+)px;\s*--y:\s*([\d.]+)px',m).groups()])
lamps=[(bod(m[0]),m[1].split()) for m in re.finditer(r'<g class="sm-bod sm-lampa-bod"[^>]*data-sm-sviti="([^"]*)"[^>]*>',S)]
street=[bod(m[0]) for m in re.finditer(r'<g class="sm-bod sm-verejne-bod[^>]*>',S)]
cams=[(re.search(r'&(?:amp;)?id=(\d+)',m[0])[1],html.unescape(re.search(r'data-bod="([^"]*)"',m[0])[1]),bod(m[0])) for m in re.finditer(r'<g class="sm-bod sm-kamera"[^>]*>',S)]

# ---------- skutečná geometrie ----------
def updown(g,down): g=np.asarray(g); return g if (H(g[0])>H(g[-1]))==down else g[::-1]
LIFT={'vlek:11':175938596,'vlek:9':891071579,'vlek:5':175938594,'vlek:8':175938597}
lift={k:updown(way(w),False) for k,w in LIFT.items()}
def nearest(g,p): return int(np.hypot(*(g-np.asarray(p)).T).argmin())
def cut(g,a,b): g=resample(g,4); i,j=nearest(g,a),nearest(g,b); return g[i:j+1] if i<=j else g[j:i+1][::-1]
def smooth(g,sig=2.5,step=6):
    g=resample(g,step); 
    if len(g)<5: return g
    pad=2*g[0]-g[1:9][::-1],2*g[-1]-g[-9:-1][::-1]; q=np.vstack([pad[0],g,pad[1]]); q=ndi.gaussian_filter1d(q,sig,axis=0,mode='nearest')[len(pad[0]):-len(pad[1])]
    q[0],q[-1]=g[0],g[-1]; return q
def join(*gs): return np.vstack([gs[0]]+[g[1:] if np.hypot(*(g[0]-p[-1]))<1 else g for p,g in zip(gs,gs[1:])])
forest=None
def nudge(g,lim=14,look=45):
    """posune čáru doprostřed průseku (jen tam, kde je les po obou stranách)"""
    g=resample(g,6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]; f=forest.astype(float); sh=np.zeros(len(g))
    d=np.arange(0,look,2.5)
    for i in range(len(g)):
        e=[]
        for s in(1,-1):
            v=sample(f,g[i]+s*d[:,None]*n[i]); free=v<.5
            k=np.argmax(free) if free[:7].any() else None              # čára může ležet kousek v lese
            if k is None: e.append(None); continue
            r=np.where(~free[k:])[0]; e.append(s*d[k+r[0]] if len(r) else None)
        if None not in e: sh[i]=np.clip((e[0]+e[1])/2,-lim,lim)
    w=np.ones(len(g)); w[:3]=w[-3:]=0; sh=ndi.gaussian_filter1d(sh*w,3); return g+sh[:,None]*n
import forest as _f; forest=_f.current_forest()

a3,z=way(477685303),None                              # OSM „3a“: horní Kikirikiii → horní Marta → dolní Kikirikiii
a3=a3 if np.hypot(*(a3[0]-lift['vlek:11'][-1]))<np.hypot(*(a3[-1]-lift['vlek:11'][-1])) else a3[::-1]
kd,kh=lift['vlek:11'][0],lift['vlek:11'][-1]; md,mh=lift['vlek:9'][0],lift['vlek:9'][-1]; cd,ch=lift['vlek:5'][0],lift['vlek:5'][-1]; zd,zh=lift['vlek:8'][0],lift['vlek:8'][-1]
b313=way(477685313); jun=b313[-1] if np.hypot(*(b313[0]-ch))<np.hypot(*(b313[-1]-ch)) else b313[0]   # křižovatka Marta × Spojovací
base=updown(way(477685295),True); p308=updown(way(477685308),True); p310=updown(way(477685310),True)
upper=nudge(cut(a3,mh,jun))
low=resample(p308,4); k=nearest(low,jun+np.array([-45,-45])); low=low[k:]
P={
 'sjezdovka:1':[join(kh[None],nudge(join(updown(way(477685298),True),updown(way(477685314),True))),updown(way(477685299),True),base)],
 'sjezdovka:2':[join(kh[None],updown(way(477685297),True),base)],
 'sjezdovka:3':[join(cut(a3,jun,a3[-1]),base)],
 'sjezdovka:4':[join(np.vstack([mh,upper]),low), join(np.vstack([jun]),b313 if np.hypot(*(b313[0]-jun))<1 else b313[::-1])],
 'sjezdovka:9':[join(kh[None],cut(a3,kh+np.array([-45,0]),mh),mh[None])],
 'sjezdovka:10':[p310],
 'sjezdovka:5':[updown(way(477685311),True)],
 'sjezdovka:8':[updown(way(477685300),True)],
 'sjezdovka:16':[join(kh[None],updown(way(477685302),True))],
}
src_note={k:'OSM' for k in P}
# ---------- převod malby ----------
def homog(a,b):
    M=[]
    for (x,y),(u,v) in zip(a,b): M+=[[x,y,1,0,0,0,-u*x,-u*y,-u],[0,0,0,x,y,1,-v*x,-v*y,-v]]
    M=np.array(M); sc=np.abs(M).max(0); return (np.linalg.svd(M/sc)[2][-1]/sc).reshape(3,3)
def ap(h,p): q=np.c_[p,np.ones(len(p))]@h.T; return q[:,:2]/q[:,2:]
A=np.vstack([[off[k][0][0],off[k][0][-1]] for k in lift]); B=np.vstack([[g[0],g[-1]] for g in lift.values()])
Hm=homog(A,B)
ca,cb=[*A],[*B]
def at(g,u): s=np.r_[0,np.cumsum(np.hypot(*np.diff(g,axis=0).T))]; return np.c_[np.interp(u*s[-1],s,g[:,0]),np.interp(u*s[-1],s,g[:,1])]
for k in('sjezdovka:1','sjezdovka:2','sjezdovka:3','sjezdovka:4','sjezdovka:9','sjezdovka:5','sjezdovka:8','sjezdovka:16','sjezdovka:10'):
    o=off[k][0]; w=ap(Hm,o); g=P[k][0]
    if np.hypot(*(w[0]-g[0]))+np.hypot(*(w[-1]-g[-1]))>np.hypot(*(w[-1]-g[0]))+np.hypot(*(w[0]-g[-1])): g=g[::-1]
    # délky se párují ve skutečném měřítku (po homografii)
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(w,axis=0).T))]; u=np.linspace(0,1,9)[1:-1]
    ca+=[*np.c_[np.interp(u*s[-1],s,o[:,0]),np.interp(u*s[-1],s,o[:,1])]]; cb+=[*at(g,u)]
for k in lift: u=np.linspace(0,1,6)[1:-1]; ca+=[*at(off[k][0],u)]; cb+=[*at(lift[k],u)]
ca,cb=np.array(ca),np.array(cb); hx=ap(Hm,ca)
tps=RBFInterpolator(hx,cb-hx,kernel='thin_plate_spline',smoothing=300,degree=1)
def conv(p): q=ap(Hm,np.atleast_2d(p)); return q+tps(q)
r=np.hypot(*(conv(ca)-cb).T); print('převod malby: medián chyby %.1f m, 90 %% %.1f m, max %.1f m (homografie medián %.1f m)'%(np.median(r),np.percentile(r,90),r.max(),np.median(np.hypot(*(hx-cb).T))))
# KIDDO: lano dětského vleku z OSM, délka podle areálu (100 m)
rope=updown(way(194170380),False); lift['vlek:10']=cut(rope,rope[0],at(rope,np.array([100/length(rope)]))[0]); carpet=updown(way(194170381),False)
P['sjezdovka:11']=[np.array([(carpet[-1]+rope[0]+[0,45])/2+[3,0],(carpet[0]+rope[0])/2])]; src_note['sjezdovka:11']='mezi pásem a vlekem v OSM'
print('KIDDO: malba → ',conv(off['vlek:10'][0][[0,-1]]).round().tolist(),'OSM vlek',lift['vlek:10'][[0,-1]].round().tolist())

DIF={'1':'modra','2':'cervena','3':'cerna'}
def dif(k): c=re.search(r'class="sm-obj sm-sjezdovka sm-typ-(\d)[^"]*" data-k="'+k+'"',S)[1]; return 'detska' if k=='sjezdovka:11' else DIF[c]
def out(g,nd=1): return [[round(float(x),nd),round(float(z),nd)] for x,z in g]
NAME={'sjezdovka:16':'Zákoutí – spojovací','sjezdovka:11':'KIDDO'}
pistes=[]
order=['sjezdovka:1','sjezdovka:2','sjezdovka:3','sjezdovka:4','sjezdovka:9','sjezdovka:10','sjezdovka:5','sjezdovka:8','sjezdovka:16','sjezdovka:11']
rows=[]
for k in order:
    code,name=[x.strip() for x in meta[k][0].split('–',1)]; ls=[smooth(g) for g in P[k]]
    P[k]=ls; m=re.search(r'délka (\d+) m',meta[k][1]); lab={'sjezdovka:4':.3,'sjezdovka:2':.45,'sjezdovka:1':.5,'sjezdovka:10':.45}.get(k,.5)
    pistes.append(dict(id=k,code=code,name=NAME.get(k,name),difficulty=dif(k),lines=[out(l) for l in ls],label=out(at(ls[0],np.array([lab])))[0]))
    rows.append((code,pistes[-1]['name'],length3(ls[0],dtm),int(m[1]),H(ls[0][0]),H(ls[0][-1]),src_note[k]))
KIND={'vlek:11':('A','Kikirikiii','sedacka6'),'vlek:9':('B','Marta','sedacka4'),'vlek:5':('C','Yourpark','kotva'),'vlek:8':('D','Zákoutí','poma'),'vlek:10':('E','KIDDO','pas')}
pyl=np.array([e['xz'] for e in osm() if e['tags'].get('aerialway')=='pylon'])
def pylons(g,gap,real=True):
    if real: return [p for p in g if np.hypot(*(pyl-p).T).min()<1]
    n=max(2,round(length(g)/gap)); return list(at(np.asarray(g),np.linspace(0,1,n+1)[1:-1]))
lifts=[]; lrows=[]
for k,(code,name,kind) in KIND.items():
    g=lift[k]; real=k in('vlek:11','vlek:9'); m=re.search(r'délka (\d+) m',meta[k][1])
    lifts.append(dict(id=k,code=code,name=name,kind=kind,line=out(g),pylons=[] if kind=='pas' else out(pylons(g,55,real))))
    lrows.append((code,name,length3(g,dtm),int(m[1]),H(g[0]),H(g[-1]),'%d sloupů %s'%(len(lifts[-1]['pylons']),'z OSM' if real else 'dopočteno')))
# Šerlišský mlýn
sl=updown(way(193171029),False); sp=updown(way(973070317),True)
lifts.append(dict(id='serlich:vlek',code='Š',name='Šerlišský mlýn',kind='kotva',line=out(sl),pylons=out(pylons(sl,60,False))))
pistes.append(dict(id='serlich:sjezdovka',code='Š',name='Šerlišský mlýn',difficulty='modra',lines=[out(smooth(sp))],label=out(at(smooth(sp),np.array([.5])))[0]))
rows.append(('Š','Šerlišský mlýn',length3(sp,dtm),500,H(sp[0]),H(sp[-1]),'OSM')); lrows.append(('Š','Šerlišský mlýn',length3(sl,dtm),500,H(sl[0]),H(sl[-1]),'dopočteno'))
print('\nSJEZDOVKY  kód název 3D m / oficiálně  výška shora→dolů'); [print('  %-3s %-22s %4.0f / %4d   %4.0f→%4.0f  %s'%r) for r in rows]
print('VLEKY'); [print('  %-3s %-22s %4.0f / %4d   %4.0f→%4.0f  %s'%r) for r in lrows]
# lampy: na hraně sjezdovky; kamery podle id
cx=conv(np.array([c[2] for c in cams])); lx=conv(np.array([l[0] for l in lamps]))
cameras=[dict(id=i,name=n,at=out([p])[0]) for (i,n,_),p in zip(cams,cx)]
d=sl[0]-sl[-1]; d/=np.hypot(*d); cameras.append(dict(id='serlich',name='Šerlišský mlýn – dolní stanice',at=out([sl[0]+d*18+np.array([d[1],-d[0]])*22])[0]))
L=[dict(at=out([p])[0],lights=l) for p,(_,l) in zip(lx,lamps)]
def dl(p,ks): return min(np.hypot(*(resample(g,3)-p).T).min() for k in ks for g in P.get(k,[np.zeros((2,2))]))
print('lampy: vzdálenost od své sjezdovky m',sorted(round(dl(p,l)) for p,(_,l) in zip(lx,lamps)))
for c in cameras: print('kamera',c['id'],c['name'],c['at'],'%.0f m n. m.'%H(c['at']))
# místa
pl=[]
def place(n,kind,la,lo,ele=None,station=None):
    p=np.array(geo.local(la,lo)); o=dict(name=n,kind=kind,at=out([p])[0],elevation=round(ele if ele else H(p)))
    if station: o['station']=station
    if abs(p).max()<HALF-20: pl.append(o)
    else: print('mimo desku:',n)
place('Velká Deštná','stanice',50.3031217,16.3964594,1105,'vrchol'); place('Luisino údolí','stanice',50.287003,16.38829,875,'stred'); place('Deštné','stanice',50.306667,16.351959,656,'dole')
place('Velká Deštná','vrchol',50.3015795,16.397839,1116); place('Malá Deštná','vrchol',50.315133,16.3967997,1090); place('Šerlich','vrchol',50.3304347,16.3817319,1027)
place('Maruša','vrchol',50.2941401,16.400291,1043); place('Kamenný vrch','vrchol',50.3279367,16.3592406,1037); place('Studený vrch','vrchol',50.2907772,16.372669,883)
place('Deštné v Orlických horách','obec',50.3049142,16.3505997); place('Zákoutí','obec',50.2993649,16.3778066); place('Jedlová','obec',50.2927443,16.3458679); place('Luisino údolí','obec',50.2870243,16.3874328)
place('Šerlišský mlýn','obec',50.3265689,16.3724107)
for e in osm():
    t=e['tags']
    if e['type']=='way' and t.get('name') =='Masarykova chata' and not any(p['name']=='Masarykova chata' for p in pl): pl.append(dict(name='Masarykova chata',kind='sluzba',at=out([e['xz'].mean(0)])[0],elevation=round(H(e['xz'].mean(0)))))
r=next(e['xz'] for e in osm() if e['type']=='way' and e['id']==1023790032).mean(0); pl.append(dict(name='Rozhledna Velká Deštná',kind='sluzba',at=out([r])[0],elevation=round(H(r))))
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=L,places=pl))
np.save(f'{RAW}/verejne-lampy.npy',conv(np.array(street)))
# běžky
tr=[]
DN={'novice':'modra','easy':'modra','intermediate':'cervena','advanced':'cerna'}
for e in osm():
    t=e['tags']
    if e['type']=='way' and 'nordic' in t.get('piste:type',''):
        g=e['xz']; ins=np.abs(g).max(1)<HALF; idx=np.where(ins)[0]
        for run in np.split(idx,np.where(np.diff(idx)>1)[0]+1) if len(idx) else []:
            if len(run)>1: tr.append(dict(name=t.get('piste:name') or t.get('name'),difficulty=DN.get(t.get('piste:difficulty')),grooming=t.get('piste:grooming'),line=out(g[run])))
write_json('bezky.json',dict(tracks=tr)); print('běžky: %d úseků, %.1f km v desce'%(len(tr),sum(length(np.array(t['line'])) for t in tr)/1000))
