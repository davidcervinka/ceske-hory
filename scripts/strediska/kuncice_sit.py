"""sit.json: SKI Kunčice. Čísla, názvy, barvy a délky z dat na webu areálu (stav.html, atribut data-page). Která čára je která sjezdovka, říká interaktivní mapa areálu
(skikuncice.cz/mapa-arealu, pohled od východu, sever je na ní vpravo) porovnaná s remízky na ortofotu ČÚZK 0,2 m/px. Čáry v OSM jsou skoro všechny beze jména a dvě jména se s areálem rozcházejí:
„Severní“ 1149931224 vede severně od remízku a je lehká, u areálu je to Klopená (7); jeho Severní (6) je bezejmenná střední 1149931226 mezi remízkem a řadou stromů. „Baletka“ 1247655938 je u areálu spodek Objízdné (3).
Vlek H130 (564123850) na ortofotu stojí, ale areál ho nevypisuje ani na mapě, proto tu není. Stříbrnice a Kraličák na jihozápadě desky jsou jiné areály, proto bereme čáry jen podle id."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- úřední údaje ----------
DATA=json.loads(html.unescape(re.search(r'data-page="([^"]*)"',open(f'{RAW}/stav.html',encoding='utf8').read())[1]))['props']
SJ={s['number']:dict(name=s['name'],dif={'blue':'modra','red':'cervena'}[s['difficulty']['value']],m=s['length_m'],dh=s['elevation_m']) for s in DATA['slopes']}
DEL={l['name']:l['length_m'] for l in DATA['lifts']}

# ---------- lanovka a vleky ----------
T=updown(way(564123848),False); HA=updown(way(564123849),False)
# Dětské vleky v OSM ani na letním ortofotu nejsou. Kde stojí, ukazuje jen mapa areálu: na louce mezi vlekem Hájovna a lesem, rovnoběžně s vlekem. Délky jsou úřední, poloha je odhad na desítky metrů.
u=(HA[-1]-HA[0])/np.hypot(*(HA[-1]-HA[0])); vedle=lambda x,z,m: np.array([[x,z],np.array([x,z])+u*m])
#    kód: název, jméno v datech areálu, druh, čára, sloupy. Písmena areál nemá, jsou to naše zkratky. U vleku Hájovna jsou sloupy odečtené z ortofota
LIFT={'T':('Lanová dráha Triangl','Lanová dráha','sedacka4',T,pylons(T,0)),
 'H':('Vlek Hájovna','Vlek Hájovna','poma',HA,XZ('204,565 131,509 57,453 2,409 -51,368 -113,321')),
 'L':('Dětský lanový vlek','Dět. vlek','poma',vedle(184,637,96),[]),'D':('Dětský vlek','Dětský vlek','poma',vedle(188,602,49),[]),'P':('Dětský pás','Dětský pás','pas',vedle(208,656,24.5),[])}
assert {v[1] for v in LIFT.values()}==set(DEL),DEL
lifts=[]; lrows=[]
for k,(name,web,kind,g,py) in LIFT.items():
    if k=='T' and len(py)<4: py=[p for p in g[1:-1]]                                            # sloupy v OSM nejsou samostatné body, čára se ale láme právě na nich
    lifts.append(dict(id='vlek:'+k.lower(),code=k,name=name,kind=kind,line=out(g),pylons=out(py)))
    L=length3(g,dtm); lrows.append((k,name,L,DEL[web],(L/DEL[web]-1)*100,H(g[0]),H(g[-1]),len(py)))

# ---------- sjezdovky ----------
D=lambda i: updown(way(i),True); T0,T1=T[-1],T[0]; H0=HA[-1]                                     # T0 a H0 nahoře, T1 dole
P={
 '1':('ortofoto a mapa areálu',np.vstack([H0,XZ('-190,276 -152,314 -108,356 -60,398 -12,436 24,453 58,467 94,497 128,530 164,558 200,577 230,592 251,604')])),   # mezi vlekem a lesem
 '2':('OSM',D(1149931228)),
 '3':('OSM, zatáčka podle ortofota',np.vstack([D(1247655939)[:-1],XZ('-138,256 -122,281 -101,293 -76,290 -48,273 -18,257 22,244 62,233 106,221'),D(1247655938)[-1:],T1])),
 '4':('OSM',D(1149931227)),
 '5':('OSM',np.vstack([T0,cut(D(1149931225),[-225,-66],[32,31]),D(1247655940)[1:]])),
 # Obě severní sjezdovky v OSM končí u dolní stanice vleku H130. Na mapě areálu se vracejí po louce k lanovce, západně od Hospody U Rumařů; tak vychází i úřední délky. Klopená je o pár metrů posunutá na sever, OSM ji vede přes koruny smrků.
 '6':('OSM, dojezd podle mapy areálu',np.vstack([T0,cut(D(1149931226),[-225,-66],[150,5]),XZ('192,20 209,44 209,80 211,115 220,143 239,163'),T1])),
 '7':('OSM, dojezd podle mapy areálu',np.vstack([T0,XZ('-218,-68 -196,-74 -171,-74 -145,-92 -108,-114 -60,-124 -10,-116'),cut(D(1149931224),[30,-95],[212,-8]),XZ('229,24 224,64 219,102 224,136 242,160'),T1])),
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.42,'2':.55,'3':.42,'4':.5,'5':.47,'6':.42,'7':.4}
pistes=[]; rows=[]
for k,o in SJ.items():
    note,g=P[k]; l=smooth(g,2.2); P[k]=l; assert H(l[0])>H(l[-1]),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=o['dif'],lines=[out(l)],label=out(at(l,np.array([LAB[k]])))[0]))
    L=length3(l,dtm); rows.append((k,o['name'],L,o['m'],(L/o['m']-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),o['dh'],note))
print('\nSJEZDOVKY  číslo název 3D m / úředně  výška shora→dolů  převýšení / úředně'); [print('  %-2s %-10s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f / %3d  %s'%r) for r in rows]
print('LANOVKA A VLEKY  3D m / úředně, výška zdola→nahoru'); [print('  %-2s %-22s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  sloupů %d'%r) for r in lrows]

# ---------- večerní osvětlení: jezdí se jen na Večerní (4), na mapě areálu je žlutě. Kde stojí stožáry, areál neuvádí, řada podél jižního kraje je odhad ----------
g=resample(P['4'],6); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
lamps=[dict(at=out([g[i]+17*np.array([-t[i,1],t[i,0]])])[0],lights=['sjezdovka:4']) for i in range(6,len(g)-6,9)]
# ---------- kamery: místo podle názvu a podle mapy areálu. „Lyžařská škola“ je na ní u východního parkoviště, to nejde dohromady, proto ji nekreslíme ----------
cameras=[dict(id=i,name=nm,at=[float(x),float(z)]) for i,nm,x,z in(('triangl-dole','Dolní stanice lanovky Triangl',T1[0].round()-14,T1[1].round()+12),('triangl-nahore','Horní stanice lanovky Triangl',T0[0].round()-12,T0[1].round()+10),('triangl-parkoviste','Parkoviště u Trianglu',300,118),('hajovna','Areál Hájovna',282,612))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa: souřadnice a výšky z OSM ----------
place('Kunčická hora','vrchol',50.204607,16.9403907,943); place('Kuní hora','vrchol',50.1994631,16.9608872,931); place('Stolec','vrchol',50.209533,16.9704816,1034); place('Starý kopec','vrchol',50.1907678,16.9683975,830)
place('Kunčice','obec',50.1880242,16.9413281); place('Stříbrnice','obec',50.1791734,16.9015875); place('Nová Seninka','obec',50.1996323,16.9099133)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
# Běžecké trasy z OSM nekreslíme: v desce je z nich strojově upravovaných jen půl kilometru u Kraličáku a stopa od horní stanice Trianglu, o které píše areál, v OSM chybí.
