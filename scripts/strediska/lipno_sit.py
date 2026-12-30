"""sit.json: Skiareál Lipno na Slupečném vrchu. Kódy, názvy, délky, převýšení a obtížnost z tabulek na lipno.info, vedení tratí podle zimní mapy areálu 2019/20 (stejné číslování jako dnes).
Geometrie: lanovky a část tratí z OSM; co v OSM chybí, je ručně podle vysekaných pruhů na ortofotu ČÚZK (v tabulce dole „ručně“). Kontrola: převýšení ve výškovém modelu proti tabulce areálu.
Pojízdné pásy ve Fox parku (E–H) tu nejsou: na ortofotu ani v OSM vidět nejsou a jejich přesné místo areál neuvádí."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
r=lambda *p: np.array(p,float)   # ručně zadané body: x na východ, z na jih

# ---------- lanovky ----------
#      cesta v OSM, druh, úřední délka (Lipenská: web dnes píše 800 m, zimní mapa areálu 400 m; terén i OSM dávají 400)
LIFT={'a':(123562556,'Lanovka Lipno Express','sedacka4',1220),'b':(173133042,'Lanovka Promenádní','sedacka4',871),'c':(173133048,'Lanovka Střecha','sedacka4',865),'d':(743445374,'Lanovka Lipenská','sedacka2',400)}
lift={k:updown(way(w),False) for k,(w,*_) in LIFT.items()}; bot={k:g[0] for k,g in lift.items()}; top={k:g[-1] for k,g in lift.items()}
lifts=[]; lrows=[]
for k,(w,name,kind,L) in LIFT.items():
    g=lift[k]; real=pylons(g,0); py=real if len(real)>2 else pylons(g,90 if kind=='sedacka4' else 60,False)
    lifts.append(dict(id='vlek:'+k,code=k.upper(),name=name,kind=kind,line=out(g[[0,-1]] if len(real)<3 else g),pylons=out(py)))
    lrows.append((k.upper(),name,length3(g,dtm),L,H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'z OSM' if len(real)>2 else 'dopočteno')))

# ---------- sjezdovky ----------
D=lambda i: updown(way(i),True)
def upto(g,p): g=resample(g,4); return g[:nearest(g,p)+1]
def since(g,p): g=resample(g,4); return g[nearest(g,p):]
A,B,C,DT=top['a'],top['b'],top['c'],top['d']; a0,b0,c0,d0=bot['a'],bot['b'],bot['c'],bot['d']
# Severní strana. Úzký průchod u restaurace U Yettiho dělí spodek: 1, 2 a 6 končí u lanovky Promenádní, 3, 4, 5 a 11 níž u Střechy (jinak nevyjde převýšení z tabulky).
u_strechy=r((735,-565),(746,-600),(739,-640),(744,-680))
jih=D(519402855)
skicross=r((560,-75),(574,-99),(561,-136),(587,-168),(611,-200),(611,-233),(625,-240),(638,-269),(657,-285),(665,-309),(703,-335),(710,-348),(713,-360),(731,-373),(737,-408),(738,-450),(752,-459),(761,-477),(771,-499))
def bok(g,d,uzi=True):
    """čára odsunutá o d metrů vpravo po směru jízdy (d může být i řada po bodech); k dolní stanici se pruh zužuje, odsun taky"""
    g=resample(g,8); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]; w=np.clip((np.arange(len(g))[::-1]-18)/45,.25,1)
    d=np.interp(np.linspace(0,1,len(g)),np.linspace(0,1,np.size(d)),np.ravel(d)) if np.size(d)>1 else d
    return g+((w if uzi else 1)*d*np.ones(len(g)))[:,None]*np.c_[-t[:,1],t[:,0]]
P={
 '1':('OSM',[D(173133045)]),
 '2':('OSM, spodek ručně',[join(upto(D(173133047),(540,-385)),r((582,-405),(620,-425),(690,-482),(738,-520)),b0[None]+[-7,-3])]),
 '3':('OSM, spodek ručně',[join(D(173133044),r((320,-240),(400,-340),(460,-415),(520,-456),(575,-480),(612,-494),(662,-522),(705,-548)),u_strechy,c0[None]+[4,2])]),
 '4':('OSM',[D(173133043)]),
 '5':('OSM, spodek po louce ručně',[join(upto(D(173133046),(455,-592)),r((512,-632),(585,-672),(660,-698),(715,-708)),c0[None]+[-4,-3]),since(D(173133046),(455,-592))]),   # druhá čára = spojka pod lanovkou k Pánské
 # 6 leží v širokém pruhu mezi 1 a 2 (mapa areálu), překážky jsou na ortofotu vidět
 '6':('ručně',[r((462,-212),(486,-250),(508,-288),(536,-340),(578,-392),(642,-446),(700,-500),(740,-530))]),
 # Jižní strana je jeden široký pruh, OSM má v něm jednu čáru: 9 leží u lanovky, 7 u východního kraje (mapa areálu). 9a jede rovnou podél lanovky a do 9 se vrací pod lesním ostrovem (OSM ji vede středem ostrova, na ortofotu je pruh blíž lanovce).
 '7':('OSM, odsunuto ke kraji',[bok(join(D(519402857),since(jih,D(519402857)[-1])),-13)]),
 '8':('ručně',[r((-728,582),(-748,600),(-770,622),(-790,648))]),
 '9':('OSM, odsunuto k lanovce, vršek ručně',[join(A[None],r((25,-212),(62,-176),(68,-140)),bok(join(since(D(519402857),(44,-90)),since(jih,D(519402857)[-1])),15))]),
 '9a':('ručně',[join(A[None]+[-6,4],r((-36,-212),(-58,-170),(-78,-135),(-97,-100),(-118,-50),(-137,0),(-153,45),(-178,84)))]),
 '10':('ručně',[r((275,-180),(330,-222),(420,-320),(480,-395),(545,-458),(590,-484),(645,-512))]),
 # spodek obchází dolní stanici Promenádní a končí až u Střechy (převýšení 185 m)
 '11':('OSM, spodek ručně',[join(upto(D(976763595),(796,-515)),r((784,-550),(768,-578),(754,-612),(751,-648)),c0[None]+[12,6])]),
 # 12a a 12b: souběžné koridory mezi 11 a stromořadím u lanovky Promenádní, zatáčky a skoky jsou na ortofotu vidět, dole se jednou kříží
 '12a':('ručně',[bok(skicross,[-6,-6,-6,6,6,6],False)]),'12b':('ručně',[bok(skicross,[6,6,6,-6,-6,-6],False)]),
 '13':('ručně podél lanovky',[bok(lift['d'][::-1],-20,False)]),
 '14':('ručně, vršek podle mapy',[join(r((337,200),(400,215),(450,250),(470,320),(463,366)),bok(lift['d'][::-1],6,False)[3:])]),
}
# úřední délka a převýšení z tabulky sjezdovek na lipno.info (30. 12. 2026)
TAB={'1':('Promenádní','cervena',930,172),'2':('Lišáka Foxe','modra',1100,172),'3':('Dámská','modra',1090,192),'4':('Pánská','cervena',970,192),'5':('Střecha','cerna',970,190),'6':('Snowpark','modra',600,105),'7':('Školní','modra',1250,140),
 '8':('Fox park','modra',120,10),'9':('Jezerní','modra',1400,160),'9a':('Spojovací','modra',350,30),'10':('K Yettimu s měřeným slalomem','modra',500,110),'11':('Vyhlídka','cervena',1200,185),'12a':('Skicross I','cervena',800,100),'12b':('Skicross II','modra',800,100),'13':('Snowcross','cervena',500,50),'14':('Lipenská','modra',800,50)}
assert set(TAB)==set(P)
LAB={'1':.35,'2':.2,'3':.5,'4':.3,'5':.45,'6':.5,'7':.52,'9':.36,'9a':.5,'10':.62,'11':.3,'12a':.55,'12b':.28,'13':.6,'14':.62}
pistes=[]; rows=[]
for k,(name,dif,L,dh) in TAB.items():
    note,ls=P[k]; ls=[smooth(g,2.2,4 if L<600 or k[:2]=='12' else 6) for g in ls]; P[k]=(note,ls)
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=name,difficulty=dif,lines=[out(g) for g in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    m=length3(ls[0],dtm); rows.append((k,name,m,L,(m/L-1)*100,H(ls[0][0])-H(ls[0][-1]),dh,note))
print('\nSJEZDOVKY  kód název 3D m / úředně  převýšení / úředně'); [print('  %-4s %-14s %4.0f / %4d  %+3.0f %%   %3.0f / %3d  %s'%x) for x in rows]
print('LANOVKY  3D m / úředně, výška zdola→nahoru'); [print('  %-3s %-28s %4.0f / %4d   %4.0f→%4.0f  %s'%x) for x in lrows]

# ---------- večerní osvětlení: jen Jezerní (text areálu, lampy v zimní mapě). Kde přesně stožáry stojí, ortofoto neukáže: řada u lanovky s rozestupem 60 m je odhad ----------
g=resample(P['9'][1][0],6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]
lamps=[dict(at=out([g[i]+n[i]*16])[0],lights=['sjezdovka:9']) for i in range(6,len(g)-3,10)]

# ---------- kamery: jen odkazy; místo podle názvu na webu areálu. „Areál Lipno“ a Království lesa polohu neříkají dost přesně, proto na mapě nejsou ----------
cameras=[dict(id=i,name=nm,at=out([p])[0]) for i,nm,p in(('express-nahore','Výstup lanovky Lipno Express',A+[-14,-10]),('yetti','Restaurant U Yettiho',r(558,-438)),('stezka','Stezka korunami stromů',r(-141,-243)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))

# ---------- místa: souřadnice OSM ----------
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele if ele else H((x,z)))))
misto('Slupečný vrch','vrchol',302,198,880); misto('Stezka korunami stromů','sluzba',-141,-243); misto('Luč','vrchol',2237,2027,933); misto('Kaliště','vrchol',-1676,-700,993)
misto('Lipno nad Vltavou','obec',-235,1305); misto('Slupečná','obec',-1093,261); misto('Kobylnice','obec',-2488,1461)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
