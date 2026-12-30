"""sit.json: skiareál Kouty. Názvy, barvy, délky a převýšení z tabulky areálu (sjezdovky.html), čísla z legendy pod ní (Větrník 1 až Freeride pod lanem 7),
písmena vleků z malované zimní mapy (kouty.cz/sjezdovky). Lanovka a vleky jsou z OSM. Sjezdovky v OSM jsou (91641419, 91641420, 91642125, 91642128, 91644358,
310121892, 403637946), jen hrubě a beze jmen: která čára je která sjezdovka, říká malovaná mapa, a osu vedu ručně středem průseku podle ortofota ČÚZK 0,6 m/px.
Areál počítá každou jízdu od začátku, proto Medvědí, Hřebenovka a Pohodová vedou nahoře souběžně; ve scéně leží vedle sebe."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- tabulka areálu ----------
S=open(f'{RAW}/sjezdovky.html',encoding='utf8').read(); S=S[S.index('<table class="slope-tab">'):]; S=S[:S.index('</table>')]
SJ={}
for r in re.findall(r'<tr>(.*?)</tr>',S,re.S)[1:]:
    c=[re.sub('<[^>]+>','',x).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)]; assert len(c)==7,c
    SJ[html.unescape(c[1])]=dict(dif=int(re.search(r'slope-diff--(\d)',r)[1]),m=int(c[3]),drop=int(c[4]))
KOD={'Větrník':'1','Medvědí':'2','Hřebenovka':'3','Večerník':'4','Obrázek':'5','Pohodová':'6','Freeride pod lanem':'7'}
assert set(SJ)==set(KOD),set(SJ)^set(KOD)
DIF={1:'modra',2:'cervena',3:'cerna',4:'cervena'}              # 4 = půl modrá, půl červená („lehká - střední“); rozhoduje těžší úsek, o stránku níž je areál sám vede jako červené

# ---------- lanovka a vleky: cesta v OSM, druh, rozteč dopočtených sloupů (None = sloupy z OSM), úřední délka a výšky stanic (lanovka: kouty.cz/lanovka, vleky: malovaná mapa) ----------
LIFT={'a':('A','Lanovka Medvědí hora','sedacka6',91641416,None,1933,610,1095),'b':('B','Větrník','kotva',91641422,60,None,984,1085),'c':('C','Večerník','kotva',492382111,55,None,574,674),'d':('D','Obrázek','poma',492382110,70,None,None,None)}
lift={k:updown(way(v[3]),False) for k,v in LIFT.items()}; lifts=[]; lrows=[]
lift['c']=lift['c'][:-1]                                       # poslední úsek v OSM (40 m) leží v třináctimetrovém lese; podle lidaru i ortofota vlek končí u budky na kraji louky, proto je horní stanice o 11 m níž, než uvádí malovaná mapa
for k,(code,name,kind,_,gap,m,lo,hi) in LIFT.items():
    g=lift[k]; py=pylons(g[[0,-1]] if gap else g,gap or 0,gap is None)
    if gap is None and len(py)<5: py=[p for p in g[1:-1]]      # sloupy nejsou v OSM samostatné body, ale čára se láme právě na nich
    lifts.append(dict(id='vlek:'+k,code=code,name=name,kind=kind,line=out(g[[0,-1]] if gap else g),pylons=out(py)))
    lrows.append((code,name,length3(g,dtm),m or 0,H(g[0]),H(g[-1]),lo or 0,hi or 0,'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- osy průseků podle ortofota ----------
svah=XZ('436,257 436,211 402,115 374,62 338,8 311,-45 272,-98 240,-152 210,-205 178,-248')                    # společný horní svah od lanovky k rozcestí u dolní stanice Větrníku
medvedi=XZ('146,-290 114,-328 86,-360 58,-418 24,-478 -6,-538 -40,-598 -66,-634 -88,-664 -132,-694 -192,-720 -252,-754 -312,-795 -372,-818 -432,-828 -492,-838 -552,-845 -598,-861 -636,-898 -678,-958 -718,-1000 -750,-1048 -780,-1078 -814,-1098 -844,-1102')
hreben=XZ('132,-272 70,-280 18,-275 -36,-270 -90,-267 -132,-269 -252,-261 -372,-256 -492,-256 -612,-248')     # po hřebeni Dlouhého vrchu
dolu=XZ('-648,-258 -672,-289 -708,-337 -732,-370 -744,-400 -756,-442 -766,-478 -776,-538 -786,-598 -792,-658 -796,-718 -812,-778 -834,-838 -856,-880 -880,-918 -894,-958 -900,-1018 -892,-1058 -864,-1086')
dal=XZ('-648,-247 -762,-244 -852,-236 -942,-232 -990,-239 -1062,-268 -1122,-299 -1170,-327 -1218,-355 -1266,-379 -1308,-400')
obrazek=XZ('-1344,-376 -1328,-413 -1318,-448 -1294,-478 -1266,-508 -1248,-538 -1240,-568 -1246,-610 -1250,-646 -1248,-688 -1236,-748 -1222,-808 -1208,-868 -1196,-928 -1182,-983 -1184,-1006')
dojezd=XZ('-1180,-1058 -1182,-1093 -1190,-1122')
vecernik=XZ('-952,-896 -972,-923 -994,-950 -1018,-980 -1042,-1016 -1072,-1050 -1108,-1080 -1148,-1106 -1186,-1124')

def bokem(g,uzly):
    """odsune čáru vpravo po směru jízdy; uzly = [(bod, o kolik metrů)], mezi nimi plynule"""
    g=resample(g,6); t=np.gradient(ndi.gaussian_filter1d(g,4,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    i=[nearest(g,p) for p,_ in uzly]; assert i==sorted(i),i
    w=ndi.gaussian_filter1d(np.interp(np.arange(len(g)),i,[d for _,d in uzly]),6,mode='nearest'); return g+w[:,None]*np.c_[-t[:,1],t[:,0]]
A0,A1,A2=svah[0],svah[2],svah[-1]; R1,R2=hreben[1],hreben[-1]; O1=obrazek[2]; O9=obrazek[-1]
kresli={
 '1':bokem(np.vstack([lift['b'][-1],svah[3:],[[162,-290],lift['b'][0]+[-8,-6]]]),[(lift['b'][-1],0),(svah[4],16),(A2,14),(lift['b'][0],0)]),   # začíná u horní stanice Větrníku, ne u lanovky
 '2':bokem(np.vstack([svah,medvedi]),[(A0,0),(A1,5.5),(A2,5.5),(medvedi[3],0),(medvedi[-1],0)]),
 '3':bokem(np.vstack([svah,hreben,dolu]),[(A0,0),(A1,-5.5),(A2,-5.5),(R1,5),(R2,5),(dolu[4],0),(dolu[-1],0)]),
 '4':vecernik,
 '5':bokem(np.vstack([lift['d'][-1],obrazek]),[(lift['d'][-1],0),(O1,-6),(O9,-6)]),
 '6':bokem(np.vstack([svah,hreben,dal,obrazek[1:],dojezd]),[(A0,0),(A1,-16.5),(A2,-16.5),(R1,-5),(R2,-5),(dal[2],0),(dal[-1],0),(O1,6),(O9,6),(dojezd[-1],0)]),
}
# Freeride pod lanem v OSM není. Na malované mapě vede od horní stanice průsekem lanovky na hřeben, na ortofotu je ten průsek vidět celý; čára je tedy ručně, po ose lanovky
pod=resample(lift['a'][::-1],6); konec=int(np.argmin([np.hypot(*(hreben-p).T).min() for p in pod[:len(pod)*2//3]])); kresli['7']=pod[2:konec+1]

LAB={'1':.42,'2':.62,'3':.72,'4':.5,'5':.55,'6':.5,'7':.55}; NOTE={'7':'ručně podle ortofota'}
pistes=[]; rows=[]
for name,code in KOD.items():
    o=SJ[name]; l=smooth(kresli[code],2.5); assert H(l[0])>H(l[-1]),name
    pistes.append(dict(id='sjezdovka:'+code,code=code,name=name,difficulty=DIF[o['dif']],lines=[out(l)],label=out(at(l,np.array([LAB[code]])))[0]))
    rows.append((code,name,length3(l,dtm),o['m'],H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),o['drop'],NOTE.get(code,'OSM, osa podle ortofota')))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení / úředně'); [print('  %-3s %-20s %4.0f / %4d   %4.0f→%4.0f  %3.0f / %3d  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru (úředně, 0 = areál neuvádí)'); [print('  %-3s %-20s %4.0f / %4d   %4.0f→%4.0f (%d→%d)  %s'%r) for r in lrows]

# ---------- večerní osvětlení: Večerník (malovaná mapa: lampy podél vleku C); rozteč je odhad ----------
g=resample(lift['c'][[0,-1]],6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]; n*=np.sign(((np.mean(vecernik,0)-g.mean(0))*n[0]).sum())   # od vleku ke sjezdovce
lamps=[dict(at=out([g[i]+n[i]*5])[0],lights=['sjezdovka:4']) for i in range(4,len(g)-6,8)]
# ---------- kamery: jen ty, u kterých areál píše místo a výšku (kouty.cz/webkamery) ----------
cameras=[dict(id=i,name=nm,at=out([p+np.array(d)])[0]) for i,nm,p,d in(('medvedi-hora','Medvědí hora',lift['a'][-1],(26,-14)),('lanovka','Přístup k lanovce',lift['a'][0],(-24,-16)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
place('Mravenečník','vrchol',50.0716608,17.1452694,1344); place('Medvědí hora','vrchol',50.0877729,17.1469366,1164); place('Kamenec','vrchol',50.07944,17.1405205,1250); place('Skály','vrchol',50.0907657,17.1127336,864)
place('Kouty nad Desnou','obec',50.101047,17.116547)
def misto(n,x,z,ele=None): pl.append(dict(name=n,kind='sluzba',at=[x,z],elevation=round(ele or H([x,z]))))
misto('Dlouhé stráně, horní nádrž',1919,1543,1350); misto('Tetřeví chata',*out([geo.local(50.0847485,17.1441338)])[0]); misto('Dětský park',-1196,-1146)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
# Druh úpravy v OSM u stop v okolí chybí. Areál píše (kouty.cz/bezkarske-trasy), že upravené jsou tratě v 1100 až 1300 m od horní stanice lanovky, a jmenuje Okruh Mravenečník, 15 km.
# Tomu odpovídají cesty níž: dohromady okruh kolem Mravenečníku a Dlouhých strání. Ostatní zůstávají bez úpravy; Trasu Medvědí hora areál vypisuje taky, ale neříká, že ji upravuje.
UPRAVENE=[1031004625,308789643,232097333,232097330,232097329,24717357,41664146,117559664,290587831,290587832,1291004367]
od=np.vstack([resample(way(i),20) for i in UPRAVENE]); print('okruh Mravenečník v OSM: %.1f km (areál 15 km)'%(sum(length(way(i)) for i in UPRAVENE)/1000))
f=json.load(open(f'{OUT}/bezky.json'))
for t in f['tracks']:
    if max(np.hypot(*(od-p).T).min() for p in resample(np.array(t['line']),40))<15: t['grooming']='classic'; t['name']='Mravenečník'
write_json('bezky.json',f); print('upravovaných %.1f km v desce'%(sum(length(np.array(t['line'])) for t in f['tracks'] if t['grooming'])/1000))
