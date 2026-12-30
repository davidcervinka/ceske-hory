"""sit.json: Ski Karlov. Čísla, názvy, barvy a délky z karet na webu areálu (stav.html), která čára je která sjezdovka z mapy areálu
(skikarlov.cz/data/files/skikarlov-mapa-zima-2024.jpeg, kreslená ze severu, východ je na ní vlevo) a z ortofota ČÚZK 0,4 m/px.
Názvy v OSM se s areálem rozcházejí: „Rodinná“ 562398662 je u areálu Vyhlídková (11a), „Karlov - Praděd“ 146508068 a bezejmenná 561453216 jsou Slunečná (7),
Roháč Express má v OSM šest sedaček, areál píše čtyři. K areálu nepatří Pawlin, Minerva, Orbit (na mapě areálu jen šedě a beze jména) ani Kopřivná, proto je bereme jen podle id cesty."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- karty na webu areálu ----------
S=open(f'{RAW}/stav.html',encoding='utf8').read(); CUT=S.index('id="snippet-lifts-slopes"')
def karty(s):
    for k in s.split('class="accordion__item"')[1:]:
        t=[html.unescape(re.sub(r'\s+',' ',re.sub('<[^>]+>',' ',x))).strip() for x in re.findall(r'<div class="col-md-6[^"]*">(.*?)</div>',k,re.S)]
        jm=[html.unescape(x).strip() for x in re.findall(r'<strong>([^<]*)</strong>',k.split('accordion__item-content')[0])]; yield jm,dict(zip(t[::2],t[1::2]))
SJ={}
for jm,o in karty(S[S.index('id="snippet-slopes-slopes"'):CUT]): SJ[jm[0]]=dict(name=re.sub(r' - ',' – ',jm[1]),dif={'Lehká':'modra','Střední':'cervena','Těžká':'cerna'}[o['Náročnost']],m=int(re.sub(r'\D','',o['Délka'])))
LAN={jm[0]:dict(name=re.sub(r' - ',' – ',jm[1])) for jm,o in karty(S[CUT:S.index('id="mapy-ke-stazeni"')])}

# ---------- lanovky a vleky ----------
#      čára, druh, rozteč dopočtených sloupů (None = sloupy z OSM). Pásy C, H a I v OSM nejsou, jejich kryté tunely jsou vidět na ortofotu: C u Myšáku, H a I po stranách cvičné louky u Karlov Ski Expressu, I je na mapě areálu ten západnější
LIFT={'A':(way(253144501),'poma',45),'B':(way(253144497),'sedacka4',None),'C':(XZ('990,138 996,165'),'pas',None),'D':(way(49857806),'kotva',None),'E':(way(253144495),'sedacka4',None),
 'F':(way(670971999),'sedacka4',None),'H':(XZ('467,109 457.5,131'),'pas',None),'I':(XZ('450.5,96 433.5,130.5'),'pas',None),'J':(way(253144498),'sedacka2',None)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(g,False) for k,(g,_,_) in LIFT.items()}; lifts=[]; lrows=[]
for k,(_,kind,gap) in LIFT.items():
    g=lift[k]; py=[] if kind=='pas' else pylons(g[[0,-1]] if gap else g,gap or 0,gap is None)
    if kind!='pas' and gap is None and len(py)<5: py=[p for p in g[1:-1]]      # sloupy nejsou v OSM samostatné body, ale čára se láme právě na nich
    lifts.append(dict(id='vlek:'+k.lower(),code=k,name=LAN[k]['name'],kind=kind,line=out(g[[0,-1]] if gap else g),pylons=out(py)))
    lrows.append((k,LAN[k]['name'],length3(g,dtm),H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM') if kind!='pas' else 'podle ortofota'))

# ---------- sjezdovky ----------
def bokem(g,uzly):
    """odsune čáru vpravo po směru jízdy; uzly = [(bod, o kolik metrů)], mezi nimi plynule"""
    g=resample(g,6); t=np.gradient(ndi.gaussian_filter1d(g,4,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    i=[nearest(g,p) for p,_ in uzly]; assert i==sorted(i),i
    w=ndi.gaussian_filter1d(np.interp(np.arange(len(g)),i,[d for _,d in uzly]),6,mode='nearest'); return g+w[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
B0,D0,E0,F0=(lift[k][-1] for k in 'BDEF'); dole=np.array([[963.,150.]])                     # dojezd Myšáku je mezi dřevěnými zábranami vedle stanice
nahore=XZ('706,597 740,588')                                                                 # od lanovky Myšák po hřebeni na východ, společné pro 1, 2 a 3
family=way(266118927); family=updown(family,True); fam=cut(family,[830,577],[985,200])
rukav=cut(D(327072828),[820,576],[1007,222])
vyhl=D(562398662)                                                                            # od lanovky Roháč Express obloukem po západním kraji louky
cesta=XZ('380,655 366,628 340,623 306,634 270,638 240,635')                                  # po lesní cestě mezi oběma lesíky k Roháči
dojezd=XZ('372,186 410,174 445,157 482,139 518,124 538,117')
P={
 '1':np.vstack([B0,nahore,fam,[[975,178]],dole]),
 '2':np.vstack([B0,nahore,nudge(rukav),[[990,190],[973,170]],dole]),
 '3':np.vstack([B0,nahore,XZ('768,573 788,532 812,488 838,440 862,394 888,345 915,290 935,240 950,200'),dole]),
 '4':XZ('602,618 621,602 643,550 661,500 697,400 732,300 757,225 766,182 765,155'),            # mezi vlekem a lesem na východ od něj
 '5':np.vstack([[[600,622]],nudge(cut(D(49857807),[566,600],[658,187])),XZ('684,170 718,160 762,155')]),
 '6':np.vstack([E0,XZ('418,645 430,600 440,555 452,508 465,460 477,412 490,365 502,318 513,272 524,232 535,198 545,165 552,138')]),   # pruh podél lanovky; OSM ji vede až po kraji lesa
 '7':np.vstack([E0,XZ('374,644 360,606 348,560 340,505 337,450 339,400 346,350 362,300 384,252 404,212 428,178'),dojezd[2:]]),   # mapa areálu: východně od skibaru, dole mezi dvěma skupinami stromů
 '8':XZ('446,142 444,130 451,112 459,92 463,84'),
 '9':np.vstack([F0,cut(D(266118939),[205,770],[300,235]),XZ('318,205 326,180'),lift['F'][0]]),
 '9b':XZ('203,598 184,552 172,500 170,450 176,395 184,345 190,302'),                          # „podél sjezdovky Katrák u čtyřsedačky Roháč Express“ (skikarlov.cz/zazitky/90-…), na mapě areálu od lesíka dolů; přesná stopa odhad
 '11a':np.vstack([E0,cesta,cut(vyhl,[205,600],[330,205]),dojezd]),
 '12':XZ('466,134 459,118 463,100 464,86'),
}
assert set(P)==set(SJ),set(P)^set(SJ)
P['11a']=bokem(P['11a'],[(E0,0),([366,628],4),([240,635],0),([330,205],0),([410,174],-6),([482,139],-6),([538,117],0)])      # nahoře i dole jede společně se Slunečnou, ve scéně leží vedle sebe
P['7']=bokem(P['7'],[(E0,0),([374,644],-4),([348,560],0),([428,178],0),([482,139],5),([538,117],0)])
P['1']=bokem(P['1'],[(B0,0),([740,588],5),([900,578],0),([963,150],0)]); P['3']=bokem(P['3'],[(B0,0),([740,588],-5),([768,573],0),([963,150],0)])
LAB={'1':.55,'2':.5,'3':.5,'4':.42,'5':.45,'6':.45,'7':.42,'9':.42,'9b':.6,'11a':.5}; NOTE={'1':'OSM','2':'OSM, střed průseku','5':'OSM, střed průseku','9':'OSM','11a':'OSM + cesta od Karlov Ski Expressu','9b':'odhad podle popisu areálu'}
pistes=[]; rows=[]
for k,o in SJ.items():
    l=smooth(P[k],2.5); assert H(l[0])>H(l[-1]),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=o['dif'],lines=[out(l)],label=out(at(l,np.array([LAB.get(k,.5)])))[0]))
    L=length3(l,dtm); rows.append((k,o['name'],L,o['m'],(L/o['m']-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),NOTE.get(k,'podle ortofota a mapy areálu')))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení'); [print('  %-3s %-26s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f  %s'%r) for r in rows]
print('LANOVKY  3D m, výška zdola→nahoru (délky areál neuvádí)'); [print('  %-3s %-34s %4.0f   %4.0f→%4.0f  %s'%r) for r in lrows]
# Sjezdovky na Klobouku (13 FIS – Závodní = OSM 327072823, 14 FIS – Pařezák = 327072820) a 11b Rodinná jsou na mapě areálu, ale na stránce se stavem ne; dokud je tam areál nepřidá, nekreslíme je.

# ---------- večerní osvětlení: strany podle značek na mapě areálu, rozteč je odhad. Značky tam mají Sportovní, Slunečná, Katrák a Vyhlídková ----------
lamps=[]
def lampy(k,side,krok,a=0,b=1):
    g=resample(P[k],6); n=len(g); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    for i in range(int(n*a)+4,int(n*b)-3,krok): lamps.append(dict(at=out([g[i]+side*np.array([-t[i,1],t[i,0]])])[0],lights=['sjezdovka:'+k]))
# Světla má i Sportovní (6), ale u Karlov Ski Expressu, který večer podle webu nejezdí. Záře je napevno v masce terénu a svítila by i na zavřenou sjezdovku, proto lampy kreslíme jen u tří večerních od Roháče.
lampy('7',20,8,.08,.8); lampy('9',19,9,.05,.85); lampy('11a',15,9,.22,.8)
# ---------- kamery: jen ty, u kterých areál píše stanici (skikarlov.cz/webkamery); kde na Roháči stojí ta čtvrtá, neuvádí ----------
cameras=[dict(id=i,name=nm,at=out([lift[k][j]+np.array(d)])[0]) for i,nm,k,j,d in(('express-dole','Karlov Ski Express, dolní stanice','E',0,(14,-6)),('mysak-nahore','Myšák, výstupní stanice','B',-1,(12,8)),('mysak-dole','Myšák, dolní stanice','B',0,(-14,-8)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
place('Klobouk','vrchol',50.0200813,17.2624381,961); place('V Javořinách','vrchol',50.0132256,17.2873722,850); place('Kopřivná','vrchol',50.037593,17.2806195,1019); place('Malý Máj','vrchol',50.036217,17.2550747,1075)
place('Karlov pod Pradědem','obec',50.0190,17.2850); place('Malá Morávka','obec',50.0215781,17.3118481)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
