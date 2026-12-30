"""Síť Skiareálu Plešivec: sjezdovky, vleky, lampy, kamery a místa z OpenStreetMap → public/data/plesivec/sit.json a bezky.json.
Názvy, úřední délky, převýšení a barvy jsou z tabulek areálu (data-raw/plesivec/stav.html), čáry z OSM. Pohyblivé pásy F3 a F4 a vlek E v OSM nejsou, jsou podle ortofota."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- tabulky areálu ----------
def tabulka(cls,n):
    s=open(f'{RAW}/stav.html',encoding='utf8').read(); i=s.index(f'<table class="{cls}">'); rows=[]
    for r in re.findall(r'<tr>(.*?)</tr>',s[i:s.index('</table>',i)],re.S):        # nadpisy mají třídu title a cat
        c=[re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',x))).strip() or (re.findall(r'title="([^"]*)"',x) or [''])[0] for x in re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)]; assert len(c)==n,(cls,len(c)); rows.append(c)
    return rows
LAN={r[1].lower():dict(code=r[1],name=re.sub('^LD ','Lanovka ',r[2]),m=int(r[4])) for r in tabulka('cableway',6)}
# u dvoubarevných značek platí ta těžší, stejně jako v ostatních střediscích
SJ={r[1]:dict(code=r[1],name=r[2],m=int(r[4]),prev=int(r[5]),dif={'Modrá':'modra','Modro/červená':'cervena','Červená':'cervena','Červeno/černá':'cerna','Černá':'cerna'}[r[3]]) for r in tabulka('skislope',8)}

# ---------- lanovky a vleky ----------
#        čára, druh, rozteč dopočtených sloupů (None = sloupy z OSM)
A=lambda *p: np.array(p,float)
LIFT={'a':(way(309793504),'sedacka4',None),'b':(way(309793503),'sedacka4',None),'c':(way(299072881),'sedacka4',None),'d':(way(122029968),'kotva',60),
 'e':(A((575,231),(588,177)),'poma',30),                                                     # ortofoto: krátký vlek od horní stanice lanovky Pstruží k hotelu, stejně ho má i mapa areálu
 # Pásy jsou na ortofotu čtyři a délkou sedí na metry. F1 a F3 jsou stejně dlouhé; který je který, říká jen mapa areálu: F1 leží vedle F2, F3 přes cestu.
 'f1':(way(595342670),'pas',None),'f2':(way(595342671),'pas',None),'f3':(A((798,-552),(812,-530)),'pas',None),'f4':(A((828,-445),(841,-405)),'pas',None)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(g,False) for k,(g,_,_) in LIFT.items()}
lifts=[]; lrows=[]
for k,(_,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=[] if kind=='pas' else pylons(g,gap or 0,gap is None)
    lifts.append(dict(id='vlek:'+k,code=o['code'],name=o['name'],kind=kind,line=out(g[[0,-1]] if gap else g),pylons=out(py)))
    lrows.append((o['code'],o['name'],length3(g,dtm),o['m'],(length3(g,dtm)/o['m']-1)*100,H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
def posun(g,a,b,d,ramp=60):
    """mezi body a, b odsune čáru o d metrů vpravo po směru jízdy, s plynulým náběhem"""
    g=resample(g,6); i,j=nearest(g,a),nearest(g,b); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum((u-i)/r+(i==0),(j-u)/r+(j>=len(g)-1)),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
def F(i,a):
    """cesta otočená tak, aby začínala u bodu a (krátké a skoro rovné úseky podle výšky otočit nejde)"""
    g=way(i); return g if np.hypot(*(g[0]-a))<np.hypot(*(g[-1]-a)) else g[::-1]
def chain(a,*ids):
    """navazující cesty z OSM jedna za druhou od bodu a"""
    r=[]
    for i in ids: r.append(F(i,a)); a=r[-1][-1]
    return join(*r)
top={k:g[-1] for k,g in lift.items()}
hana=chain(top['a'],1014147722,321100687,834351690,575519147); milena=chain(top['a'],1014147722,321100517,1014147726); rozc=F(1014147722,top['a'])[-1]   # Hana a Milena jedou půl kilometru spolu
jitka=chain(top['a'],321100518,1014147726); aida=chain(top['b'],1014147724,321100686,1014147726)
renata=chain(top['c'],575519171); u5=F(321100689,[584,-138])[0]; pavla=join(cut(renata,top['c'],u5),chain(u5,321100689,1014147726))                       # Pavla začíná na Renatě
dan_b=chain(aida[-2],1014147725,834351687,834351689)                                       # Daniela II: z Modesgrundu k Haně, na kterou se před Pstružím napojí
dan_a=chain([564,-221],321103195,321103194); dan_p=chain([-601,-1070],122029966)            # Daniela I: z Renaty k Abertamům a kolem potoka na Modesgrund
dan_a=join(dan_a,dan_p[nearest(dan_p,dan_a[-1])][None])
P={'1':[posun(hana,hana[0],rozc,-8)],'2':[posun(milena,milena[0],rozc,8)],'3':[jitka],'4':[aida],'5':[posun(pavla,pavla[0],u5,9)],'6':[posun(renata,renata[0],u5,-9)],'7':[dan_b,dan_a,dan_p]}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.6,'2':.72,'3':.5,'4':.5,'5':.5,'6':.5,'7':.5}
NOTE={'1':'OSM, nahoře rozsunuto s 2','2':'OSM, nahoře rozsunuto s 1','5':'OSM, začátek rozsunutý s 6','6':'OSM, rozsunuto s 5','7':'OSM: Daniela II; další větve = Daniela I'}
pistes=[]; rows=[]
for k in SJ:
    o=SJ[k]; ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls; L=[length3(g,dtm) for g in ls]
    pistes.append(dict(id='sjezdovka:'+k,code=o['code'],name=o['name'],difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB[k]])))[0]))
    rows.append((o['code'],o['name'],L[0],sum(L[1:]),o['m'],(L[0]/o['m']-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),o['prev'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m (+další větve) / úředně  výška shora→dolů, převýšení (úředně)'); [print('  %-3s %-10s %4.0f (+%4.0f) / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f (%d)  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru'); [print('  %-3s %-20s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: Renata a Hana, jinde se podle webu areálu večer nelyžuje ----------
# U Renaty jsou to sloupy z ortofota (podél lanovky Abertamy). Hana je má po pravé straně ve směru jízdy asi po 38 metrech, tam je dopočítáme.
# Na Haně ale večerní lyžování v sezoně 2026/27 zatím neběží a záře v masce je jedna pro všechny lampy. Proto má Hana jen body lamp, ty se rozsvítí, až ji areál večer pustí.
lamps=[dict(at=[float(x),float(z)],lights=['sjezdovka:6']) for x,z in((588,-271),(591,-241),(598,-213),(617,-167),(625,-143),(629,-116),(635,-75),(642,-31),(645,-5),(647,32))]
g=resample(P['1'][0],7.6); t=np.gradient(ndi.gaussian_filter1d(g,2,axis=0),axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]
lamps+=[dict(at=out([g[i]+n[i]*24])[0],lights=['sjezdovka:1'],bezZare=True) for i in range(4,len(g)-3,5)]
# ---------- kamery: jen ty, u kterých název a výška z webu areálu sedí s jedním místem. Náměstíčko má na webu 940 m, v mapě areálu 710 m; Pstruží 781 m, i když lanovka tam začíná v 708 m. ----------
cameras=[dict(id=i,name=nm,at=out([p])[0]) for i,nm,p in(('plesivec','Plešivec',A(606,144)),('lanovka-nahore','Lanovka Pstruží, horní stanice',top['a']+A(4,-6)),('chalupa','Chalupa, dětský park',A(842,-532)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
def misto(n,kind,x,z,ele=None,station=None):
    o=dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z])))
    if station: o['station']=station
    pl.append(o)
misto('Plešivec','vrchol',606,169,1028)                              # výšku vrcholu píše i areál
misto('Jelení','vrchol',1707,-565,955)
for n,x,z in(('Abertamy',-854,-1332),('Pstruží',-640,1060),('Rybná',-1862,-690),('Lípa',2339,1208),('Hřebečná',-217,-2190)): misto(n,'obec',x,z)
misto('Modesgrund','sluzba',-262,140); misto('Dětský park','sluzba',846,-512)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
