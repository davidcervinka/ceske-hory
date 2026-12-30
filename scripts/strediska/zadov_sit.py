"""sit.json: Lyžařský areál Zadov (Kobyla, Churáňov) a U Horejšů. Názvy, délky, převýšení a obtížnost z tabulky na lazadov.cz (snih_zadov.asp), písmena vleků A–H a čísla sjezdovek 1–8 ze stránky
Sjezdové lyžování (stredisko.asp) a z malované zimní mapy areálu, která používá stejné číslování. Geometrie: lanovky, vleky a pět sjezdovek z OSM, zpřesněné podle ortofota ČÚZK 0,2 až 0,6 m/px.
Co v OSM chybí (Krátká, dětský park, Bočná, školní vlek U Horejšů), je ručně: která louka nebo průsek to je, říká malovaná mapa, vedení ortofoto a lidar. Kontrola: délka a převýšení proti tabulce."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
r=lambda *p: np.array(p,float)   # ručně zadané body: x na východ, z na jih

# ---------- lanovky a vleky ----------
def dal(g,m):
    """protáhne vlek v přímce nahoru na délku m"""
    g=np.asarray(g,float); u=(g[-1]-g[0])/np.hypot(*(g[-1]-g[0])); return np.array([g[0],g[0]+u*m])
G={'a':updown(way(26225923),False),
   'b':r((330,111),(264,287)),                               # OSM 549585207 končí u posledního sloupu, vratná stanice stojí na ortofotu o 13 m výš
   # Vlek lyžařské školy podél lesa má v OSM (775386244) jen spodních 57 m. Areál uvádí 108 m a převýšení 18 m; v prodloužené přímce podél kraje lesa vychází obojí.
   'd':dal(updown(way(775386244),False),104),
   'e':updown(way(775386243),False),                         # krytý pás, na ortofotu i na kameře areálu je vidět celý: 48 m, areál píše 20
   'f':updown(way(31953092),False),'g':updown(way(549585209),False),
   'h':r((-142,-272),(-210,-291))}                           # v OSM není; malovaná mapa ho kreslí na severním kraji spodní louky, na ortofotu je tam v trávě rovná stopa dlouhá 72 m
#       název, druh, úřední délka a převýšení (tabulka stavu, u převýšení stredisko.asp), rozteč dopočtených sloupů
LIFT={'a':('Lanová dráha Zadov - Kobyla','sedacka4',750,153,90),'b':('Kobyla P1 pravý','poma',210,42,55),'d':('Lyžařská škola Zadov 1','poma',108,18,40),'e':('Pohyblivý pás Kobyla','pas',20,5,0),
 'f':('Lanová dráha Zadov - Churáňov','sedacka2',890,189,70),'g':('U Horejšů','poma',350,55,55),'h':('Lyžařská škola Zadov 2','poma',70,10,40)}
lifts=[]; lrows=[]
for k,(name,kind,L,dh,gap) in LIFT.items():
    g=G[k]; real=pylons(g,0) if len(pyl) else []; py=real if len(real)>3 else pylons(g[[0,-1]],gap,False) if gap else []
    lifts.append(dict(id='vlek:'+k,code=k.upper(),name=name,kind=kind,line=out(g if len(real)>3 else g[[0,-1]]),pylons=out(py)))
    lrows.append((k.upper(),name,length3(g,dtm),L,H(g[0]),H(g[-1]),H(g[-1])-H(g[0]),dh,'%d sloupů %s'%(len(py),'z OSM' if len(real)>3 else 'dopočteno')))

# ---------- sjezdovky ----------
D=lambda i: updown(way(i),True); A0,A1=G['a'][0],G['a'][-1]
rukav=D(26225915)
P={
 '1':('OSM, osa podle ortofota',r((106,744),(112,690),(119,640),(122,560),(127,480),(128,400),(130,330),(137,275),(156,225),(196,176),(244,133),(288,108),(334,88))),
 '2':('OSM, dojezd k lanovce',np.vstack([D(392447461),[[362,82]]])),
 '3':('OSM',D(549587595)),
 '4':('ručně, louka vpravo od vleku B',r((258,288),(262,262),(268,225),(280,180),(296,138),(322,98))),
 '5':('ručně, louka vedle pásu',r((186,146),(200,118),(212,88),(222,62))),
 '6':('OSM',rukav),
 # Z malované mapy: od horní stanice společně s Rukávem, z louky uprostřed doleva mezerou v lese pod lanovku a po loukách kolem dvou lesíků k dolní stanici. Úřední délka 700 m odpovídá samostatné části, proto začíná až u Rukávu.
 '7':('ručně podle malované mapy',r((-62,-617),(-34,-592),(-18,-562),(2,-528),(48,-517),(92,-515),(122,-478),(142,-430),(166,-400),(190,-374),(228,-372),(272,-392),(318,-414),(352,-426),(378,-450),(396,-505),(414,-580),(446,-652))),
 '8':('OSM, osa podle ortofota',r((-440,-268),(-392,-284),(-300,-272),(-215,-257),(-160,-240),(-130,-222))),
}
# číslo: název, obtížnost, úřední délka a převýšení
TAB={'1':('Pucalka','modra',800,155),'2':('U můstků','cervena',750,155),'3':('Do ráje','cervena',500,155),'4':('Kobyla pravá část - Krátká','modra',220,55),'5':('Kobyla dětský park','modra',100,10),
 '6':('Sedačka - Rukáv','cervena',1100,190),'7':('Sedačka - Bočna','modra',700,190),'8':('U Horejšů','modra',350,60)}
assert set(TAB)==set(P)
LAB={'1':.36,'2':.34,'3':.5,'4':.42,'5':.5,'6':.33,'7':.6,'8':.45}
pistes=[]; rows=[]
for k,(name,dif,L,dh) in TAB.items():
    note,g=P[k]; g=smooth(g,2.2,4 if L<400 else 6); P[k]=g
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=name,difficulty=dif,lines=[out(g)],label=out(at(g,np.array([LAB[k]])))[0]))
    m=length3(g,dtm); rows.append((k,name,m,L,(m/L-1)*100,H(g[0]),H(g[-1]),H(g[0])-H(g[-1]),dh,note))
print('\nSJEZDOVKY  číslo název 3D m / úředně  výška shora→dolů  převýšení / úředně'); [print('  %-3s %-27s %4.0f / %4d  %+3.0f %%   %4.0f→%4.0f  %3.0f / %3d  %s'%x) for x in rows]
print('LANOVKY  3D m / úředně, výška zdola→nahoru, převýšení / úředně'); [print('  %-2s %-30s %4.0f / %4d   %4.0f→%4.0f  %3.0f / %3d  %s'%x) for x in lrows]

# ---------- večerní osvětlení: Kobyla a U Horejšů (stredisko.asp, na malované mapě trojúhelníky u tratí 1, 2, 4, 5 a 8). Kde přesně stožáry stojí, neuvádí nikdo: řada u kraje s rozestupem 60 m je odhad ----------
lamps=[]
for k,off,a,b in(('1',-17,.04,.9),('2',13,.05,.92),('8',17,.1,.95)):
    g=resample(P[k],6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]
    lamps+=[dict(at=out([g[i]+n[i]*off])[0],lights=['sjezdovka:'+k]) for i in range(int(len(g)*a),int(len(g)*b),10)]
lamps+=[dict(at=[x,z],lights=['sjezdovka:4']) for x,z in((248,232),(262,170),(288,118))]+[dict(at=[209,131],lights=['sjezdovka:5']),dict(at=[232,78],lights=['sjezdovka:5'])]

# ---------- kamery: jen odkazy, na mapě ty, u kterých areál místo pojmenuje (webcam.asp) ----------
cameras=[dict(id=i,name=nm,at=out([p])[0]) for i,nm,p in(('kobyla-nahore','Kobyla, horní stanice',A1+[12,10]),('churanov-nahore','Churáňov, horní stanice',G['f'][-1]+[-8,-10]),('mustek','Pohled z můstku',r(215,630)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))

# ---------- místa: souřadnice a výšky z OSM ----------
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele if ele else H((x,z)))))
place('Churáňovský vrch','vrchol',49.0681794,13.6155511,1118,'vrchol'); place('Výška','vrchol',49.0598492,13.6394754,1118); place('Homole','vrchol',49.0691065,13.6544094,1001)
place('Zadov','obec',49.0718601,13.6268391); place('Churáňov','obec',49.0708267,13.6169631); place('Zlatá Studna','obec',49.0615943,13.5966761)
misto('Rozhledna Zadov','sluzba',215,630); misto('Dobrá chata','sluzba',482,-667)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
