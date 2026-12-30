"""sit.json: Skiareál Benecko. Kódy, názvy, barvy, délky a převýšení z tabulek areálu (stav.json), geometrie z OSM.
Která čára je která sjezdovka, je podle mapy areálu (benecko.info/zima/skiareal-benecko/mapa-skiarealu, kreslená od západu, sever je na ní vlevo) a ortofota ČÚZK 0,4 m/px.
K areálu nepatří vleky Macher, Vyhlídka a Bára ani sjezdovky na Rychlově, v Mrklově a na Aldrově: v tabulkách ani na mapě areálu nejsou, proto bereme jen vyjmenované cesty."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- tabulky areálu ----------
T=json.load(open(f'{RAW}/stav.json',encoding='utf8'))['tags']
def tabulka(k,n):
    rows=[re.findall(r'<td[^>]*>(.*?)</td>',r,re.S) for r in re.findall(r'<tr[^>]*>(.*?)</tr>',T[k],re.S)][1:]; assert rows and all(len(r)==n for r in rows),k
    return [[re.search(r'images/(\w+)\.png',c)[1] if '<img' in c else re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',c))).strip() for c in r] for r in rows]
cislo=lambda s:int(re.match(r'\d+',s)[0]); jm=lambda s:s.replace(' - ',' – ')
BARVA={'state_blue':'modra','state_red':'cervena','state_red_black':'cerna'}                    # u mezistupně platí ta těžší
SJ={r[1]:dict(name=jm(r[2]),dif=BARVA[r[3]],prev=cislo(r[4]),m=cislo(r[7])) for r in tabulka('slopes_view_table',8)}
LAN={r[1].lower():dict(code=r[1],name=jm(r[2]),m=cislo(r[5])) for r in tabulka('lifts_view_table',6)}

# ---------- lanovky a vleky ----------
#     cesta v OSM, druh, rozteč dopočtených sloupů (None = sloupy z OSM). Pás J mapa areálu kreslí hned vedle K, na ortofotu i v OSM ale leží na louce u Krakonoše a jiný druhý pás tam není
LIFT={'a':(397679668,'kotva',None),'b':(152162920,'sedacka4',None),'c':(397679667,'poma',45),'d':(152369340,'poma',None),'f':(152369339,'poma',40),'g':(397679673,'poma',None),'h':(397679671,'poma',40),'i':(397679666,'poma',None),
 'j':(1480687213,'pas',None),'k':(397679655,'pas',None),'l':(397679670,'kotva',None),'n':(397679654,'pas',None),'o':(1480638098,'pas',None)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(way(w),False) for k,(w,_,_) in LIFT.items()}; lift['a']=np.vstack([[[-63.,594.8]],lift['a'][2:]])   # čára v OSM začíná uvnitř budovy u dolní stanice
lifts=[]; lrows=[]
for k,(w,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=[] if kind=='pas' else pylons(g[[0,-1]] if gap else g,gap or 0,gap is None)
    if kind!='pas' and gap is None and len(py)<3: py=[p for p in g[1:-1]]                         # sloupy nejsou v OSM samostatné body, ale čára se láme právě na nich
    lifts.append(dict(id='vlek:'+k,code=o['code'],name=o['name'],kind=kind,line=out(g[[0,-1]] if gap or kind=='pas' else g),pylons=out(py)))
    lrows.append((o['code'],o['name'],length3(g,dtm),o['m'],(length3(g,dtm)/o['m']-1)*100,H(g[0]),H(g[-1]),'' if kind=='pas' else '%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
D=lambda i: updown(way(i),True)
L0,L1=lift['l'][-1],lift['l'][0]
zvon1,zvon2=D(397679659),D(1050569298)
P={
 '1':join(D(397679653),way(1587581635)[1:]),
 '2':join(D(397679665),D(1480638097)),
 '4':D(397679662),'5':D(397679658),'6':D(397679664),'7':D(397679663),'8':D(397679661),
 '9a':zvon1,'9b':join(cut(zvon1,zvon1[0],zvon2[0]),zvon2),
 '10':D(1480687219),'14':D(1480638099),
 # Cinkáč: OSM vede 11 a 12 skrz remízky; na mapě areálu jdou obě po louce mezi vlekem a remízkem, 13 obchází remízek i chalupu ze severu
 '11':np.vstack([[L0],XZ('-365,-398 -372,-425 -371,-450 -376,-470 -388,-477 -412,-488 -445,-505 -480,-545 -515,-590 -550,-622'),[L1]]),
 '12':np.vstack([[L0],XZ('-349,-404 -355,-440 -365,-462 -374,-476 -395,-484 -412,-500 -430,-524 -450,-531 -464,-546 -468,-570 -479,-592 -497,-616 -530,-634'),[L1]]),
 '13':D(1011406070),
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.45,'2':.3,'4':.5,'5':.5,'6':.45,'7':.5,'8':.5,'9a':.35,'9b':.8,'10':.5,'11':.62,'12':.72,'13':.55,'14':.5}; NOTE={'9b':'OSM, nahoře společně s 9a','11':'podle mapy areálu a ortofota','12':'OSM, mimo remízek podle ortofota'}
pistes=[]; rows=[]
for k,o in SJ.items():
    l=smooth(P[k],1.5 if o['m']<=320 else 2.5,4 if o['m']<=200 else 6); assert H(l[0])>H(l[-1]),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=o['dif'],lines=[out(l)],label=out(at(l,np.array([LAB[k]])))[0]))
    L=length3(l,dtm); rows.append((k,o['name'],L,o['m'],(L/o['m']-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),o['prev'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení (úředně)'); [print('  %-3s %-26s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f (%d)  %s'%r) for r in rows]
print('LANOVKY  3D m / úředně, výška zdola→nahoru'); [print('  %-3s %-34s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: Kejnos a HSK. Značky světel na mapě areálu stojí podél lanovky a podél vleku; rozteč je odhad ----------
lamps=[]
def lampy(k,g,side,krok):
    g=resample(g,6); t=(g[-1]-g[0])/np.hypot(*(g[-1]-g[0])); n=np.array([-t[1],t[0]])
    for i in range(4,len(g)-2,krok): lamps.append(dict(at=out([g[i]+side*n])[0],lights=['sjezdovka:'+k]))
lampy('1',lift['b'],5,10); lampy('4',lift['c'],6,9)
# ---------- kamery: areál u nich píše jen název zařízení, ne stanici ----------
cameras=[]
# ---------- místa (souřadnice OSM) ----------
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z]))))
for n_,x,z,e in(('Přední Žalý',1513,631,1019),('Zadní Žalý',1235,-141,1036),('Jánský vrch',1022,-1709,925),('Aldrov',-2220,-1623,776),('Baba',-1313,-341,657)): misto(n_,'vrchol',x,z,e)
for n_,x,z in(('Benecko',-202,-258),('Štěpanická Lhota',-573,983),('Mrklov',376,1971),('Rychlov',-1339,282),('Vítkovice',-1411,-1659),('Horní Štěpanice',-948,2219)): misto(n_,'obec',x,z)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))

# ---------- běžky ----------
# Cesty kolem Benecka nemají v OSM uvedenou úpravu. Areál píše „Běžecké trasy na Benecku, směrem na Žalý, Rovinka i Mísečky upravujeme pravidelně jak pro klasiku, tak i skate“ (benecko.info/jak-to-u-nas-frci-3)
# a krkonose.eu/bezecky-lyzarsky-areal-benecko k tomu dává GPX: závodní okruhy u hotelu Kubát a cesta na Rovinku. Značku úpravy proto dostanou jen tyhle úseky, ostatní zůstávají bez ní.
OKRUHY=(38524243,44582163,98937459,150831078,150831083,164961479); ROVINKA=(92116258,92140620,92116268); ZALY=(164961478,151209168,150831081,44676620,44676621)
for e in osm():
    if e['type']=='way' and e['id'] in OKRUHY+ROVINKA+ZALY: e['tags'].setdefault('piste:grooming','classic;skating')
write_nordic(); f=json.load(open(f'{OUT}/bezky.json'))
zal=next(m['xz'] for e in osm() if e['type']=='relation' and e['id']==1348855 for m in e['members'] if m['ref']==576872795)
f['tracks'].append(dict(name='Žalská',difficulty=None,grooming='classic;skating',line=out(zal)))          # kus od okruhů k rozhledně je v OSM jen v relaci [Z] Žalská
write_json('bezky.json',f); print('upravovaných %.1f km v desce'%(sum(length(np.array(t['line'])) for t in f['tracks'] if t['grooming'] and re.search('classic|skating',t['grooming']))/1000))
