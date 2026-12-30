"""sit.json: Skiareál Herlíkovice – Bubákov. Kódy, názvy, barvy a úřední čísla z tabulek areálu (stav.html), geometrie z OSM.
Čísla sjezdovek a písmena vleků v OSM neplatí (jsou stará); přiřazení je podle mapy areálu (herlikovice.cz/zima/mapa-arealu), délek a převýšení."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- tabulky areálu ----------
def tabulka(nadpis,n):
    s=open(f'{RAW}/stav.html',encoding='utf8').read(); s=s[s.index(f'<caption>{nadpis}</caption>'):]; rows=[]
    for r in re.findall(r'<tr>(.*?)</tr>',s[:s.index('</table>')],re.S):
        c=re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)
        if c: assert len(c)==n,(nadpis,len(c)); rows.append([re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',x))).strip() for x in c])
    return rows
cislo=lambda s:int(re.match(r'\d+',s.replace(' ',''))[0]); jm=lambda s: s.replace(' - ',' – ')
BARVA={'lehká':'modra','lehká - střední':'cervena','střední':'cervena','střední - těžká':'cerna','těžká':'cerna'}      # u mezistupňů platí ta těžší
LAN={r[1].lower():dict(code=r[1],name=r[2],m=cislo(r[5])) for r in tabulka('Lanovky a vleky',6)}
SJ={r[1].lower():dict(code=r[1],name=r[2],dif=BARVA[r[3]],prev=cislo(r[4]),m=cislo(r[6])) for r in tabulka('Sjezdovky',7)}

# ---------- lanovky a vleky ----------
#        cesta v OSM, druh, rozteč dopočtených sloupů (None = sloupy z OSM). K je krátká kabinková lanovka přes Labe; kabinky scéna kreslit neumí, jezdí na ní sedačky
LIFT={'a':(28900646,'sedacka4',None),'b':(28994543,'kotva',75),'c':(28994527,'kotva',75),'e':(28994532,'sedacka4',None),'f':(1036648933,'poma',65),'h':(28994537,'poma',75),'k':(384174214,'sedacka4',None)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(way(w),False) for k,(w,_,_) in LIFT.items()}
lifts=[]; lrows=[]
for k,(w,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=pylons(g,gap or 0,gap is None)
    lifts.append(dict(id='vlek:'+k,code=o['code'],name=jm(o['name']),kind=kind,line=out(g[[0,-1]] if gap else g),pylons=out(py)))
    lrows.append((o['code'],jm(o['name']),length3(g,dtm),o['m'],H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
def posun(g,a,b,d,ramp=60):
    """mezi body a, b odsune čáru o d metrů vpravo po směru jízdy, s plynulým náběhem"""
    g=resample(g,6); i,j=nearest(g,a),nearest(g,b); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum((u-i)/r+(i==0),(j-u)/r+(j>=len(g)-1)),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
B=lambda *p: np.array(p,float)
top={k:g[-1] for k,g in lift.items()}; bot={k:g[0] for k,g in lift.items()}; dolu={k:g[::-1] for k,g in lift.items()}
s1,s2,p2=D(28988733),D(28994536),D(28994540); cesta=D(28994528); s6=D(28994531); s7=D(28994539); s9=D(152162919); k4=D(151990185)
# Rodinná a Akademická sdílejí dole jednu louku: vlek MAX vede po jejím severním kraji, sedačka po jižním
rodinna=posun(s1,[-215,-440],s1[-1],24,120)
sport=join(nudge(cut(s2,s2[0],p2[0]),18,60),p2[:-1],B([-128,-424],[-100,-418],[-60,-419]))
odbocka=nearest(cesta,[-316,208])                                     # tady se z Lyžařské cesty odbočuje k Bubákovu, silnička pokračuje k Pětistovce
P={
 '1':[rodinna],
 '2':[sport],
 '3':[posun(join(top['b'][None],dolu['b'][1:]),[-240,-467],[300,-474],14,40)],
 '4':[join(top['c'][None],nudge(join(D(151990178),D(151990195),D(28994530)),12,45))],
 '4a':[join(k4,D(151988453),cut(D(28994526),[372,-398],[600,-427])),join(B([494,-435]),D(1036796496)[1:])],
 '5':[join(cesta[:odbocka+1],B([-290,222],[-250,240]),top['h'][None])],
 '6':[join(top['h'][None],B([-190,222]),cut(cesta,[-165,212],cesta[-1]),s6[:nearest(s6,[366,204])+1],B([392,232],[430,246],[500,254],[560,259]),bot['h'][None]),D(151990194)],
 '7':[join(top['e'][None],posun(dolu['e'],dolu['e'][0],dolu['e'][-1],20)[5:nearest(resample(dolu['e'],6),[440,276])],s7),D(1050569296),B([587,267],[610,283],[646,289])],
 '8':[join(top['h'][None],np.c_[np.linspace(-150,520,40),np.interp(np.linspace(-150,520,40),dolu['h'][:,0],dolu['h'][:,1])*.5+np.interp(np.linspace(-150,520,40),dolu['e'][:,0],dolu['e'][:,1])*.5],bot['h'][None])],
 '9':[join(top['e'][None],B([-180,306],[-140,320],[-60,325],[40,324],[110,330],[170,350]),cut(s9,[212,369],s9[-1]))],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.36,'2':.4,'3':.55,'4':.5,'4a':.55,'5':.45,'6':.62,'7':.72,'8':.42,'9':.55}
NOTE={'1':'OSM, dole odsunuto od Akademické','2':'OSM, konec po Rodinné','3':'podle vleku MAX a mapy areálu','6':'OSM, konec k vleku 800 podle mapy areálu','7':'nahoře podél lanovky, dole OSM','8':'mezi lanovkou a vlekem podle mapy areálu','9':'nahoře podle mapy areálu, dál OSM'}
pistes=[]; rows=[]
for k in SJ:
    o=SJ[k]; ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls
    pistes.append(dict(id='sjezdovka:'+k,code=o['code'],name=jm(o['name']),difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((o['code'],jm(o['name']),length3(ls[0],dtm),o['m'],(length3(ls[0],dtm)/o['m']-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),o['prev'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů, převýšení (úředně)'); [print('  %-3s %-15s %4.0f / %4d (%+3.0f %%)  %4.0f→%4.0f  %3.0f (%d)  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru'); [print('  %-3s %-32s %4.0f / %4d   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: Pětistovka (mapa areálu: lampy po severozápadní straně odshora až dolů; web: „osvětlená sjezdovka“); rozteč je odhad ----------
g=resample(P['4'][0],6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[t[:,1],-t[:,0]]                 # vlevo po směru jízdy = severozápad
lamps=[dict(at=out([g[i]+n[i]*16])[0],lights=['sjezdovka:4']) for i in range(4,len(g)-3,9)]
# ---------- kamery: areál uvádí jen stanici, u které stojí ----------
cameras=[dict(id=i,name=nm,at=out([p+np.array(d)])[0]) for i,nm,p,d in(('zaly-nahore','Žalý, horní stanice',top['a'],(18,18)),('bubakov-nahore','Bubákov, horní stanice',top['e'],(-14,20)),
 ('zaly-dole','Žalý, dolní stanice',bot['a'],(-16,22)),('bubakov-dole','Bubákov, dolní stanice',bot['e'],(16,-16)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
def misto(n,kind,x,z,ele=None,**kw): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z])),**kw))
for n_,x,z,e in(('Přední Žalý',-1252,-348,1019),('Zadní Žalý',-1530,-1121,1036),('Herlíkovický Žalý',1301,-2458,958),('Strážná hůra',1892,-161,825),('Kněžický vrch',-210,2033,709),('Sovinec',-1411,1386,765)): misto(n_,'vrchol',x,z,e)
for n_,x,z in(('Herlíkovice',470,-700),('Bubákov',1010,330),('Strážné',1683,-1081),('Benecko',-2250,-1230),('Hořejší Vrchlabí',1320,1221),('Křížovky',-1259,1058)): misto(n_,'obec',x,z)
misto('Möhwaldova bouda','sluzba',-570,273)
# teploměry areálu jsou u kamer; výšky podle jeho interaktivní mapy
for c,e,st in((cameras[0],1009,'stred'),(cameras[3],556,'dole')): misto(c['name'],'stanice',*c['at'],e,station=st)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
