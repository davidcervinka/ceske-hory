"""sit.json: Skiareál Paseky nad Jizerou. Písmena, čísla, názvy, barvy a délky z tabulek areálu (stav.html), geometrie z OSM; která čára je která sjezdovka
podle mapy areálu (skipaseky.cz/images/skiareal/mapy/mapa_SITOUR_ski_paseky_2026_27.png, kreslená od jihovýchodu), jeho starší fotomapy
(images/skiareal/vecerni-lyzovani/mapa-vecerni-lyzovani.jpg; po zaměření podle osmi stanic vleků na ní čáry sedí s OSM na desítky metrů) a ortofota ČÚZK.
Dětské vleky mají v OSM ještě stará písmena a pojízdné pásy tam nejsou vůbec; čáry pásů jsou z ortofota, kde je vidět jejich krytý tunel. Areál Rejdice v severozápadním rohu desky je jiný, sem nepatří."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- tabulky areálu ----------
S=re.sub(r'<!--.*?-->','',open(f'{RAW}/stav.html',encoding='utf8').read(),flags=re.S)             # v komentáři zůstala stará souhrnná tabulka
def tabulka(nadpis,n):
    s=S[S.index(f'{nadpis}</h3>'):]; rows=[]
    for r in re.findall(r'<tr>(.*?)</tr>',s[:s.index('</table>')],re.S):
        c=re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)
        if c: assert len(c)==n,(nadpis,len(c)); rows.append([c[0]]+[re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',re.sub(r'<span.*?</span>','',x,flags=re.S)))).strip() for x in c[1:]])
    return rows
LAN={r[1]:dict(name=r[2],m=int(r[3])) for r in tabulka('Lanovky a lyžařské vleky',6)}
SJ={}
for r in tabulka('Sjezdovky',4): k,nm=re.match(r'(\d+)\. (.+)',r[1]).groups(); SJ[k]=dict(name=nm,m=int(r[2]),dif=re.search(r'sjezdovka-(modra|cervena|cerna)\.png',r[0])[1])

# ---------- lanovky a vleky ----------
#      čára, druh, rozteč dopočtených sloupů (None = sloupy z OSM)
LIFT={'A':(way(31912758),'sedacka4',None),'B':(way(45272632),'poma',50),'C':(way(45272640),'sedacka4',None),'D':(way(311095097),'poma',45),'E':(XZ('469,-198 489,-243'),'pas',None),'F':(XZ('386,245 382.5,201'),'pas',None)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(g,False) for k,(g,_,_) in LIFT.items()}; lifts=[]; lrows=[]
for k,(_,kind,gap) in LIFT.items():
    g=lift[k]; py=[] if kind=='pas' else pylons(g,gap or 0,gap is None)
    if kind!='pas' and gap is None and len(py)<5: py=[p for p in g[1:-1]]      # sloupy nejsou v OSM samostatné body, ale čára se láme právě na nich
    lifts.append(dict(id='vlek:'+k.lower(),code=k,name=LAN[k]['name'],kind=kind,line=out(g[[0,-1]] if gap else g),pylons=out(py)))
    lrows.append((k,LAN[k]['name'],length3(g,dtm),LAN[k]['m'],H(g[0]),H(g[-1]),'podle ortofota' if kind=='pas' else '%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
D=lambda i: updown(way(i),True)
A0,A1,C0,C1=(lift[k][i] for k in 'AC' for i in(0,-1)); D0=lift['D'][0]
s1,s2,s3,s4,s5=(D(i) for i in(1014028389,1014028388,1014028390,1014028391,1014028392))
dole=np.vstack([cut(s2,[230,232],[352,305]),[[374,322]],A0[None]])                                 # společný dojezd 1, 2 a 9 k lanovce Paseky
hreben=join(cut(D(1014028394),C1,[262,-553]),XZ('300,-551 332,-538'))                             # 7 a 8 jedou nahoře spolu k Bosně
P={
 '1':[join(cut(s1,A1,[230,232]),dole),XZ('-352,-196 -400,-172 -455,-150 -520,-146 -572,-150 -589,-128')],   # druhá čára je spojka od Potůčku pod lesem, na mapě areálu modře
 '2':[cut(s2,A1,[-32,-5])],                                                                      # dolů pokračuje po Zvoničce
 '3':[join(cut(s3,A1,[388,303]),A0[None])],
 '4':[join(C1[None],XZ('-168,-478 -152,-428 -128,-378 -104,-332 -80,-295'),cut(s4,[-55,-258],[217,-172]),cut(s5,[232,-164],[345,-105]),C0[None])],
 '5':[join(C1[None],XZ('-150,-478 -114,-428 -72,-392'),cut(s5,[-20,-360],[345,-105]),C0[None])],
 '6':[join(C1[None],XZ('-145,-514 -116,-495 -92,-463 -70,-428 -42,-402 -10,-389'),cut(D(1014028393),[28,-381],[372,-98]),C0[None])],   # u domů přejíždí pod lanovkou
 '7':[join(hreben,XZ('345,-512 332,-470 334,-415 344,-370 338,-320 340,-270 350,-225 366,-192 386,-162 388,-128'),C0[None])],       # OSM jde přes kraj remízku; podle fotomapy areálu a ortofota vede trať loukou vlevo od něj
 '8':[join(hreben,XZ('372,-508'),cut(D(1014028395),[420,-476],[524,-350]),XZ('512,-318 484,-284 456,-250 438,-214 420,-186 398,-166 394,-128 384,-100'),C0[None])],   # mapa areálu 2026/27: pod Pragovkou vlevo od pásu E; čára v OSM vede k vleku D
 '9':[join(A1[None],XZ('-402,-411 -372,-382 -322,-335 -272,-287 -238,-248 -205,-212 -165,-182 -125,-146 -92,-113 -66,-72 -44,-32 -12,14'),cut(s2,[45,60],[230,232]),dole)],   # mezi lanovkou a Víťovou, pod domy přejede pod lanovkou k Potůčku
 '10':[D(1014028397)],
 '11':[join(D(1014028396),cut(D(1014028395),[508,-240],D0))],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.42,'2':.6,'3':.5,'4':.42,'5':.5,'6':.5,'7':.72,'8':.6,'9':.3,'10':.5,'11':.5}
NOTE={'1':'OSM, dole společně s 9','2':'OSM po napojení na 9','4':'nahoře podle mapy areálu, dál OSM','5':'OSM','7':'nahoře OSM, dole podle ortofota','8':'nahoře OSM, dole podle mapy areálu','9':'nahoře podle ortofota a mapy areálu, dole OSM'}
pistes=[]; rows=[]
for k,o in SJ.items():
    ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls; l=ls[0]; assert all(H(x[0])>H(x[-1]) for x in ls),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=o['dif'],lines=[out(x) for x in ls],label=out(at(l,np.array([LAB[k]])))[0]))
    L=length3(l,dtm); rows.append((k,o['name'],L,o['m'],(L/o['m']-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení'); [print('  %-3s %-20s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f  %s'%r) for r in rows]
print('LANOVKY  3D m / úředně, výška zdola→nahoru'); [print('  %-3s %-22s %4.0f / %4d   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: jen Johanka; na mapě areálu jsou čtyři světla po jihovýchodní straně vleku B ----------
g=lift['B']; t=(g[-1]-g[0])/np.hypot(*(g[-1]-g[0])); lamps=[dict(at=out([p+np.array([-t[1],t[0]])*9])[0],lights=['sjezdovka:10']) for p in at(g[[0,-1]],np.array([.08,.36,.64,.92]))]
# ---------- kamery: jen ty, u kterých areál píše stanici (skipaseky.cz/cs/ski-areal/kamery) ----------
cameras=[dict(id=i,name=nm,at=out([p+np.array(d)])[0]) for i,nm,p,d in(('paseky-dole','LD Paseky, dolní stanice',A0,(16,10)),('pizar-dole','LD Pizár, dolní stanice',C0,(14,-12)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
def misto(n,kind,x,z,ele=None,**kw): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z])),**kw))
for n_,x,z,e in(('Bílá skála',-694,-1518,968),('Hvězda',-1351,-2275,959),('Javorník',-690,242,822),('Rejdický kopec',-1446,-294,817),('Hromovka',886,-1802,917),('Mechovice',873,-512,802)): misto(n_,'vrchol',x,z,e)
for n_,x,z in(('Paseky nad Jizerou',1031,92),('Rejdice',-1155,-1011),('Příchovice',-2451,-1755),('Havírna',1914,-865)): misto(n_,'obec',x,z)
misto('Bosna','sluzba',249,-645)
place('Příchovice','stanice',50.74645,15.35358,830,'stred')            # poloha stanice ČHMÚ z jejích metadat
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
