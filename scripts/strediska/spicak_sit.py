"""sit.json: Šumavský Špičák. Kódy, názvy, barvy, délky a převýšení z tabulek na lyzovani.spicak.cz, vedení tratí podle mapy areálu na téže stránce (Interaktivní mapa).
Lanovka a vleky jsou z OSM (písmena tam má jiná: Sirotek II je v OSM G a K parkovišti F, areál je vede jako F a H). Sjezdovky jsou v OSM jako celé tratě beze čísel a hrubě,
proto osy vedu ručně středem průseku podle ortofota ČÚZK 0,3 m/px a na úseky a, b, c, d je dělím tam, kde je dělí mapa areálu.
Tabulka délek úseky nerozlišuje: 1a+1b, 2a+2b i 3a+3b mají po polovině celé tratě a u každé půlky převýšení celého kopce (337 m). Srovnávat se proto dají jen součty.
Sousední Hofmanky, Pancíř, Weissova louka, Za Nádražím, Nad Nádražím a Belveder patří jiným provozovatelům a v datech areálu nejsou, proto tu chybí."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- lanovka a vleky: cesta v OSM, druh, rozteč dopočtených sloupů (None = sloupy z OSM), úřední délka ----------
LIFT={'a':('Lanová dráha Špičák','sedacka4',44364630,95,1272),'b':('Spodní Šance','kotva',838338073,60,600),'c':('Zalomený','poma',44369626,60,630),'d':('Lubák','poma',87365666,60,411),
 'e':('Sirotek I.','poma',261441461,45,160),'f':('Sirotek II.','poma',261441451,45,160),'h':('K parkovišti','poma',746615851,45,150)}
lift={k:updown(way(v[2]),False) for k,v in LIFT.items()}; lifts=[]; lrows=[]
for k,(name,kind,_,gap,m) in LIFT.items():
    g=lift[k]; real=pylons(g,0); py=real if len(real)>2 else pylons(g,gap,False)
    lifts.append(dict(id='vlek:'+k,code=k.upper(),name=name,kind=kind,line=out(g),pylons=out(py))); lrows.append((k.upper(),name,length3(g,dtm),m,H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'z OSM' if len(real)>2 else 'dopočteno')))
# Pohyblivý koberec v OSM není, na ortofotu je vidět u spodní stanice lanovky
pas=updown(XZ('635,273 630,241'),False); lifts.append(dict(id='vlek:i',code='I',name='Lyžařské hřiště – koberec',kind='pas',line=out(pas),pylons=[])); lrows.append(('I','Koberec',length3(pas,dtm),30,H(pas[0]),H(pas[-1]),'ručně podle ortofota'))

# ---------- osy průseků podle ortofota ----------
vrch=XZ('-196,-567 -186,-560 -177,-550 -168,-535 -160,-515 -152,-495 -149,-475 -149,-455 -148,-435 -143,-415')          # společný horní svah dvojky a trojky
dva=XZ('-147,-385 -146,-360 -140,-335 -130,-310 -118,-285 -105,-262 -92,-245 -75,-228 -58,-210 -42,-185 -26,-160 -12,-135 -2,-112 8,-90 18,-70 28,-50 38,-30')
dvab=XZ('38,-30 48,-8 56,15 63,36 76,52 93,66 109,83 125,101 143,118 162,130 185,138 212,146 240,153 268,161 295,171 320,184 345,197 366,212 384,229 400,247 416,264 432,279 450,293 475,305 505,314 535,322 565,329 598,333 625,329 645,317 659,302 670,289')
dvab2=XZ('63,36 57,60 56,90 59,115 72,138 98,148 130,142 162,130')                                                        # druhá strana lesního ostrůvku
tri=XZ('-128,-392 -112,-370 -97,-345 -82,-320 -66,-300 -45,-287 -20,-281 2,-277 20,-265 35,-246 48,-225 58,-203 65,-180 69,-158 69,-132 69,-108 73,-86')
prejezd=XZ('73,-86 68,-62 62,-38 56,-18 52,-2')                                                                           # z trojky na dvojku pod horní stanicí vleku Zalomený
trib=XZ('73,-86 80,-66 92,-45 108,-22 126,-2 148,14 172,32 198,52 225,66 255,78 285,91 315,106 345,121 372,134 398,146 420,157 445,172 466,187 488,207 510,226 530,243 550,260 572,275 598,284 625,285 650,283 666,281')
jedna=XZ('-203,-566 -214,-555 -220,-540 -225,-515 -227,-490 -226,-460 -222,-430 -218,-400 -214,-375 -214,-355 -223,-335 -239,-312 -250,-290 -254,-268 -248,-245 -236,-227 -218,-204 -198,-180 -181,-157')
jednab=XZ('-181,-157 -167,-135 -150,-108 -131,-80 -110,-50 -88,-20 -66,5 -44,35 -24,63 -10,90 8,117 30,143 52,162 76,178 101,191 130,202 165,212 195,224 217,243 231,266 239,292 242,318 241,345 239,370 240,392 247,415 258,437 272,458 288,476 308,488 330,496 345,490 357,474 368,457 380,443 400,427 422,411 443,396 464,380 486,364 506,350 524,338 541,331 570,332 598,335 625,331 646,319 660,304 671,291')
horni=XZ('-101,-254 -106,-238 -115,-221 -128,-204 -145,-187 -161,-169 -166,-150 -157,-127 -143,-101 -122,-78 -99,-65 -75,-62 -48,-62 -20,-56 8,-47 34,-36')
dolni=XZ('-99,-65 -92,-44 -76,-18 -55,8 -34,37 -15,66 1,93 18,106 38,114 57,120')
sance=XZ('-190,-569 -178,-563 -160,-548 -140,-530 -118,-509 -98,-490 -75,-471 -50,-455 -25,-438 0,-419 25,-398 50,-376 75,-355 100,-336 121,-320')
sanceb=XZ('121,-320 150,-303 180,-289 210,-277 240,-264 270,-252 300,-240 325,-227 345,-211 361,-190')
spojka=XZ('121,-320 116,-296 111,-270 107,-245 101,-220 96,-195 86,-175 71,-156')
spodni=XZ('264,-215 290,-212 318,-214 341,-206 361,-190 379,-165 396,-142 415,-118 436,-95 458,-70 480,-42 503,-15 527,12 552,38 577,64 602,90 626,116 648,142 667,165 678,182 677,197')
lubak=XZ('222,27 245,26 270,37 300,52 330,67 360,81 390,95 420,110 450,126 480,145 508,162 535,177 555,188')
park=XZ('890,238 872,221 850,205 820,189 790,175 762,161 742,152 730,156')
hriste=XZ('640,240 645,258 650,278')
P={'1a':[jedna],'1b':[jednab],'2a':[join(vrch,dva)],'2b':[dvab,dvab2],'2c':[horni],'2d':[dolni],'3a':[join(vrch,tri),prejezd],'3b':[trib],'4a':[sance,spojka],'4b':[sanceb],'5':[spodni],'6':[lubak],
 '7':[way(746615853)],'8':[way(746615852)],'10':[park],'11':[hriste]}
# úřední název, barva, délka a převýšení (lyzovani.spicak.cz, sjezdovky, 30. 12. 2026). Šanci má tabulka jako lehkou, protože řádek končí modrou spojkou; mapa areálu ji kreslí černě a tak ji vedeme taky.
TAB={'1a':('Turistická, 1. úsek','cervena',900,337),'1b':('Turistická, 2. úsek','modra',905,337),'2a':('U Zalomeného, 1. úsek','cervena',737,337),'2b':('U Zalomeného, 2. úsek','cervena',737,337),'2c':('Horní objížďka','modra',438,80),'2d':('Dolní objížďka','modra',230,50),
 '3a':('Slalomová, 1. úsek','cervena',700,337),'3b':('Slalomová, 2. úsek','cervena',705,337),'4a':('Šance, 1. úsek a spojka na Slalomovou','cerna',400,10),'4b':('Šance, 2. úsek','cerna',550,230),'5':('Spodní Šance','modra',600,106),
 '6':('Lubák','modra',411,90),'7':('Sirotek I.','modra',160,25),'8':('Sirotek II.','modra',160,20),'10':('K parkovišti','modra',150,20),'11':('Lyžařské hřiště','modra',40,3)}
assert set(TAB)==set(P)
LAB={'1a':.55,'1b':.42,'2a':.62,'2b':.5,'2c':.55,'2d':.55,'3a':.62,'3b':.45,'4a':.6,'4b':.45,'5':.6,'6':.5,'7':.5,'8':.5,'10':.45,'11':.5}
pistes=[]; rows=[]; M3={}
for k,(name,dif,L,dh) in TAB.items():
    ls=[smooth(updown(g,True),1.6 if length(g)>120 else .8,5) for g in P[k]]; m=[length3(g,dtm) for g in ls]; M3[k]=m
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=name,difficulty=dif,lines=[out(g) for g in ls],label=out(at(ls[0],np.array([LAB[k]])))[0]))
    rows.append((k,name,m[0],L,(m[0]/L-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),dh,'+ %.0f m druhá čára'%m[1] if len(m)>1 else ''))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení / úředně'); [print('  %-3s %-38s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f / %3d  %s'%r) for r in rows]
for a,b in(('1a','1b'),('2a','2b'),('3a','3b'),('4a','4b')): s=M3[a][0]+M3[b][0]; o=TAB[a][2]+TAB[b][2]; print('  %s+%s %38.0f / %4d %+4.0f %%'%(a,b,s,o,(s/o-1)*100))
print('LANOVKY  3D m / úředně, výška zdola→nahoru'); [print('  %-3s %-22s %4.0f / %4d   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: jen Spodní Šance (web areálu, Večerní lyžování); řada podél vleku, rozteč je odhad ----------
g=resample(lift['b'],6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]; n*=np.sign(((spodni.mean(0)-g.mean(0))*n[0]).sum())
lamps=[dict(at=out([g[i]+n[i]*8])[0],lights=['sjezdovka:5']) for i in range(4,len(g)-4,9)]
# ---------- kamery: jen odkazy; místo je jisté jen u kamery na vrcholu, ostatní areál popisuje jménem sjezdovky ----------
cameras=[dict(id='vrchol',name='Špičák, vrchol',at=out([lift['a'][-1]+[-16,6]])[0])]
# ---------- místa: souřadnice OSM, výšky z OSM nebo z terénu ----------
place('Špičák','vrchol',49.1727429,13.2082479,1202); place('Jezerní hora','vrchol',49.168656,13.1847617,1344); place('Malý Špičák','vrchol',49.175129,13.2003386,1190)
def misto(n,kind,x,z,ele=None,**k): pl.append(dict(name=n,kind=kind,at=out([(x,z)])[0],elevation=round(ele if ele else H((x,z))),**k))
def stred(i): g=way(i); return (g.max(0)+g.min(0))/2
misto('Černé jezero','sluzba',*stred(29503960),1008); misto('Čertovo jezero','sluzba',*stred(51359914),1030)
place('Špičák','obec',49.1582425,13.226564)
place('Špičák, ČHMÚ','stanice',49.169506,13.215816,973,'dole'); misto('Špičák, vrchol','stanice',*cameras[0]['at'],1202,station='stred')
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl)); write_nordic()
