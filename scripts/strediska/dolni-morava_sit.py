"""sit.json: Dolní Morava. Čísla, názvy, obtížnost, délky a převýšení sjezdovek z tabulky areálu (provoz.html), písmena vleků a průběh tratí podle
zimní mapy areálu (dolnimorava.cz/mapy-zima), geometrie z OSM srovnaná s ortofotem ČÚZK. bezky.json: okruhy Dolní Moravy z relací OSM."""
import re,html,collections
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- tabulka areálu ----------
# smíšená obtížnost („lehká - střední“) jde do barvy té těžší části; stejné pravidlo má lib/strediska/dolni-morava.ts
DIF={'lehká':'modra','střední':'cervena','těžká':'cerna','lehká - střední':'cervena','střední - těžká':'cerna'}
SJ={}
for r in re.findall(r'<tr>(.*?)</tr>',open(f'{RAW}/provoz.html',encoding='utf8').read(),re.S):
    c=re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)
    if len(c)!=7 or 'class="diff' not in c[2]: continue
    k,n=html.unescape(c[1]).strip().split(' - ',1); SJ[k]=dict(name=n,dif=DIF[re.search(r'title="([^"]*)"',c[2])[1]],m=int(c[3]),prev=int(c[4]))
assert len(SJ)==11,list(SJ)

# ---------- lanovky a vleky ----------
#      název, druh, čára, rozteč dopočtených sloupů (None = sloupy z OSM). Délky areál uvádí jen u dětského vleku (120 m), v OSM má 92 m
b=way(28583998); LIFT={'a':('U Slona','sedacka4',way(93387892),None),'b':('Sněžník','sedacka4',np.vstack([way(1550299437)[:1],b]),None),'c':('Ondráš','kotva',way(313965733),62),'d':('Kamila','kotva',way(260110840),58),
 'e':('Slamník','poma',way(313965734),55),'f':('Dětský vlek','poma',way(1011031758),30),'g':('Pojízdný pás','pas',way(313965729),None),'h':('Pás Baby skiparku','pas',way(1016900827),None)}
lift={k:updown(v[2],False) for k,v in LIFT.items()}; lifts=[]; lrows=[]
for k,(name,kind,_,gap) in LIFT.items():
    g=lift[k]; py=[] if kind=='pas' else pylons(g,gap or 0,gap is None)
    if gap is None and kind!='pas': py=[p for p in py if np.hypot(*(g[[0,-1]]-p).T).min()>5]
    lifts.append(dict(id='vlek:'+k,code=k.upper(),name=name,kind=kind,line=out(g),pylons=out(py)))
    lrows.append((k.upper(),name,length3(g,dtm),H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
def posun(g,a,b,d,ramp=60):
    """mezi body a, b odsune čáru o d metrů vpravo po směru jízdy, s plynulým náběhem"""
    g=resample(g,6); i,j=nearest(g,a),nearest(g,b); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum((u-i)/r+(i==0),(j-u)/r+(j>=len(g)-1)),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
A0,A1,B0,B1,C0,C1,D1,E1=lift['a'][0],lift['a'][-1],lift['b'][0],lift['b'][-1],lift['c'][0],lift['c'][-1],lift['d'][-1],lift['e'][-1]
vyh=way(93387888)[-1]                                              # rozcestí u horní stanice U Slona
kam=D(148970365); hlava=D(148970364)                               # Kamila; společný začátek Sněžníku A a Vyhlídkové
slon=D(363653106); louka=D(487519187); sD=louka[nearest(louka,slon[-1]):]
P={
 # dole jde po téže louce Ondráš i Velký Slon: na mapě areálu vedou vedle sebe, Ondráš blíž ke kotvě
 '1':[join(louka[:2],XZ('-555,628 -640,612 -760,606 -870,606 -960,603'),C0[None])],
 '1a':[join(A1[None],nudge(slon,24),sD)],
 '1b':[D(399229773)],
 # Kamila a Sněžník A mají dole stejný svah, čáry jsou proto rozsunuté; Kamila blíž k vleku
 '2':[posun(join(posun(hlava,hlava[0],hlava[-1],5),D(399229774),kam),[-190,-335],kam[-1],-9)],
 '2a':[join(D1[None],XZ('-105,-364 -150,-354'),posun(cut(kam,[-200,-334],kam[-1]),[-200,-334],kam[-1],10))],
 '3':[join(nudge(join(D(148970366),D(399229776))),D(399229775))],
 '4':[join(E1[None],nudge(D(313965732)[:4],24),D(313965732)[4:]),D(313965731)],
 # OSM tu má jen šest bodů a dole jde lesem, osu proto vedu středem průseku podle ortofota
 '5a':[join(posun(hlava,hlava[0],hlava[-1],-5),XZ('340,-168 327,-158 299,-93 275,-37 250,11 222,60 190,100 154,137 101,173 65,221 46,270 45,318 61,355 85,378'),vyh[None])],
 '5b':[join(D(149105480),way(286340653))],
 '5c':[posun(join(way(460020619)[::-1],D(1550299368),D(363653112),sD[nearest(sD,D(363653112)[-1]):]),[-830,569],A0,10)],
 # samostatnou osu skiparku nemá OSM ani mapa areálu: čára vede loukou podél dětského vleku
 '6':[XZ('-291,-676 -325,-683 -372,-693')],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.45,'1a':.4,'1b':.42,'2':.4,'2a':.6,'3':.42,'4':.5,'5a':.62,'5b':.5,'5c':.42}
NOTE={'1':'OSM, dole rozsunuto','2':'OSM, dole rozsunuto','2a':'OSM, rozsunuto','5a':'OSM a ortofoto','6':'podél dětského vleku'}
pistes=[]; rows=[]
for k,o in SJ.items():
    ls=[smooth(g,2) for g in P[k]]; P[k]=ls; assert H(ls[0][0])>H(ls[0][-1]),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((k,o['name'],length3(ls[0],dtm),o['m'],H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),o['prev'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení / úředně'); [print('  %-3s %-18s %4.0f / %4d   %4.0f→%4.0f  %3.0f / %3d  %s'%r) for r in rows]
print('VLEKY  3D m  výška zdola→nahoru'); [print('  %-3s %-18s %4.0f   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: Kamila, lampy má mapa areálu v pruhu mezi kotvou a tratí; rozteč je odhad ----------
g=P['2a'][0]; g=resample(g[nearest(g,[-165,-340]):],6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]     # vpravo po směru jízdy = ke kotvě
lamps=[dict(at=out([g[i]+n[i]*16])[0],lights=['sjezdovka:2a']) for i in range(2,len(g)-4,8)]
# ---------- kamery: jen ty, u kterých web říká, kde stojí ----------
cameras=[dict(id=i,name=nm,at=[x,z]) for i,nm,x,z in(('stezka-v-oblacich','Stezka v oblacích',424,-178),('sjezdovka-b-dojezd','Sjezdovka B, dojezd',-545,-476),('mamutikuv-skipark','Mamutíkův skipark',-382,-672))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM a ČHMÚ) ----------
place('Slaměnka','stanice',50.150637,16.832543,1105,'stred')
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z]))))
for n,x,z,e in(('Slamník',1058,-756,1232),('Klepáč',-2344,-942,1144),('Chlum',1302,284,1118),('Babuše',2238,-1022,1245)): misto(n,'vrchol',x,z,e)
for n,x,z in(('Dolní Morava',-1130,560),('Horní Morava',-1452,343),('Velká Morava',-1422,2031)): misto(n,'obec',x,z)
misto('Stezka v oblacích','sluzba',424,-190); misto('Sky Bridge 721','sluzba',1285,88); misto('Větrný vrch','vrchol',-2522,2059,807)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))

# ---------- běžky ----------
def zjednodus(g,tol=1.2):
    if len(g)<3: return g
    a,b=g[0],g[-1]; v=b-a; L=np.hypot(*v); d=np.abs(v[0]*(g[:,1]-a[1])-v[1]*(g[:,0]-a[0]))/L if L>1e-6 else np.hypot(*(g-a).T); i=int(d.argmax())
    return np.vstack([zjednodus(g[:i+1],tol)[:-1],zjednodus(g[i:],tol)]) if d[i]>tol else g[[0,-1]]
# strojovou úpravu a název mají v OSM okruhy (relace, správce Dolní Morava), jednotlivé cesty v údolí žádnou úpravu uvedenou nemají
cesty={}
for e in osm():
    if e['type']=='relation' and e['tags'].get('piste:type')=='nordic':
        for m in e['members']:
            if 'xz' in m and len(m['xz'])>1: cesty.setdefault(m['ref'],dict(name=e['tags']['name'],grooming=e['tags'].get('piste:grooming'),g=m['xz']))
for e in osm():
    if e['type']=='way' and 'nordic' in e['tags'].get('piste:type',''): cesty.setdefault(e['id'],dict(name=None,grooming=e['tags'].get('piste:grooming'),g=e['xz']))
tr=[]; km=collections.Counter()
for u in cesty.values():
    g=u['g']; idx=np.where(np.abs(g).max(1)<HALF)[0]
    for run in np.split(idx,np.where(np.diff(idx)>1)[0]+1) if len(idx) else []:
        if len(run)>1: km[u['name']]+=length(g[run])/1000; tr.append(dict(name=u['name'],difficulty=None,grooming=u['grooming'],line=out(zjednodus(g[run]))))
write_json('bezky.json',dict(tracks=tr)); print('běžky v desce:',{k:round(v,1) for k,v in km.items()})
