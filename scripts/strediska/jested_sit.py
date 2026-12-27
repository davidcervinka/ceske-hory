"""sit.json: Skiareál Ještěd. Názvy, barvy a úřední čísla z tabulek areálu (lanovky.html, sjezdovky.html), geometrie z OSM.
Čísla sjezdovek v OSM jsou stará; přiřazení k dnešním je podle mapy areálu (skijested.cz/skiareal/mapa-arealu), délky a výšek."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- tabulky areálu ----------
def tabulka(f,n):
    s=open(f'{RAW}/{f}',encoding='utf8').read(); rows=[]
    for r in re.findall(r'<tr id="item_\d+">(.*?)</tr>',s,re.S):
        c=re.findall(r'<td[^>]*>(.*?)</td>',r,re.S); assert len(c)==n,(f,len(c))
        rows.append([re.search(r'/(\w+)\.png',x)[1] if '<img' in x else re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',x))).strip() for x in c])
    return rows
LAN={r[2].lower():dict(code=r[2],name=r[3],m=int(r[4]),dole=int(r[6]),nahore=int(r[7])) for r in tabulka('lanovky.html',9)}
SJ={r[2].lower():dict(code=r[2],name=r[3],dif={'xobtiaz1':'modra','xobtiaz2':'cervena','xobtiaz3':'cerna'}[r[1]],m=int(r[7]),nahore=int(r[9]),dole=int(r[10])) for r in tabulka('sjezdovky.html',11)}
jm=lambda s: s.replace(' - ',' – ')

# ---------- lanovky a vleky ----------
#        čára, druh, rozteč dopočtených sloupů (None = sloupy z OSM). H a I jsou vidět na ortofotu (H je i v OSM), J je odhad: v létě se uklízí, místo je podle mapy areálu, délka a výšky podle tabulky
LIFT={'a':(way(59838269),'sedacka4',None),'b':(way(135562072),'sedacka4',None),'c':(way(135562071),'poma',55),'d':(way(627125362),'poma',42),'e':(way(135561418),'sedacka2',None),
 'f':(way(132408562),'kotva',65),'g':(way(132408563),'kotva',None),'h':(way(229196738),'pas',None),'i':(np.array([[-1991.4,-472.],[-2013.7,-448.6]]),'pas',None),'j':(np.array([[-2041.4,-510.],[-2070.,-437.1]]),'poma',27)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(g,False) for k,(g,_,_) in LIFT.items()}
lifts=[]; lrows=[]
for k,(_,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=[] if kind=='pas' else pylons(g,gap or 0,gap is None)
    lifts.append(dict(id='vlek:'+k,code=o['code'],name=jm(o['name']),kind=kind,line=out(g[[0,-1]] if gap else g),pylons=out(py)))
    lrows.append((o['code'],jm(o['name']),length3(g,dtm),o['m'],H(g[0]),H(g[-1]),o['dole'],o['nahore'],'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
def posun(g,a,b,d,ramp=60):
    """mezi body a, b odsune čáru o d metrů vpravo po směru jízdy, s plynulým náběhem"""
    g=resample(g,6); i,j=nearest(g,a),nearest(g,b); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum((u-i)/r+(i==0),(j-u)/r+(j>=len(g)-1)),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
skalka=way(269070904)                                                  # výstup z lanovky Skalka
s10,s10b=D(269070908),D(269070907); s9=D(269070906); s11=D(269070909)
rozc=np.array([-2627.,190.]); spoj=np.array([-2885.,396.])            # kde se Stará Skalka připojí k Liberecké a kde ji zase opustí
beran=join(way(444511088),way(303504737)); beran=beran[:nearest(beran,[-2097,-437])+1]
P={
 '1':[join(skalka,nudge(join(D(1021597610),D(1021597609))))],
 '1a':[posun(nudge(D(1021597607)),spoj,rozc,7)],
 '2':[posun(nudge(D(269070903)),spoj,rozc,-7)],
 '2a':[D(269070894)],
 '3':[nudge(D(269070901))],
 '4':[nudge(D(269070902))],
 '5':[D(269070900)],
 '6':[beran],
 '7':[D(627125365)],
 '8':[D(269070905)],
 '9':[posun(s9,s9[0],[-2635,1235],7)],
 '10':[posun(join(s10,s11[nearest(s11,s10[-1]):nearest(s11,s10b[0])+1],s10b),s10[0],[-2635,1235],-7)],
 '11':[s11],
 '12':[np.array([[-2052.,-436.],[-2036.,-452.],[-2030.,-470.],[-2016.,-483.],[-1999.,-490.]])],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.62,'1a':.8,'2':.72,'2a':.5,'3':.55,'4':.45,'8':.35,'9':.62,'10':.55,'11':.5}
NOTE={'1a':'OSM, rozsunuto','2':'OSM, rozsunuto','9':'OSM, rozsunuto','10':'OSM, rozsunuto','6':'OSM: Beranova cesta','12':'odhad podle louky'}
pistes=[]; rows=[]
for k in SJ:
    o=SJ[k]; ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls
    pistes.append(dict(id='sjezdovka:'+k,code=o['code'],name=jm(o['name']),difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((o['code'],jm(o['name']),length3(ls[0],dtm),o['m'],H(ls[0][0]),H(ls[0][-1]),o['nahore'],o['dole'],NOTE.get(k,'OSM')))
klic=lambda p:(int(re.match(r'\d+',p['code'])[0]),p['code']); pistes.sort(key=klic); rows.sort(key=lambda r:klic({'code':r[0]}))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů (úředně)'); [print('  %-3s %-20s %4.0f / %4d   %4.0f→%4.0f (%d→%d)  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru'); [print('  %-3s %-20s %4.0f / %4d   %4.0f→%4.0f (%d→%d)  %s'%r) for r in lrows]

# ---------- večerní osvětlení: Nová Skalka (mapa areálu: řada lamp po straně u lanovky odshora až dolů; web: „plně osvícená“); rozteč je odhad ----------
g=resample(P['1'][0],6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]                 # vpravo po směru jízdy = k lanovce
lamps=[dict(at=out([g[i]+n[i]*20])[0],lights=['sjezdovka:1']) for i in range(4,len(g)-3,9)]
# ---------- kamery: areál uvádí jen stanici, u které stojí ----------
cameras=[dict(id=i,name=nm,at=out([p+np.array(d)])[0]) for i,nm,p,d in(('skalka-horni-stanice','Skalka, horní stanice',lift['a'][-1],(24,20)),('skalka-dolni-stanice','Skalka, dolní stanice',lift['a'][0],(24,-22)),
 ('jested-f10-dolni-stanice','F10, dolní stanice',lift['c'][0],(22,-14)),('plane','Pláně',lift['e'][-1],(20,-22)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
place('Liberec','stanice',50.769722,15.023889,398,'dole')
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z]))))
misto('Ještěd','vrchol',-3909,37,1012)                                # vysílač stojí přímo na vrcholu
for n,x,z,e in(('Černý vrch',-3612,574,950),('Černá hora',-4115,-2127,811),('Hlubocký hřeben',-1950,1936,851),('Javorník',2846,4627,684),('Císařský kámen',4593,2192,637),('Špičák',1979,555,462)): misto(n,'vrchol',x,z,e)
for n,x,z in(('Liberec',1295,-4145),('Horní Hanychov',-1645,-652),('Vesec',1796,-620),('Vratislavice nad Nisou',3982,-1170),('Šimonovice',893,2960),('Dlouhý Most',2610,2481),('Proseč pod Ještědem',-1620,3486),('Světlá pod Ještědem',-3852,2400),('Rašovka',402,3797)): misto(n,'obec',x,z)
misto('Pláně pod Ještědem','sluzba',-2640,1330); misto('Areál Vesec','sluzba',1890,770); misto('Obří sud Javorník','sluzba',2528,3536)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
# Vesecké okruhy mají v OSM jen povrch pro kolečkové lyže. Že je správce v zimě strojově upravuje, říká provozní řád areálu
# (arealvesec.cz/images/dokumenty/provozni-a-navstevni-rad.pdf: „v době jejich strojové úpravy“ je na tratě vstup zakázán). Kdy to dělá, nezveřejňuje.
# OSM má ještě stopy u Vratislavic (906770644 až 906770649). Kdo je upravuje a jestli vůbec, se nepodařilo dohledat, proto na mapě nejsou.
ves=[dict(t,name='Vesec',grooming='classic+skating') for t in json.load(open(f'{OUT}/bezky.json'))['tracks'] if all(1600<x<2250 and 250<z<1080 for x,z in t['line'])]
write_json('bezky.json',dict(tracks=ves)); print('Vesec: %d úseků, %.1f km'%(len(ves),sum(length(np.array(t['line'])) for t in ves)/1000))
