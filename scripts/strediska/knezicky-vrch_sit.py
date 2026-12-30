"""sit.json: Skiareál Vrchlabí – Kněžický vrch. Čísla, barvy a délky z tabulek na skivrchlabi-knezice.cz/skiareal, písmena a strany lanovek z mapy na téže stránce.
Lanovky A, B, C, D jsou z OSM, vlek F a pásy E, G v OSM nejsou: na ortofotu ČÚZK 0,125 m/px jsou vidět sloupy vleku, jeho budka i oba pásy.
Kopec je holá louka, takže průseky, podle kterých jinde vedeme osy, tu nejsou, a OSM má pro devět sjezdovek jen čtyři hrubé čáry. Kudy se opravdu jezdí, ukazuje sníh:
na snímcích Sentinel-2 z 16. 3. 2023, 20. 3. 2025, 28. 2., 3. 3. a 7. 3. 2026 je louka kolem bez sněhu a leží jen na zasněžovaných pruzích. Osy 1, 2, 3, 5, 6 a 8 jsou středy těch pruhů (přesnost asi 10 m).
Která je která:
 1, 2, 4, 5, 6, 7 má mapa areálu. 4 vede podle ní i podle OSM jižně od lanovky A, na snímcích je sníh jen těsně u lanovky, proto leží co nejblíž k ní.
 3 na mapě není. Tabulka z ledna 2022 měla o jedno číslo víc a dnešní 3 (modrá, 900 m) v ní byla 4; tu kreslila starší mapa bývalého areálu Kebrlák mezi lanovku A a skupinku stromů, kterou 2 obchází. Na snímcích je tam samostatný pruh.
 7 mapa kreslí po obou stranách vleku D, číslo má u strany blíž k lanovce C; druhá čára je z OSM.
 8 na mapě není: areál ji zapsal zároveň s vlekem F a její délka jiné místo nepřipouští; sníh leží mezi vlekem F a lanovkou C.
 9 na mapě není: přibyla v zimě 2023/24 zároveň s pásem G (do té doby byl v seznamu jen pás E a žádná sjezdovka k němu), proto je u něj.
Sjezdovky sousedních Herlíkovic jsou v severní části desky, ale patří jinému středisku, proto tu nejsou."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- lanovky a vleky: název, druh, cesta v OSM (nebo body z ortofota), rozteč dopočtených sloupů, úřední délka ----------
F_=XZ('436.5,78 397.8,76.3 351.5,74.8 304.6,73.1 258,71.5 219.4,70.3')                      # budka dole, čtyři sloupy, horní kladka
LIFT={'a':('Doppelmayr','sedacka4',153081278,80,895),'b':('Tatrapoma F','poma',153081273,55,286),'c':('Kněžický Express','sedacka4',153081269,100,1050),'d':('Doppelmayr – Rokle','kotva',153081271,75,428),
 'e':('Pohyblivý pás','pas',XZ('541.9,-25.6 513.1,-50.2'),0,50),'f':('Tatrapoma P','poma',F_,0,258),'g':('Pohyblivý pás Fava','pas',XZ('490.6,93.8 442.5,90.6'),0,50)}
lift={k:updown(way(v[2]) if isinstance(v[2],int) else v[2],False) for k,v in LIFT.items()}; lifts=[]; lrows=[]
for k,(name,kind,_,gap,m) in LIFT.items():
    g=lift[k]; real=pylons(g,0); py=[] if kind=='pas' else list(g[1:-1]) if k=='f' else real if len(real)>2 else pylons(g,gap,False)
    lifts.append(dict(id='vlek:'+k,code=k.upper(),name=name,kind=kind,line=out(g),pylons=out(py)))
    lrows.append((k.upper(),name,length3(g,dtm),m,(length3(g,dtm)/m-1)*100,H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'z ortofota' if k=='f' else 'z OSM' if len(real)>2 else 'dopočteno') if py else 'ortofoto'))

# ---------- osy sjezdovek: středy zasněžených pruhů (viz výš) ----------
pet=XZ('-574,42 -540,40 -500,41 -450,44 -400,47 -350,50 -300,54 -250,59 -200,65 -160,73 -120,84 -80,96 -40,103 0,106 50,108 100,110 150,110 200,110 250,110 300,111 350,113 400,115 440,116 470,115 492,111')
P={
 '1':[XZ('312,-88 322,-74 340,-60 365,-50 395,-40 425,-30 455,-21 485,-13 515,-6 540,-1 553,2')],
 '2':[XZ('-322,-42 -300,-50 -260,-50 -210,-50 -160,-51 -120,-54 -80,-59 -40,-68 0,-77 30,-81 60,-81 88,-75 112,-63 138,-49 165,-38 195,-32 230,-28 270,-26 310,-25 350,-22 390,-15 430,-7 470,1 510,8 545,16')],
 '3':[XZ('-314,-36 -290,-38 -250,-36 -200,-33 -150,-30 -100,-27 -50,-26 0,-26 50,-23 100,-19 150,-15 200,-12 250,-9 300,-6 350,-2 400,2 450,6 500,11 547,21')],
 '4':[XZ('-320,-28 -311,-16 -285,-10 -240,-7 -190,-4 -140,-1 -90,2 -40,6 10,10 60,13 110,17 160,20 210,23 260,26 310,29 360,33 410,36 455,40 495,43 530,42 550,33')],
 '5':[pet],
 '6':[XZ('-120,84 -100,102 -78,122 -56,142 -34,162 -12,182 10,198 36,209 64,213 92,210 118,200 138,184 152,164 166,148 186,138 215,136 250,137 300,140 350,143 400,144 440,140 470,131 494,117')],
 # strana s číslem na mapě areálu (blíž k lanovce C), pak druhá z OSM; obě mají mapu přesně tak daleko od vleku, jak to jde mezi keři u dolní stanice
 '7':[XZ('-628,24 -612,20 -596,2 -578,-26 -560,-54 -540,-84 -520,-114 -500,-144 -480,-174 -460,-204 -444,-232 -430,-262 -418,-290 -407,-313'),way(313963266)],
 '8':[XZ('221,72 232,80 255,83 300,85 350,86.5 400,86.5 425,83.5 436,79.5')],
 '9':[XZ('441,88 445,83.5 460,83 480,85.5 498,89 508,92')],
}
# úřední čísla, barvy a délky (skivrchlabi-knezice.cz/skiareal, 30. 12. 2026); převýšení areál neuvádí
TAB={'1':('modra',350),'2':('modra',1090),'3':('modra',900),'4':('cervena',900),'5':('cervena',1150),'6':('modra',700),'7':('cervena',400),'8':('modra',300),'9':('modra',70)}
SLOVY={'modra':'Modrá','cervena':'Červená'}; assert set(TAB)==set(P)
LAB={'1':.42,'2':.41,'3':.62,'4':.4,'5':.27,'6':.27,'7':.5,'8':.45,'9':.5}
pistes=[]; rows=[]
for k,(dif,L) in TAB.items():
    ls=[smooth(updown(g,True),1.6 if length(g)>120 else .8,5) for g in P[k]]; m=[length3(g,dtm) for g in ls]; name=f'{SLOVY[dif]} sjezdovka č.\u00a0{k}'
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=name,difficulty=dif,lines=[out(g) for g in ls],label=out(at(ls[0],np.array([LAB[k]])))[0]))
    rows.append((k,name,m[0],L,(m[0]/L-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),'+ %.0f m druhá čára'%m[1] if len(m)>1 else ''))
print('\nSJEZDOVKY  číslo název 3D m / úředně  výška shora→dolů  převýšení'); [print('  %-3s %-24s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f  %s'%r) for r in rows]
print('  součet %.0f / %d'%(sum(r[2] for r in rows),sum(r[3] for r in rows)))
print('LANOVKY  3D m / úředně, výška zdola→nahoru'); [print('  %-3s %-20s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- kamery: jen ta, kterou má mapa areálu nakreslenou, u dolní stanice lanovky C ----------
cameras=[dict(id='expres',name='Lanovka Kněžický Expres',at=out([lift['c'][0]+[-14,-10]])[0])]
# ---------- místa: souřadnice a výšky OSM ----------
place('Kněžický vrch','vrchol',50.6367336,15.5868006,709); place('Přední Žalý','vrchol',50.6582192,15.5723327,1019); place('Sovinec','vrchol',50.6426321,15.5698941,765); place('Jankův kopec','vrchol',50.6401159,15.6191597,694); place('Strážná hůra','vrchol',50.6563133,15.6167874,825)
place('Vrchlabí','obec',50.6271452,15.6095779); place('Hořejší Vrchlabí','obec',50.6439202,15.6085254)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=[],places=pl)); write_nordic()
# Tratě ve Vejsplaších mezi osadou a rybníkem Kačák nemají v OSM druh úpravy. Že se upravují (a zasněžují a svítí do 20 hodin), píše Kudy z nudy (kudyznudy.cz/aktivity/vrchlabske-bezecke-trate).
# O tratích dál do Branné a Kněžic tam přesně nestojí, které z čar v OSM to jsou, proto zůstávají bez úpravy.
f=json.load(open(f'{OUT}/bezky.json'))
for t in f['tracks']:
    if not t['grooming'] and all(-320<x<760 and z>1840 for x,z in t['line']): t['grooming']='classic'
write_json('bezky.json',f); print('upravovaných %.1f km v desce'%(sum(length(np.array(t['line'])) for t in f['tracks'] if t['grooming'])/1000))
