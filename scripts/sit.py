"""Pomocníci pro scripts/strediska/<středisko>_sit.py: práce s čarami z OSM, posun do průseku, sloupy, místa, běžecké trasy."""
from common import *
import forest as _f
dtm,can,known=rasters(); forest=_f.current_forest()
H=lambda p: float(sample(dtm,np.atleast_2d(p))[0])
def updown(g,down): g=np.asarray(g); return g if (H(g[0])>H(g[-1]))==down else g[::-1]
def nearest(g,p): return int(np.hypot(*(g-np.asarray(p)).T).argmin())
def cut(g,a,b): g=resample(g,4); i,j=nearest(g,a),nearest(g,b); return g[i:j+1] if i<=j else g[j:i+1][::-1]
def smooth(g,sig=2.5,step=6):
    g=resample(g,step); 
    if len(g)<5: return g
    pad=2*g[0]-g[1:9][::-1],2*g[-1]-g[-9:-1][::-1]; q=np.vstack([pad[0],g,pad[1]]); q=ndi.gaussian_filter1d(q,sig,axis=0,mode='nearest')[len(pad[0]):-len(pad[1])]
    q[0],q[-1]=g[0],g[-1]; return q
def join(*gs): return np.vstack([gs[0]]+[g[1:] if np.hypot(*(g[0]-p[-1]))<1 else g for p,g in zip(gs,gs[1:])])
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
def at(g,u): s=np.r_[0,np.cumsum(np.hypot(*np.diff(g,axis=0).T))]; return np.c_[np.interp(u*s[-1],s,g[:,0]),np.interp(u*s[-1],s,g[:,1])]
def out(g,nd=1): return [[round(float(x),nd),round(float(z),nd)] for x,z in g]
pyl=np.array([e['xz'] for e in osm() if e['tags'].get('aerialway')=='pylon'])
def pylons(g,gap,real=True):
    if real: return [p for p in g if np.hypot(*(pyl-p).T).min()<1]
    n=max(2,round(length(g)/gap)); return list(at(np.asarray(g),np.linspace(0,1,n+1)[1:-1]))
pl=[]
def place(n,kind,la,lo,ele=None,station=None):
    p=np.array(geo.local(la,lo)); o=dict(name=n,kind=kind,at=out([p])[0],elevation=round(ele if ele else H(p)))
    if station: o['station']=station
    if abs(p).max()<HALF-20: pl.append(o)
    else: print('mimo desku:',n)
def write_nordic():
    """běžecké trasy z OSM uvnitř desky → bezky.json"""
    tr=[]
    DN={'novice':'modra','easy':'modra','intermediate':'cervena','advanced':'cerna'}
    for e in osm():
        t=e['tags']
        if e['type']=='way' and 'nordic' in t.get('piste:type',''):
            g=e['xz']; ins=np.abs(g).max(1)<HALF; idx=np.where(ins)[0]
            for run in np.split(idx,np.where(np.diff(idx)>1)[0]+1) if len(idx) else []:
                if len(run)>1: tr.append(dict(name=t.get('piste:name') or t.get('name'),difficulty=DN.get(t.get('piste:difficulty')),grooming=t.get('piste:grooming'),line=out(g[run])))
    write_json('bezky.json',dict(tracks=tr)); print('běžky: %d úseků, %.1f km v desce'%(len(tr),sum(length(np.array(t['line'])) for t in tr)/1000))
