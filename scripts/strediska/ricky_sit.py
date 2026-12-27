"""sit.json: sjezdovky a vleky Ski centra Říčky. Číslování, barvy a délky jsou z interaktivní mapy vložené na skiricky.cz/mapa-arealu.
Vleky mají geometrii z OSM. Sjezdovky jsou v OSM jen hrubě (Slalomka osm bodů), proto jejich osu vedu středem průseku
podle ortofota ČÚZK; pořadí a spojky odpovídají OSM (28578886, 28578888, 28578890, 477334545, 679017164) i malované mapě.
Můstek (4) a vlek C na úvodní stránce areálu nejsou, takže tu taky chybí."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- oficiální mapa ----------
S=open(f'{RAW}/mapa.html',encoding='utf-8',errors='replace').read()
D=json.JSONDecoder().raw_decode(S,S.index('mapdata: {')+9)[0]
off={k.split('@')[1]:v['dbdata'] for g in('downhill','lifts') for k,v in D[g].items()}
print('na oficiální mapě:',', '.join(f"{k} {v['nazev'].strip()} {str(v['delka']).strip()} m" for k,v in sorted(off.items())))
DIF={1:'modra',2:'cervena',3:'cerna'}

# ---------- sjezdovky ----------
top='-775,-724 -771,-708 '
base='25,87 30,91'
P={
 'sjezdovka:slalomka':[
  XZ('-771,-722 -757,-706 -734,-688 -720,-674 -706,-654 -700,-634 -693,-610 -684,-580 -676,-560 -667,-520 -656,-480 -629,-440 -602,-400 -578,-370 -540,-342 -500,-329 -467,-306 -433,-293 -400,-286 -360,-283 -307,-285 -267,-280 -233,-263 -208,-245'),
  XZ('-208,-245 -190,-240 -170,-214 -150,-184 -130,-150 -110,-117 -95,-92 -75,-73 -50,-63 -35,-50 -20,-25 -8,-5 0,20 8,45 18,68 '+base)],
 'sjezdovka:sjezdovka':[XZ(top+'-767,-680 -757,-645 -750,-618 -745,-590 -733,-560 -725,-520 -708,-480 -693,-440 -681,-400 -663,-360 -633,-322 -600,-293 -567,-265 -533,-240 -500,-207 -467,-167 -433,-133 -400,-103 -367,-77 -320,-42 -280,-20 -240,-3 -200,26 -170,46 -140,52 -100,46 -60,44 -25,42 -5,50 10,68 '+base)],
 'sjezdovka:loucky':[XZ(top+'-771,-680 -764,-650 -760,-600 -762,-565 -766,-535 -759,-493 -751,-440 -749,-390 -737,-345 -730,-300 -718,-268 -680,-237 -640,-203 -600,-178 -567,-157 -533,-132 -500,-98 -467,-67 -433,-39 -400,-4 -367,30 -335,60 -300,77 -268,90 -240,107 -220,128 -193,153 -167,173 -140,194 -113,213 -87,232 -60,251 -33,271 -10,283 8,283 18,273 22,250 19,215 13,180 6,150 1,120 5,100 '+base),
  XZ('-766,-522 -779,-500 -797,-486 -797,-466 -786,-432 -773,-406 -755,-386')],                       # západní objížďka prudkého úseku, malovaná mapa vede Loučky tudy
 'sjezdovka:skola':[XZ('-198,-224 -186,-200 -172,-172 -155,-143 -138,-117 -122,-98')],
}
for g in P.values():
    for l in g: assert H(l[0])>H(l[-1]),'sjezdovka vede do kopce'
ORDER=[('sjezdovka:slalomka','1','Slalomka'),('sjezdovka:sjezdovka','2','Sjezdovka'),('sjezdovka:loucky','3','Loučky'),('sjezdovka:skola','5','Lyžařská škola')]
LAB={'sjezdovka:slalomka':.6,'sjezdovka:sjezdovka':.58,'sjezdovka:loucky':.5}
pistes=[]; rows=[]
for k,code,name in ORDER:
    o=off[code]; assert o['nazev'].strip()==name,(o['nazev'],name)
    ls=[smooth(g,1.6) for g in P[k]]
    pistes.append(dict(id=k,code=code,name=name,difficulty='detska' if k=='sjezdovka:skola' else DIF[int(o['obtiznost'])],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((code,name,length3(ls[0],dtm),int(o['delka']),H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),int(o['prevyseni'])))

# ---------- vleky ----------
LIFT={'vlek:leitner':('A','Šestisedačka Leitner','sedacka6',28237125),'vlek:tatrapoma':('B','Tatrapoma','poma',28237126),'vlek:pas':('D','Pás lyžařské školy','pas',679017166)}
lifts=[]; lrows=[]
for k,(code,name,kind,w) in LIFT.items():
    g=updown(way(w),False); real=kind=='sedacka6'
    if code=='B': g=np.vstack([[-55,-10],g[1:]])              # spodní konec v OSM je 7 m vedle průseku
    # u šestky jsou sloupy v OSM, první a poslední bod je stanice; u pomy ohyb trati taky stojí na sloupu
    py=[p for p in pylons(g,55) if np.hypot(*(g[[0,-1]]-p).T).min()>5] if real else [] if kind=='pas' else [q for i,(a,b) in enumerate(zip(g,g[1:])) for q in pylons(np.array([a,b]),60,False)+([b] if i<len(g)-2 else [])]
    lifts.append(dict(id=k,code=code,name=name,kind=kind,line=out(g),pylons=out(py)))
    lrows.append((code,name,length3(g,dtm),int(off[code]['delka']),H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'z OSM' if real else 'dopočteno')))
print('\nSJEZDOVKY  kód název 3D m / oficiálně  výška shora→dolů  převýšení / oficiálně'); [print('  %-3s %-22s %4.0f / %4d   %4.0f→%4.0f  %3.0f / %3d'%r) for r in rows]
print('VLEKY'); [print('  %-3s %-22s %4.0f / %4d   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- kamery ----------
# polohy podle toho, co je na snímku vidět (sloupy, budovy, plot, hrany lesa), proti ortofotu; chyba do 20 m, u Červené do 60 m
# kameru Loučky (skir3) umístit neumím, na snímku je jen louka a les
CAM=[('panorama','Panorama',47,46),('skir4','Nástupní stanice',19,216),('skirz','Zakletý',-766,-742),('skir5','Školka',-95,-81),('skir1','Slalomka',-184,-262),('skir2','Červená',-662,-322)]
cameras=[dict(id=i,name=n,at=[x,z]) for i,n,x,z in CAM]
for c in cameras: print('kamera',c['id'],c['name'],c['at'],'%.0f m n. m.'%H(c['at']))

# ---------- místa ----------
def misto(n,kind,x,z,ele=None,station=None):
    o=dict(name=n,kind=kind,at=[x,z],elevation=round(ele if ele else H([x,z])))
    if station: o['station']=station
    pl.append(o)
misto('Zakletý, horní stanice','stanice',-766,-742,station='stred'); misto('Říčky, nástupní stanice','stanice',19,216,station='dole')
place('Zakletý','vrchol',50.2345571,16.4496165,991); place('Komáří vrch','vrchol',50.2317591,16.486026,1000); place('Jílovec','vrchol',50.2198737,16.4886112,913); place('Pustý','vrchol',50.2162653,16.4395324,798)
place('Říčky v Orlických horách','obec',50.2109952,16.4590151); place('Rysy','obec',50.2180125,16.4460841)
place('Pěticestí','sluzba',50.2417614,16.4541598); place('Kunštátská kaple','sluzba',50.2487796,16.4505068); place('Mezivrší','sluzba',50.2293755,16.4907892)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=[],places=pl))   # večerní lyžování areál nemá, lampy tedy žádné
write_nordic()
