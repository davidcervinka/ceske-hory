"""sit.json: skiareál Červenohorské sedlo. Kódy, názvy, barvy, délky a převýšení z tabulek areálu (vleky.html), geometrie z OSM ověřená podle ortofota ČÚZK 0,2 m/px a malované mapy areálu
(cervenohorskesedlo.eu/o-cervenohorskem-sedle). OSM má všech osm sjezdovek i s čísly. Areál počítá 1a a 2a od horní stanice lanovky až k dolní, proto vedou nahoře souběžně s 1 a 2 a ve scéně leží vedle nich.
Žlutá sjezdovka z tabulky (3 a 3a) je na malované mapě modrá, tedy lehká."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- tabulky areálu ----------
T=[[[re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',x))).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)]+re.findall(r'narocnost-(\w+)"',r) for r in re.findall(r'<tr>(.*?)</tr>',t,re.S)] for t in re.findall(r'<table class="vleky-table".*?</table>',open(f'{RAW}/vleky.html',encoding='utf8').read(),re.S)]
assert len(T)==2 and all(len(r)==5 for r in T[0]) and all(len(r)==8 for r in T[1])
m=lambda s: int(re.sub(r'\D','',s))
def jm(s): s=re.sub(r'^Sjezdovka \d\w? ','',s).replace('Lanová dráha','Lanovka').replace('jižní','Jižní'); return s[0].upper()+s[1:]
LAN={r[1].lower():dict(code=r[1],name=jm(r[2]),m=m(r[3])) for r in T[0]}
SJ={r[1]:dict(code=r[1],name=jm(r[3]),m=m(r[4]),prev=m(r[5]),dif={'red':'cervena','blue':'modra','yellow':'modra'}[r[7]]) for r in T[1]}

# ---------- lanovka a vleky ----------
#        čára, druh, rozteč dopočtených sloupů (None = sloupy z OSM); E v OSM není: krytý pás je vidět na ortofotu nad dolní stanicí SKI BAGu a délkou (60 m) i místem sedí na malovanou mapu
LIFT={'a':(way(205477444),'sedacka4',None),'b':(way(18945003),'poma',None),'c':(way(18945001),'kotva',None),'d':(way(205480672),'poma',None),'e':(np.array([[-264.,-127.],[-299.,-176.]]),'pas',None),
 'f':(way(317792854),'kotva',60),'g':(way(1049126530),'poma',40),'h':(way(317792855),'kotva',60)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(g,False) for k,(g,_,_) in LIFT.items()}; lifts=[]; lrows=[]
for k,(_,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=[] if kind=='pas' else pylons(g[[0,-1]] if gap else g,gap or 0,gap is None)
    if gap is None and kind!='pas' and len(py)<3: py=list(g[1:-1])      # sloupy nejsou v OSM samostatné body, ale čára se láme právě na nich
    lifts.append(dict(id='vlek:'+k,code=o['code'],name=o['name'],kind=kind,line=out(g[[0,-1]] if gap else g),pylons=out(py)))
    lrows.append((o['code'],o['name'],length3(g,dtm),o['m'],(length3(g,dtm)/o['m']-1)*100,H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
def bokem(g,uzly):
    """odsune čáru vpravo po směru jízdy; uzly = [(bod, o kolik metrů)], mezi nimi plynule"""
    g=resample(g,6); t=np.gradient(ndi.gaussian_filter1d(g,4,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    i=[nearest(g,p) for p,_ in uzly]; assert i==sorted(i),i
    w=ndi.gaussian_filter1d(np.interp(np.arange(len(g)),i,[d for _,d in uzly]),6,mode='nearest'); return g+w[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
top,dolni,pata=lift['a'][-1],lift['a'][0],lift['b'][0]                     # horní a dolní stanice lanovky, dolní stanice vleku B
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])
modra=join(D(564086528),D(558322875))                                       # od lanovky po rozcestí u vleku D a dál k dolní stanici
cervena=join(top[None],XZ('536,486 508,484 492,452 483,412 477,372 474,332 473,292 468,250 457,214 440,182'),cut(D(18947437),[440,182],D(18947437)[-1]))   # nahoře středem průseku podle ortofota, čára v OSM tam jde po východním kraji
padaky=join(cut(cervena,top,[196,-68]),XZ('176,-92 192,-114 211,-140 224,-182 233,-232 235,-300 236,-350 246,-395 254,-440 262,-490'),D(558322875)[-6:])
rozc=D(558322875)[0]
zluta=bokem(D(18944998),[([508,499],0),([250,470],0),([92,473],0),([60,410],-7),([-40,220],-15),([-89,125],-4),([-169,75],0)])   # čára v OSM jde podél vleku C po východním kraji průseku
P={
 '1':[bokem(join(cervena,pata[None]),[(top,0),([483,412],-5.5),([240,-10],-5.5),(pata,0)])],
 '1a':[bokem(padaky,[(top,0),([483,412],5.5),([240,-10],5.5),([192,-114],0),(dolni,0)])],
 '2':[bokem(cut(modra,modra[0],rozc),[(top,0),([370,440],-7),([115,150],-7),(rozc,-5)])],
 '2a':[bokem(modra,[(top,0),([370,440],7),([115,150],7),(rozc,5),([110,-180],0),(dolni,0)])],
 '3':[zluta,np.vstack([D(1049126540)[:-1],zluta[nearest(zluta,[88,470])]])],  # druhá větev je od horní stanice vleku C
 '3a':[D(558322874)],
 '4':[D(317792857)],
 '5':[join(lift['h'][-1][None],D(317792856))],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.45,'1a':.8,'2':.5,'2a':.82,'3':.62,'3a':.5,'4':.5,'5':.5}; NOTE={'1':'OSM, nahoře podle ortofota','1a':'OSM, osa podle ortofota','3':'OSM, osa podle ortofota','5':'OSM + začátek u vleku H'}
pistes=[]; rows=[]
for k,o in SJ.items():
    ls=[smooth(g,2.5) for g in P[k]]; L=[length3(g,dtm) for g in ls]; assert all(H(g[0])>H(g[-1]) for g in ls),k
    pistes.append(dict(id='sjezdovka:'+k,code=o['code'],name=o['name'],difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB[k]])))[0]))
    rows.append((o['code'],o['name'],L[0],sum(L[1:]),o['m'],(L[0]/o['m']-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),o['prev'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m (+další větve) / úředně  výška shora→dolů, převýšení (úředně)'); [print('  %-3s %-20s %4.0f (+%3.0f) / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f (%d)  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru'); [print('  %-3s %-26s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: jen Žlutá, malovaná mapa má reflektory pouze podél ní. Stožáry jsou vidět na ortofotu po východním kraji ----------
lamps=[dict(at=[x,z],lights=['sjezdovka:3']) for x,z in((-70.5,116.8),(-51.8,166),(-34,205.8),(-2.8,256.6),(27.5,307.2),(56.7,348.5),(87.2,396.3),(109.8,431.2),(134.4,478.9))]
# ---------- kamery: areál píše jen název místa. „Severní svahy“ místo neurčují, na mapě proto nejsou; u Žluté neříká, ve které její části kamera stojí ----------
cameras=[dict(id='sedacka',name='Sedačka, nástup',at=out([dolni+[-16,10]])[0])]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM, stanice podle ČHMÚ) ----------
place('Červenohorské sedlo','stanice',50.125009,17.154264,1010,'snih')
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z]))))
for n,x,z,e in(('Velký Klínovec',560,529,1167),('Červená hora',-1424,-2212,1333),('Šindelná hora',-1633,-407,1126),('Velký Klín',1751,-940,1177),('Malý Jezerník',2679,1810,1209),('Suchá hora',-2152,1095,1020)):
    if max(abs(x),abs(z))<HALF-40: misto(n,'vrchol',x,z,e)
misto('Hotel Červenohorské sedlo','sluzba',-117,-159); misto('Dolní stanice lanovky','sluzba',round(float(dolni[0])),round(float(dolni[1])))
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
