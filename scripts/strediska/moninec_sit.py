"""sit.json: Monínec u Sedlce-Prčice. Čísla sjezdovek, písmena vleků a barvy jsou z mapy areálu v zimní brožuře (moninec.nhr.cz, zima 2025/2026), délky z brožury a ze stránky Provoz lanovky.
Mapa má tři sjezdovky: 1 od lanovky A až dolů, 2 mezi lanovkou a horní kotvou B, 3 u hotelové pomy C. OSM je zná pod stejnými čísly i písmeny. V textech areál mluví o Velké a Hotelové;
dvojka vlastní jméno nemá, píše jen, že „horních 600 m obsluhuje vlek kotva“. Součet délek 1,8 km v brožuře je 1 200 + 600.
Skipark lyžařské školy (pás E a vlek F u dolní stanice, pás G u hotelu) je jen pro žáky školy a jeho provoz areál nezveřejňuje, proto tu není. Vleky A a B u Kvasejovic v OSM jsou cizí a leží mimo desku.
Čáry sjezdovek z OSM na několika místech lezou k lanové dráze a dole obcházejí kamennou drenáž, osy proto vedu ručně podle ortofota ČÚZK 0,5 m/px."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- lanovka a vleky ----------
A=updown(way(96934872),False); B=updown(way(96934870),False); C=updown(way(96951261),False)
#        id, název, druh, čára, sloupy, úřední délka (None = areál ji neuvádí). Lanovka se v OSM láme na sloupech; sloup hotelové pomy je vidět na ortofotu
LIFT={'A':('lanovka','Lanová dráha','sedacka4',A,A[1:-1],None),'B':('kotva','Horní kotva','kotva',B,pylons(B,60,False),600),'C':('poma','Hotelová poma','poma',C,XZ('231,196 185,230'),None)}
lifts=[]; print('\nLANOVKA A VLEKY  3D m / úředně, výška zdola→nahoru')
for c,(i,n,kind,g,py,o) in LIFT.items():
    lifts.append(dict(id='vlek:'+i,code=c,name=n,kind=kind,line=out(g[[0,-1]] if kind!='sedacka4' else g),pylons=out(py))); L=length3(g,dtm)
    print('  %s %-14s %4.0f / %s   %3.0f→%3.0f  převýšení %3.0f, sloupů %d'%(c,n,L,'%d %+.0f %%'%(o,(L/o-1)*100) if o else '–',H(g[0]),H(g[-1]),H(g[-1])-H(g[0]),len(py)))

# ---------- sjezdovky ----------
P={'1':('velka','Velká sjezdovka','cervena',1200,.62,np.vstack([A[-1],XZ('-243,346 -232,325 -208,300 -180,277 -148,252 -114,226 -76,198 -42,172 -14,148 14,122 42,95 66,68 86,42 104,14 119,-12 138,-42 160,-76 186,-108 212,-138 236,-168 256,-194 274,-216 296,-238 324,-254 358,-268 392,-285 424,-308 450,-336 472,-362 487,-380'),A[0]])),
 '2':('u-kotvy','U horní kotvy','cervena',600,.4,np.vstack([B[-1],XZ('-216,360 -196,340 -164,309 -124,273 -84,238 -46,206 -12,176 18,149 46,122 72,96 94,74 112,55 128,42'),B[0]])),
 '3':('hotelova','Hotelová sjezdovka','modra',170,.5,np.vstack([C[-1],XZ('168,232 172,217 180,203 193,190 208,177 225,166 242,160 256,162'),C[0]]))}
pistes=[]; print('SJEZDOVKY  3D m / úředně, výška shora→dolů')
for k,(i,n,dif,o,u,g) in P.items():
    l=smooth(g,2 if k!='3' else 1.2); assert H(l[0])>H(l[-1]),k; L=length3(l,dtm); P[k]=l
    pistes.append(dict(id='sjezdovka:'+i,code=k,name=n,difficulty=dif,lines=[out(l)],label=out(at(l,np.array([u])))[0]))
    print('  %s %-18s %4.0f / %4d %+4.0f %%   %3.0f→%3.0f  převýšení %3.0f'%(k,n,L,o,(L/o-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1])))

# ---------- osvětlení: areál píše „zasněžování a osvětlení po celé délce“ Velké, hotelová světla nemá. Kde stojí stožáry, neuvádí, řada po severozápadním kraji průseku je odhad ----------
g=resample(P['1'],6); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]; f=forest.astype(float); lamps=[]
for i in range(5,len(g)-5,8):
    n=np.array([t[i,1],-t[i,0]]); n*=np.sign(-n[0]-n[1]) or 1                                       # k severozápadu
    d=next((d for d in np.arange(10,40,2) if sample(f,(g[i]+n*d)[None])[0]>.5),26)-3; lamps.append(dict(at=out([g[i]+n*d])[0],lights=['sjezdovka:velka','sjezdovka:u-kotvy']))
# ---------- kamery: místo je jasné z názvu jen u dvou; „Lanovka“ a „Horní kotva“ neříkají, na kterém konci stojí ----------
cameras=[dict(id='vystup',name='Výstup z lanovky',at=out([A[-1]+np.array([-10,6])])[0]),dict(id='hotel',name='Hotel Monínec',at=out([np.array(geo.local(49.5439421,14.5162696))])[0])]
# ---------- místa: souřadnice a výška vrcholu z OSM ----------
place('Javorová skála','vrchol',49.5431832,14.5023869,723); place('Monínec','obec',49.5483013,14.5214653); place('Jetřichovice','obec',49.5511998,14.5264303); place('Ounuz','obec',49.5383663,14.5091122)
place('Cunkov','obec',49.532543,14.5195771); place('Sušetice','obec',49.5605273,14.5070599); place('Uhřice','obec',49.5624007,14.5273713); place('Chlístov','obec',49.5390418,14.4849563)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
# Většinu stop má OSM jako upravované skútrem („scooter“), mapa by je kreslila jako cesty bez úpravy. Svazek obcí Čertovo břemeno, který je udržuje, píše, že stopy upravuje
# „rolbou, traktorem i sněžným skútrem“ (certovo-bremeno.cz/bezkarske-trasy). Volný terén (backcountry) necháváme být.
f=json.load(open(f'{OUT}/bezky.json'))
for t in f['tracks']: t['grooming']='classic' if t['grooming']=='scooter' else t['grooming']
write_json('bezky.json',f); print('upravovaných %.1f km v desce'%(sum(length(np.array(t['line'])) for t in f['tracks'] if t['grooming']!='backcountry')/1000))
