"""sit.json: Mladé Buky. Názvy, barvy a délky z dat, která si čte web areálu (provoz.json), čísla 1–5 a písmena A–E z jeho zimní mapy (mladebuky.cz/lyzarske-centrum-ski-buky,
kreslená ze severu, východ je na ní vlevo). Sjezdovky v OSM jména nemají: která čára je která, plyne z mapy areálu, z toho, mezi kterými vleky leží, a z ortofota ČÚZK 0,2 m/px.
Svah je jedna široká louka bez průseků. V OSM jsou navíc sedačka „Pekelný vrch“ a vlek „Šmejkalka“ se sjezdovkou 211195166 na západním kraji louky; na zimní mapě ani v provozu areálu nejsou (jezdí se tam v létě na kole), proto je nekreslíme.
F je na mapě areálu výtah bobové dráhy, na lyže neslouží."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- jména a délky od areálu ----------
POOL=next(p for p in json.load(open(f'{RAW}/provoz.json'))['pools'] if p['name'][0]['value']=='Ski Buky')
cs=lambda x: next(n['value'] for n in x['name'] if n['lang']=='cs')
KOD={'Centrální':'1','Slalomová':'2','Rozárka':'3','Kidpark':'4','School Buky plácek':'5'}; PIS={'Lanovka Buky':'A','Vlek Buky':'B','Vlek Rozárka':'C','Pás Buky':'D','School Buky Lift':'E'}
BARVA={'GREEN':'detska','BLUE':'modra','RED':'cervena','BLACK':'cerna'}                       # zeleně má areál jen dva výukové plácky
SJ={KOD[cs(r)]:dict(name=cs(r),dif=BARVA[r['difficulty']],m=r['lengthM']) for r in POOL['runs']}; LAN={PIS[cs(l)]:dict(name=cs(l),m=l['lengthM']) for l in POOL['lifts']}

# ---------- lanovka a vleky ----------
# Sloupy vleků B a C v OSM nejsou, polohy jsou ze ZABAGED ČÚZK (vrstva Stožár lanové dráhy). School Buky Lift (E) není v OSM ani na letním ortofotu; na mapě areálu leží na louce nad pásem, místo je podle ní odhad.
SL={'B':XZ('-61,-177 -34,-116 -13,-66 11,-11 42,60 68,119 99,190 125,251'),'C':XZ('52,-106 62,-76 76,-34 91,10 104,49 117,85 133,134 151,187')}
LIFT={'A':(way(92128831),'sedacka4'),'B':(way(92128424),'poma'),'C':(way(92129040),'poma'),'D':(way(1473731054),'pas'),'E':(XZ('-107,-181 -156,-190'),'poma')}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(g,False) for k,(g,_) in LIFT.items()}; lifts=[]; lrows=[]
for k,(_,kind) in LIFT.items():
    g=lift[k]; py=[p for p in g[1:-1]] if k=='A' else SL.get(k,[]) if kind!='pas' and k!='E' else pylons(g,25,False) if k=='E' else []
    for p in py: assert np.hypot(*(resample(g,1)-p).T).min()<4,(k,p)
    lifts.append(dict(id='vlek:'+k.lower(),code=k,name=LAN[k]['name'],kind=kind,line=out(g),pylons=out(py))); L=length3(g,dtm)
    lrows.append((k,LAN[k]['name'],L,LAN[k]['m'],(L/LAN[k]['m']-1)*100,H(g[0]),H(g[-1]),len(py)))

# ---------- sjezdovky; první čára je hlavní, další jsou spojky ke stanicím ----------
A0,A1=lift['A'][0],lift['A'][-1]; B0,B1=lift['B'][0],lift['B'][-1]; C0,C1=lift['C'][0],lift['C'][-1]
P={
 '1':[np.vstack([[B1],updown(way(211195158),True),[[-50,-200],[-69,-213]]]),                   # mezi lanovkou a vlekem Buky, dole k vleku
      np.vstack([[A1],XZ('162,266 148,248 134,228')])],                                         # od lanovky
 '2':[np.vstack([[B1],XZ('128,274 120,260 111,246 102,230 93,208 84,185 69,160 53,136 36,108 18,66 2,28 -11,-3 -22,-34 -34,-62 -58,-96 -84,-134 -95,-160 -98,-182 -96,-201'),[B0]]),   # západně od vleku Buky; OSM 1473733838 vede přes korunu stromu u 70,183
      XZ('-78,-126 -68,-146 -64,-168 -70,-192 -77,-211')],                                      # východně kolem domu, mapa areálu kreslí obě strany
 '3':[np.vstack([[C1],updown(way(211195162),True)[1:],[C0]]),                                  # mezi vlekem Rozárka a lanovkou
      np.vstack([[A1],XZ('181,268 177,248'),[C1]]),                                             # od lanovky k vleku
      np.vstack([[[33,-126]],XZ('8,-138 -14,-152 -28,-172 -33,-196'),[A0+[-9,4]]])],            # od vleku k lanovce: večer jezdí jen ona
 '4':[XZ('-155,-203 -147,-202 -136,-208 -124,-213 -114,-219')],                                # podél pásu; OSM 1473733837 vede stejně, jen oklikou středem louky
 '5':[XZ('-152,-191 -144,-198 -134,-200.5 -123,-199.5 -114,-193')],                            # mezi pásem a vlekem E, u vleku stojí na louce bouda
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.5,'2':.42,'3':.42,'4':.8,'5':.15}; NOTE={'1':'OSM 211195158','2':'podle OSM 1473733838 a ortofota','3':'OSM 211195162','4':'podle OSM 1473733837 a mapy areálu','5':'odhad podle mapy areálu'}
pistes=[]; rows=[]
for k,o in SJ.items():
    ls=[smooth(l,1.6 if o['dif']!='detska' else .8) for l in P[k]]; assert H(ls[0][0])>H(ls[0][-1]),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB[k]])))[0]))
    L=length3(ls[0],dtm); rows.append((k,o['name'],L,o['m'],(L/o['m']-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),NOTE[k]))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení'); [print('  %-3s %-20s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f  %s'%r) for r in rows]
print('LANOVKA A VLEKY  3D m / úředně, výška zdola→nahoru'); [print('  %-3s %-20s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %d sloupů'%r) for r in lrows]

# ---------- večerní osvětlení: stožáry vidět na ortofotu podle dlouhého stínu ----------
# Řada mezi lanovkou a vlekem Buky nepatří žádnému vleku. Západní řada jsou v ZABAGED stožáry staršího vleku vedle Buky; ten areál už neuvádí a stožáry zůstaly. Že nesou světla, usuzujeme z toho, že se večer jezdí i na Slalomové.
lamps=[dict(at=[float(x),float(z)],lights=['sjezdovka:'+k for k in ks]) for ks,pts in (('13','11,-108 40,-34 62,24 86,85 117,165'),('21','-61,-161 -41,-113 -13,-48 18,25 41,79 61,125 80,168 113,243')) for x,z in XZ(pts)]
# ---------- kamera: areál u ní píše „Sjezdovka od horní stanice“; u kterého z vleků stojí, neuvádí, proto na mapě není ----------
cameras=[]
# ---------- místa ----------
# Pekelský vrch: jméno z Geonames ČÚZK, výška a místo nejvyšší kóty na jeho severní hraně (ZABAGED 588,1 m), hned nad horní stanicí lanovky; bod s názvem v mapách leží o 350 m jižněji ve výšce 583 m
place('Pekelský vrch','vrchol',50.59607,15.84797,588); place('Skřivaní vrch','vrchol',50.6088168,15.8150715,587)
place('Mladé Buky','obec',50.6065856,15.8330828); place('Kalná Voda','obec',50.6002866,15.8652148); place('Hertvíkovice','obec',50.5974986,15.8148623)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
