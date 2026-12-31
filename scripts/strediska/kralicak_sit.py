"""sit.json: Kraličák, areál Králický Sněžník. Čísla, názvy, barvy a délky jsou z mapy areálu 2025/26 na mujkralicak.cz/sjezdovky.htm (obrázek; stejná čísla má i seznam sjezdovek na zima-novinky.htm).
Tabulky pod mapou si odporují: /sjezdovky.htm má u pětky 1195, u šestky 705 a u sedmičky 400 m, /mapa-arealu-zima.htm 500, 416 a 130 m jako mapa. Měření dává za pravdu mapě (Hynčická spojka 536, Dětská 411, oba pásy ve Stříbrnicích dohromady 159 m).
Lanovka Kaple, vlek Pevnůstka, Spojovák a sjezdovky pod Kaplí (v OSM Dovádivá, Králíkova, Kurzovní) v OSM ještě jsou, ale areál je zrušil a na mapě už nejsou, proto tu chybí. „Freeride Sušina“ taky zmizel z mapy.
Kunčice na severovýchodě desky a vypnuté vleky ve Stříbrnicích a na Návrší jsou cizí, proto bereme čáry jen podle id."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- lanovka, vlek a pásy ----------
A=updown(way(206970850),False)
# Vlek Sedlo je od sezony 2023/24 nový a stojí o 40 m západněji než v OSM: na ortofotu je dolní stanice u hřiště, šest podpěr s oranžovými chrániči a horní stanice pod cestou. Řada stejných chráničů východně od něj jsou děla na Dětské.
B=XZ('-150,456 -402,173'); Bp=XZ('-172,434 -201,401 -234,364 -277,315 -322,264 -358,224')
# Kryté pásy jsou na ortofotu vidět celé. Ve Stříbrnicích jsou dva (104 a 55 m), areál je vede jako jeden Fun Park; na mapu dáváme ten delší.
C=XZ('309,173 303,120 296,65 290,25'); D=updown(way(1092590194),False); E=XZ('-129.5,501 -162,470')
LIFT={'A':('Lanová dráha Stříbrnice D-line','sedacka6',A,A[1:-1],1000),'B':('Vlek Sedlo','poma',B,Bp,410),'C':('Fun Park Štvanice','pas',C,[],145),'D':('Fun Park Stříbrnice','pas',D,[],130),'E':('Fun Park Hynčice','pas',E,[],42)}
lifts=[]; lrows=[]
for k,(name,kind,g,py,m) in LIFT.items():
    lifts.append(dict(id='vlek:'+k.lower(),code=k,name=name,kind=kind,line=out(g),pylons=out(py)))
    L=length3(np.asarray(g),dtm); lrows.append((k,name,L,m,(L/m-1)*100,H(g[0]),H(g[-1]),len(py)))

# ---------- sjezdovky ----------
W=lambda i: updown(way(i),True); T1=A[0]
NAHORE=XZ('296,-68 302,-52'); DOJEZD=np.vstack([W(1447684700)[1:],W(1447719599)[1:]])
P={
 # jednička a dvojka mají společný začátek od lanovky a společný dojezd
 '1':('Stříbrnická objízdná','cervena',1300,'OSM',np.vstack([NAHORE,W(1447684698),W(1011024870)[1:],DOJEZD]),.55),
 '2':('Stříbrnická FIS','cerna',1000,'OSM',np.vstack([NAHORE,W(1447684698),W(206970853)[1:],DOJEZD]),.62),
 '3':('Magistrála','cervena',2300,'OSM',join(W(1447719580),W(1247661421),W(1447719589),W(34329059),W(1447719579)),.52),
 '4':('Spojka','modra',400,'OSM, začátek u nového vleku',np.vstack([B[-1],XZ('-408,120'),W(1247661422)[1:]]),.45),
 # v OSM chybí: na mapě areálu odbočuje z Magistrály na kraji lesa a vede loukou k hornímu konci Sedla, na ortofotu je tudy vyježděná cesta
 '5':('Hynčická spojka','modra',500,'ortofoto a mapa areálu',XZ('70,-72 20,-50 -80,0 -165,58 -235,103 -300,122 -355,142 -402,173'),.45),
 '6':('Dětská','modra',416,'ortofoto a mapa areálu',XZ('-402,173 -352,178 -300,206 -255,252 -215,308 -178,364 -152,414 -146,440 -150,456'),.45),
 # hřiště s pásy: čára vedle pásu jen říká, kudy se jezdí, tvar areál neuvádí
 '7':('Fun Park Stříbrnice','detska',130,'podél pásů',XZ('974,-668 982,-690 988,-715 993,-745 998,-775 1002,-793'),.4),
 '8':('Fun Park Hynčice','detska',42,'podél pásu',XZ('-168,474 -156,488 -138,504'),.5),
 '9':('Fun Park Štvanice','detska',145,'podél pásu',XZ('282,28 274,62 274,100 281,140 292,172'),.5),
}
pistes=[]; rows=[]
for k,(name,dif,m,note,g,u) in P.items():
    l=smooth(g,2.2 if m>200 else 1); assert H(l[0])>H(l[-1]),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=name,difficulty=dif,lines=[out(l)],label=out(at(l,np.array([u])))[0]))
    L=length3(l,dtm); rows.append((k,name,L,m,(L/m-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),note))
print('\nSJEZDOVKY  číslo název 3D m / úředně  výška shora→dolů  převýšení'); [print('  %-2s %-22s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f  %s'%r) for r in rows]
print('LANOVKA, VLEK A PÁSY  3D m / úředně, výška zdola→nahoru'); [print('  %-2s %-32s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  sloupů %d'%r) for r in lrows]

# ---------- kamery: místo podle popisků na mujkralicak.cz/kamera.htm. „Sedlo 1“ neříká, u kterého konce vleku stojí, proto ji nekreslíme ----------
cameras=[dict(id=i,name=nm,at=[float(x),float(z)]) for i,nm,x,z in(('stvanice','Štvanice',280,-14),('stribrnice','Dolní stanice lanovky ve Stříbrnicích',930,-858))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa: souřadnice z OSM, výšky z OSM (Štvanice a Sušina sedí s mapou areálu na metr) ----------
place('Sušina','vrchol',50.1737664,16.8633153,1321); place('Štvanice','vrchol',50.1702912,16.8987805,866); place('Černá kupa','vrchol',50.181112,16.8644002,1295); place('Tetřeví hora','vrchol',50.1658739,16.8691181,1250); place('Hadcová','vrchol',50.1756233,16.923127,622)
place('Stříbrnice','obec',50.1791734,16.9015875); place('Hynčice pod Sušinou','obec',50.1588482,16.9015511)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=[],places=pl))
# Stopy kolem Štvanice, Návrší a Padesátek upravuje rolba Starého Města (jeseniky.jdemenabezky.cz, tam i živý stav); druh úpravy je v OSM.
write_nordic()
