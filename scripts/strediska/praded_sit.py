"""sit.json: Praděd – Ovčárna. Čísla, názvy, barvy, délky a převýšení jsou z datových atributů mapy na resortpraded.cz/ski-areal (areal.html), geometrie z OSM.
Která čára je která sjezdovka, říká mapa areálu (pohled od severovýchodu). OSM má jména B1 a B2 prohozená: na mapě areálu je lehká B2 (3) vlevo od vleku, tedy na jihovýchodě,
a střední B1 (4) vpravo. Vlek D se sjezdovkou 5 a vlek G na Švýcárně, které na mapě areálu ještě jsou, už areál nevypisuje, proto tu nejsou."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- co píše areál ----------
S=open(f'{RAW}/areal.html',encoding='utf8').read()
atr=lambda b: {k:html.unescape(v) for k,v in re.findall(r'data-([\w-]+)="([^"]*)"',b)}
PIN=[(atr(b),c) for b,c in re.findall(r'<button type="button" class="pin ([^>]*)>\s*<span>([^<]+)</span>',S)]
SJ={c:a for a,c in PIN if a['id'][0]=='s'}; VL={c:a for a,c in PIN if a['id'][0]=='l'}; DIF={'easy':'modra','medium':'cervena','hard':'cerna'}

# ---------- vleky: cesta v OSM a druh; délky ani výšky stanic areál nezveřejňuje. Sloupy jsou v OSM jen body čáry, u obou Václaváků chybí ----------
LIFT={'A':(23655717,'kotva'),'B':(23655645,'poma'),'C':(23655644,'poma'),'VV':(28900551,'poma'),'MV':(690660329,'poma')}
assert set(LIFT)==set(VL),set(LIFT)^set(VL)
lift={k:updown(way(w),False) for k,(w,_) in LIFT.items()}; lifts=[]; lrows=[]
for k,(w,kind) in LIFT.items():
    g=lift[k]; real=len(g)>2; py=list(g[1:-1]) if real else pylons(g,60,False)
    lifts.append(dict(id='vlek:'+k.lower(),code=k,name=VL[k]['name'],kind=kind,line=out(g),pylons=out(py)))
    lrows.append((k,VL[k]['name'],length3(g,dtm),H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'z OSM' if real else 'dopočteno')))

# ---------- sjezdovky ----------
D=lambda i: updown(way(i),True); r=lambda *p: np.array(p,float)
# Čáry B1 a B2 začínají v OSM u mezistanice (131,688). Vlek vede o 100 m dál a od jeho konce vychází úředních 600 m, proto je nahoře prodlužuju podél vleku, každou po její straně.
P={
 '1':('OSM',D(23656067)),
 '2':('OSM',D(23656068)),
 '3':('OSM (tam „B1“), vršek podél vleku',np.vstack([lift['B'][-1],r((80,771),(116,731)),D(23656065)[1:]])),
 '4':('OSM (tam „B2“), vršek podél vleku',np.vstack([lift['B'][-1],r((64,755),(88,721)),D(23656066)[1:]])),
 '6':('OSM, spodek do průseku',nudge(D(23656064))),
 '7':('OSM, do průseku',nudge(D(28900552))),
 '8':('OSM, do průseku',nudge(D(1010743365))),
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.5,'2':.42,'3':.52,'4':.4,'6':.62,'7':.45,'8':.55}
pistes=[]; rows=[]
for k in sorted(SJ,key=int):
    o=SJ[k]; note,g=P[k]; g=smooth(g,2.2,4 if int(o['len'])<400 else 6); assert H(g[0])>H(g[-1]),k
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=DIF[o['level']],lines=[out(g)],label=out(at(g,np.array([LAB[k]])))[0]))
    m=length3(g,dtm); L=int(o['len']); rows.append((k,o['name'],m,L,(m/L-1)*100,H(g[0]),H(g[-1]),H(g[0])-H(g[-1]),int(o['drop']),note))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů  převýšení / úředně'); [print('  %-3s %-26s %4.0f / %4d  %+3.0f %%   %4.0f→%4.0f  %3.0f / %3d  %s'%x) for x in rows]
print('VLEKY  3D m, výška zdola→nahoru'); [print('  %-3s %-16s %4.0f   %4.0f→%4.0f  %s'%x) for x in lrows]

# ---------- místa (souřadnice OSM) ----------
place('Praděd','stanice',50.0829406,17.2298264,1490,'vrchol')
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z]))))
misto('Praděd','vrchol',-258,-1131,1491); misto('Petrovy kameny','vrchol',-1,502,1447); misto('Vysoká hole','vrchol',125,1148,1465); misto('Kamzičník','vrchol',-453,2206,1420); misto('Velký Děd','vrchol',-1228,-1296,1408)
misto('Divoký kámen','vrchol',-2154,-147,1286); misto('Zámčisko','vrchol',-1601,2419,1324); misto('Temná','vrchol',1883,2009,1264); misto('Ostrý vrch','vrchol',2284,-1141,1230)
misto('Hotel Figura','sluzba',575,329); misto('Ovčárna','sluzba',356,214); misto('Barborka','sluzba',-186,-419); misto('Kurzovní chata','sluzba',-665,-306)
# Kamera je jedna a areál neříká, kde stojí; večer se nejezdí, takže ani lampy.
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=[],lamps=[],places=pl))
write_nordic()
# Silnice z Ovčárny na Praděd a ke Švýcárně nemá v OSM u stopy druh úpravy. Že se upravuje, píše areál (resortpraded.cz/ski-areal/bezecke-lyzovani: tratě 29 a 30 mezi upravovanými).
# Hřebenovku na Skřítek (48456045) tam areál uvádí taky, OSM ji má ale jako neupravovanou („backcountry“). Zdroje si odporují, proto zůstává bez úpravy.
SILNICE=[1379027210,48456098,117559663,48456046,4779156]
cesta=np.vstack([resample(way(i),15) for i in SILNICE]); print('Ovčárna – Praděd v OSM: %.1f km (areál 4 km)'%(sum(length(way(i)) for i in SILNICE)/1000))
f=json.load(open(f'{OUT}/bezky.json'))
for t in f['tracks']:
    if not t['grooming'] and max(np.hypot(*(cesta-p).T).min() for p in resample(np.array(t['line']),30))<12: t['grooming']='classic'
write_json('bezky.json',f); print('upravovaných %.1f km v desce'%(sum(length(np.array(t['line'])) for t in f['tracks'] if t['grooming'] and re.search('classic|skating',t['grooming']))/1000))
