"""sit.json: Buková hora. Čísla, názvy a délky z tabulky na webu areálu (stav.html), geometrie z OSM, čísla tratí a písmena vleků podle mapy areálu
(skibukovka.cz/wp-content/uploads/2020/05/bukova_hora-cenkovice2014.jpg, kreslená z jihu: vlevo Čenkovice, vpravo Červená Voda) a z ortofota ČÚZK.
V OSM chybí 3a: cesta „K parkovišti“ 246514609 vede jinam, přes dnešní zástavbu; na mapě areálu má číslo 3a spodní větev Třebovské podél lanovky.
Vleky Nad parkovištěm, Vigona a Čenkovická (OSM 246508894, 246510594, 246510592) a sjezdovky u nich tu nejsou: areál je v tabulce stavu nevede, na jeho mapě jsou jen šedě, beze jména nebo jako D a 5."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- tabulky areálu ----------
S=open(f'{RAW}/stav.html',encoding='utf8').read(); tx=lambda s: re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>',' ',s))).strip()
SJ={}
for r in re.findall(r"<tr>(?:<tr>)?\s*(<td class='1'>.*?)</tr>",S,re.S):
    c=[tx(x) for x in re.findall(r"<td class='\d'>(.*?)</td>",r,re.S)]; SJ[c[1]]=dict(name=c[2],up=int(c[3].split()[0]),m=int(c[4].split()[0]))
# barvy v tabulce nejsou: slovem je má stránka Sjezdovky („červeno-modrá“ = červená), u 3a, 8, 9 a 10 jen mapa areálu
DIF={'1':'cervena','2':'modra','3':'cervena','3a':'modra','4':'modra','6':'modra','7':'modra','8':'modra','9':'modra','10':'modra'}
assert set(SJ)==set(DIF),set(SJ)^set(DIF)

# ---------- lanovky a vleky ----------
#      název, čára, druh, rozteč dopočtených sloupů (None = sloupy z OSM). Pás F v OSM není, na ortofotu je jeho rám mezi silnicí a dolní stanicí Třebovské. Délku areál píše jen u čtyřsedačky
LIFT={'A':('Lanová dráha Červená Voda – Buková hora',way(142305538),'sedacka4',None,1688),'B':('Lanová dráha Čenkovice – Buková hora',way(246502431),'sedacka2',None,None),'C':('Svitava',way(246502433),'kotva',None,None),
 'E':('Lyžařský vlek Kid park',way(279248104),'poma',45,None),'F':('Přibližovací pás',XZ('-1273.7,-257.1 -1264.6,-240.6'),'pas',None,None)}
lift={k:updown(v[1],False) for k,v in LIFT.items()}; lifts=[]; lrows=[]
for k,(name,_,kind,gap,m) in LIFT.items():
    assert name in tx(S).replace(' - ',' – '),name
    g=lift[k]; py=[] if kind=='pas' else pylons(g,gap or 0,gap is None)
    if kind!='pas' and gap is None and len(py)<4: py=list(g[1:-1]) if len(g)>4 else pylons(g,60,False)
    lifts.append(dict(id='vlek:'+k.lower(),code=k,name=name,kind=kind,line=out(g),pylons=out(py)))
    lrows.append((k,name,length3(g,dtm),m or '?',H(g[0]),H(g[-1]),len(py)))

# ---------- sjezdovky ----------
def bokem(g,uzly):
    """odsune čáru vpravo po směru jízdy; uzly = [(bod, o kolik metrů)], mezi nimi plynule"""
    g=resample(g,6); t=np.gradient(ndi.gaussian_filter1d(g,4,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    i=[nearest(g,p) for p,_ in uzly]; assert i==sorted(i),i
    w=ndi.gaussian_filter1d(np.interp(np.arange(len(g)),i,[d for _,d in uzly]),6,mode='nearest'); return g+w[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
A0,B0,C0=(lift[k][-1] for k in 'ABC')
vrch=D(142305537); rozc=vrch[-1]                                      # od čtyřsedačky k rozcestí, společné pro 1 a 2
dole=XZ('1344,557 1357,567')                                          # dojezd před budovou dolní stanice čtyřsedačky; OSM ji vede kolem budovy
ml=D(470496029); her=D(369095269)
P={
 '1':np.vstack([vrch,ml[1:],dole]),
 # Heroltická v OSM končí, kde se průseky spojí; podle mapy areálu vede až ke stanici, po jižním kraji společné louky
 '2':np.vstack([vrch,cut(her,rozc,[745,713]),XZ('814,685 881,670 949,665 1014,653 1089,637 1154,615 1224,592 1284,577 1335,570 1356,573')]),
 '3':D(246513601),
 '3a':XZ('-1014,-104 -1041,-111 -1066,-115 -1091,-129 -1121,-153 -1151,-172 -1181,-188 -1211,-201 -1236,-212 -1257,-222'),
 '4':D(246513603),
 '6':D(470496027),
 '7':D(470496024),
 '8':way(470508936),
 '9':join(way(470509599),way(470510841)),                             # prvních 76 m od dvojsedačky je po rovině, jinak dolů
 '10':D(470508937),
}
P['1']=bokem(P['1'],[(P['1'][0],0),(vrch[len(vrch)//2],-4),(rozc,-3),(ml[len(ml)//2],0),([881,650],-6),([1089,620],-8),([1320,548],0),(dole[-1],0)])
P['2']=bokem(P['2'],[(P['2'][0],0),(vrch[len(vrch)//2],4),(rozc,3),([600,745],0),([1356,573],0)])
P['7']=bokem(P['7'],[(P['7'][0],0),(P['7'][len(P['7'])//2],-9),(P['7'][-1],0)])   # vlek i louka vedou vedle sebe, na mapě areálu je sjezdovka na severní straně
LAB={'1':.42,'2':.5,'3':.45,'3a':.55,'4':.5,'6':.42,'7':.5,'8':.42,'9':.62,'10':.5}
NOTE={'1':'OSM + dojezd','2':'OSM + dojezd podle mapy areálu a ortofota','3a':'podle mapy areálu a ortofota'}
pistes=[]; rows=[]
for k,o in SJ.items():
    l=smooth(P[k],2.5); assert H(l[0])>H(l[-1]),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=DIF[k],lines=[out(l)],label=out(at(l,np.array([LAB[k]])))[0]))
    L=length3(l,dtm); rows.append((k,o['name'],L,o['m'],(L/o['m']-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),o['up'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení / úředně'); [print('  %-3s %-42s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f / %3d  %s'%r) for r in rows]
print('LANOVKY  3D m / úředně, výška zdola→nahoru, sloupů'); [print('  %-2s %-42s %4.0f / %s   %4.0f→%4.0f  %d'%r) for r in lrows]

# ---------- kamery: jen ty, u kterých areál píše vlek a stanici (skibukovka.cz/cz/novinky/kamery) ----------
cameras=[dict(id=i,name=nm,at=out([lift[k][j]+np.array(d)])[0]) for i,nm,k,j,d in(('svitavska-dole','Svitavská, nástup','C',0,(8,-8)),('svitavska-nahore','Svitavská, výstup','C',-1,(-30,-24)),('trebovska-nahore','Třebovská, výstup','B',-1,(-10,-10)))]
# ---------- místa (souřadnice OSM) ----------
for n,k in(('Buková hora','vrchol'),('Jeřáb','vrchol'),('Na planiskách','vrchol'),('Strážka','vrchol'),('Čenkovice','obec'),('Mlýnický Dvůr','obec'),('Valteřice','obec'),('Orličky','obec'),('Heroltice','obec')):
    e=next(e for e in osm() if e['tags'].get('name')==n and 'xz' in e and e['type']=='node' and (e['tags'].get('natural')=='peak' if k=='vrchol' else e['tags'].get('place') in('village','hamlet')))
    if abs(e['xz']).max()<HALF-20: pl.append(dict(name=n,kind=k,at=out([e['xz']])[0],elevation=round(float(e['tags']['ele']) if k=='vrchol' else H(e['xz']))))
    else: print('mimo desku:',n)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=[],places=pl))
write_nordic()
