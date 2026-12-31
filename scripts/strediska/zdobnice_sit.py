"""sit.json: Zdobnice. Názvy, čísla, písmena a délky z tabulek na skizdobnice.cz/aktualne_sjezdvlek.php (stav.html), barvy jen z mapy areálu na téže stránce (4 červená, ostatní modré).
OSM zná Hlavní, Valčenku a všechny vleky kromě pásu. Zbytek vedu ručně: která čára je která a po které straně vleku jede, říká mapa areálu, přesné místo ortofoto ČÚZK:
 Hlavní OSM vede po severním kraji. Podle řady sněhových děl na ortofotu a podle kamer areálu sahá sníh od vleku až k ní, osa je proto uprostřed.
 2 a 3 začínají u vleku B, 2 jede severně od něj, 3 jižně a pak ho kříží a do 2 ústí; 2a sjíždí od vleku A mezi chatami. 5 a 6 jsou 50 m u vleků D a E.
 Areál píše délky zaokrouhlené. U 2 sedí 200 m jen na kus pod ústím 2a, mapa ji ale kreslí už od vleku B.
Pás v OSM není: podle mapy areálu leží hned pod vlekem D, místo i délka jsou odhad. Druhý dlouhý vlek na jihu (OSM „Soukromý vlek TJ“) areál v tabulce nemá, proto tu není."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
O=np.array(geo.local(50.2342,16.4057)); O.flags.writeable=False                     # ručně vedené čáry jsou v metrech od středu areálu, ne desky
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])+O

# ---------- tabulky areálu ----------
S=re.sub(r'\s+',' ',open(f'{RAW}/stav.html',encoding='utf8').read()); radky=[html.unescape(x).replace('\xa0',' ').strip(' :') for x in re.findall(r'<strong>([^<]*)</strong>',S)]
SJ={m[3]:(m[1],int(m[2])) for r in radky if (m:=re.match(r'(.+?) (\d+) m \((\d\w?)\)$',r))}; VL={m[2]:m[1] for r in radky if (m:=re.match(r'(.*vlek.*?) \(([A-Z])\)$',r))}
assert set(SJ)=={'1','2','2a','3','4','5','6'} and set(VL)==set('ABCDE') and 'Dětský pojízdný pás' in radky,(SJ,VL)

# ---------- vleky (A a B jsou talířové, C kotva, D a E provazové; provaz jede při zemi jako pás) ----------
#     čára, druh, rozteč dopočtených sloupů (None = lomy čáry v OSM, na ortofotu jsou v nich vidět sloupy)
a=updown(way(640219617),False); a=np.vstack([a[:2],XZ('126.5,55.6 174.5,46.6'),a[2:]])  # dva sloupy, které v OSM chybí, ale na ortofotu jsou
LIFT={'A':(a,'poma',None),'B':(way(640219620),'poma',45),'C':(way(675578082),'kotva',60),'D':(way(675762480),'pas',0),'E':(way(675762481),'pas',0),'P':(XZ('14,196 44,195'),'pas',0)}
lifts=[]; lift={}; print('\nVLEKY  3D m (délky vleků areál neuvádí), výška zdola→nahoru')
for c,(g,kind,gap) in LIFT.items():
    g=lift[c]=updown(g,False); py=[] if kind=='pas' else list(g[1:-1]) if gap is None else pylons(g,gap,False); n=VL.get(c,'Dětský pojízdný pás'); n=n[0].upper()+n[1:]
    lifts.append(dict(id='vlek:'+c.lower(),code=c,name=n,kind=kind,line=out(g[[0,-1]] if gap is None else g),pylons=out(py)))
    print('  %s %-24s %4.0f   %3.0f→%3.0f  %+4.0f   %d sloupů'%(c,n,length3(g,dtm),H(g[0]),H(g[-1]),H(g[-1])-H(g[0]),len(py)))

# ---------- sjezdovky ----------
P={
 '1':XZ('414,-6 392,-12 365,-13 335,-8 300,2 260,11 220,17 180,23 140,29 100,35 60,41 35,47 15,57 4,68 -2,76'),
 '2':XZ('271,122 260,118 245,116 225,118 205,118 185,113 160,110 130,109 100,109 70,110 45,112 28,117 16,125'),
 '2a':XZ('354,14 335,23 310,29 285,36 262,47 248,62 241,80 238,98 228,111 213,117'),
 '3':XZ('271,129 262,136 245,144 220,149 195,152 172,151 150,147 130,142 110,133 95,122 82,113'),
 '4':XZ('-622,-8 -612,-22 -590,-33 -560,-44 -500,-66 -440,-83 -400,-93 -350,-106 -300,-122 -250,-138 -200,-154 -150,-168 -100,-178 -70,-180 -52,-174 -40,-163'),
 '5':XZ('61,186 48,189 30,190 12,189'),
 '6':XZ('61,161 48,158 30,157 12,159'),
}
DIF={'1':'modra','2':'modra','2a':'modra','3':'modra','4':'cervena','5':'detska','6':'detska'}   # 5 a 6 má mapa modré; dětské jsou podle názvu a délky, samy o sobě neznamenají, že se jezdí
LAB={'1':.45,'2':.62,'2a':.4,'3':.45,'4':.45,'5':.5,'6':.5}
pistes=[]; print('SJEZDOVKY  3D m / areál, výška shora→dolů')
for c,(n,m) in SJ.items():
    l=smooth(P[c],1.5); assert H(l[0])>H(l[-1]),c; L=length3(l,dtm)
    pistes.append(dict(id='sjezdovka:'+c,code=c,name=n,difficulty=DIF[c],lines=[out(l)],label=out(at(l,np.array([LAB[c]])))[0]))
    print('  %-2s %-14s %4.0f / %3d %+4.0f %%   %3.0f→%3.0f  −%.0f'%(c,n,L,m,(L/m-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1])))

# ---------- osvětlení Hlavní: sedm světel podél vleku A, poměrné vzdálenosti z mapy areálu, 6 m od lana na straně sjezdovky ----------
u=(a[-1]-a[0])/np.hypot(*(a[-1]-a[0])); sever=np.array([u[1],-u[0]]); lamps=[dict(at=out(at(a,np.array([k]))+6*sever)[0],lights=['sjezdovka:1']) for k in(.05,.19,.34,.49,.67,.83,.97)]
# ---------- kamery: areál píše, na které sjezdovce stojí, záběr z obou je od dolní stanice nahoru; „kamera Zdobnice“ místo uvedené nemá ----------
cameras=[dict(id='valcenka',name='Sjezdovka Valčenka',at=out([lift['C'][0]+np.array([-22,-4])])[0]),dict(id='hlavni',name='Sjezdovka Hlavní',at=out(XZ('22,46'))[0])]
# ---------- místa (souřadnice a výšky OSM, Zakletý ověřený v Data50 ČÚZK) ----------
for n,k in(('Zakletý','vrchol'),('Pustý','vrchol'),('Zdobnice','obec'),('Kunčina Ves','obec')):
    e=next(e for e in osm() if e['tags'].get('name')==n and e['type']=='node' and (e['tags'].get('natural')=='peak' if k=='vrchol' else e['tags'].get('place')=='village'))
    if abs(e['xz']).max()<HALF-20: pl.append(dict(name=n,kind=k,at=out([e['xz']])[0],elevation=round(float(e['tags'].get('ele') or H(e['xz'])) if k=='vrchol' else H(e['xz'])))); print('  ',n,pl[-1]['elevation'],e['tags'].get('ele'),'terén %.0f'%H(e['xz']))
    else: print('mimo desku:',n)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
# ---------- běžky ----------
# Okruh ze Zdobnice nemá v OSM uvedenou úpravu. Areál o něm píše „Strojově upravováno: Ano“, 9 km (skizdobnice.cz/sluzby_okruh.php), a popisuje ho: od vleku k lesu, ke kapli sv. Anny, před Říčkami ostře doleva
# „Žambereckou linkou“ na hřeben, na Třícestí a po žluté značce zpátky. Tomu odpovídají v OSM jen tyhle cesty (8,5 km), značku úpravy proto dostanou jen ony. Odbočka od okruhu do Říček zůstává bez ní.
OKRUH=(98635307,1193862461,1029545454,1193862458,1029545455,1029545456,315797029,1029545459); RICKY=1029545457
odb=next(e for e in osm() if e['id']==RICKY); i=int(np.hypot(*(odb['xz']-way(315797029)[0]).T).argmin()); osm().append(dict(odb,id=0,tags={**odb['tags'],'piste:grooming':'classic'},xz=odb['xz'][i:])); odb['xz']=odb['xz'][:i+1]
for e in osm():
    if e['type']=='way' and e['id'] in OKRUH: e['tags'].setdefault('piste:grooming','classic')
print('okruh %.2f km'%(sum(length(e['xz']) for e in osm() if e['type']=='way' and e['id'] in OKRUH+(0,))/1000)); write_nordic()
