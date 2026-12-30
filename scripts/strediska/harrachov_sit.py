"""sit.json: Harrachov, Čertova hora. Názvy, délky a převýšení z webu areálu (sjezdovky.html, lanovky.html), geometrie z OSM, přiřazení podle zimní mapy areálu a ortofota.
Čísla sjezdovek a písmena lanovek jsou z téže mapy, na webu areálu nejsou. Zákoutí má na mapě několik drobných vleků bez čitelného označení, proto tu má Z.
V OSM chybí Osvětlenka a trať v Zákoutí; pozor, „Modrá“, „Červená“ a „Modrá 500“ jsou v OSM zaniklé tratě na sousedním Studenově."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- úřední čísla: blok „info“ pod každým nadpisem ----------
def info(f):
    """nadpis → text rámečku info; web má místo ů občas ù, na číslech to nevadí"""
    s=open(f'{RAW}/{f}',encoding='utf8').read(); o={}
    for part in re.split(r'<h3[^>]*>',s)[1:]:
        t,rest=part.split('</h3>',1); m=re.search(r'<div class="col-container">(.*?)</div>\s*</div>',rest,re.S)
        if m: o[html.unescape(re.sub(r'<[^>]+>','',t)).strip()]=re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',m[1]))).replace('\xa0',' ')
    return o
num=lambda s,k: next((int(m[1].replace(' ','')) for m in [re.search(k+r'\s*:?\s*(\d[\d ]*) ?(?:m|osob)',s)] if m),None)
SW,LW=info('sjezdovky.html'),info('lanovky.html')
#     kód: (nadpis na webu, název u nás, barva)
SJ={'1':('Sjezdovka Červená I.','Červená I','cervena'),'2':('Sjezdovka Modrá','Modrá','modra'),'3':('Sjezdovka Černá','Černá','cerna'),'4':('Sjezdovka Červená II','Červená II','cervena'),'5':('Osvětlenka','Osvětlenka','modra'),
 '7':('Sjezdovka Amálka','Amálka','cervena'),'z':('Sjezdovka Zákoutí','Zákoutí','modra')}
LAN={'a':('Lanová dráha Delta','Lanovka Delta','sedacka4',4877256),'b':('Lanová dráha Alfa','Lanovka Alfa','sedacka4',4877257),'c':('Lyžařský vlek Doplik','Vlek Doplik','poma',92652247),
 'h':('Lyžařský vlek Amálka','Vlek Amálka','poma',51315640),'z':('Lyžařský vlek Zákoutí','Vlek Zákoutí','poma',506170788)}

# ---------- lanovky a vleky ----------
lift={k:updown(way(w),False) for k,(*_,w) in LAN.items()}; bot={k:g[0] for k,g in lift.items()}; top={k:g[-1] for k,g in lift.items()}
lifts=[]; lrows=[]
for k,(t,name,kind,_) in LAN.items():
    g=lift[k]; real=pylons(g,0); py=real if len(real)>2 else pylons(g,50,False); L,dh=num(LW[t],'Délka'),num(LW[t],'Převýšení')
    lifts.append(dict(id='vlek:'+k,code=k.upper(),name=name,kind=kind,line=out(g if len(real)>2 else g[[0,-1]]),pylons=out(py)))
    lrows.append((k.upper(),name,length3(g,dtm),L or '–',H(g[0]),H(g[-1]),H(g[-1])-H(g[0]),dh or '–','%d sloupů %s'%(len(py),'z OSM' if len(real)>2 else 'dopočteno')))

# ---------- sjezdovky ----------
def posun(g,a,b,d,ramp=60):
    """mezi body a, b odsune čáru o d metrů vpravo po směru jízdy, s plynulým náběhem"""
    g=resample(g,6); i,j=nearest(g,a),nearest(g,b); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum((u-i)/r+(i==0),(j-u)/r+(j>=len(g)-1)),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
louka=D(4904996); soutok=louka[0]                                      # spodek louky v Rýžovišti, kudy jedou Modrá i Červená I
odb=np.array([370.,755.])                                              # kde Modrá vyjede z lesa a rozdělí se kolem remízku (na mapě areálu 2a a 2b)
c2=join(D(4904992),D(176931598),D(176931601),D(44532853),D(44532855)); dop=lift['c'][::-1]
P={
 '1':[posun(join(nudge(D(4904994)),louka),soutok,louka[-1],-10)],
 '2':[posun(join(D(4904993),louka),soutok,louka[-1],10),D(30749379)],
 '3':[nudge(D(4904995))],
 # u Doplíku jede Červená II po straně dál od vleku, blíž k němu je Osvětlenka
 '4':[posun(c2,dop[0],dop[-1],10)],
 '5':[posun(join(dop[0][None],resample(dop,20)[1:-1],dop[-1][None]),dop[0],dop[-1],13,40)],
 '7':[D(51315643)],
 'z':[np.array([top['z'],[141.,-1037.],[121.,-1021.],[101.,-998.],[80.,-976.],[64.,-952.],bot['z']])],
}
assert set(P)==set(SJ)
LAB={'1':.42,'2':.42,'3':.5,'4':.32,'5':.5,'7':.5,'z':.5}
NOTE={'1':'OSM, dole rozsunuto s Modrou','2':'OSM, druhá čára = větev kolem remízku','4':'OSM, u Doplíku rozsunuto','5':'podél vleku Doplik','z':'podle louky na ortofotu'}
pistes=[]; rows=[]
for k,(t,name,dif) in SJ.items():
    L,dh=num(SW[t],'Délka'),num(SW[t],'Převýšení'); ls=[smooth(g,2.2,4 if L<450 else 6) for g in P[k]]; P[k]=ls; m=length3(ls[0],dtm)
    pistes.append(dict(id='sjezdovka:'+k,code=k.upper(),name=name,difficulty=dif,lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB[k]])))[0]))
    rows.append((k.upper(),name,m,L,100*(m/L-1),H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),dh,NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně (rozdíl)  výška shora→dolů, převýšení / úředně'); [print('  %-2s %-11s %4.0f / %4d (%+3.0f %%)   %4.0f→%4.0f   %3.0f / %3d  %s'%r) for r in rows]
print('LANOVKY  3D m / úředně, výška zdola→nahoru, převýšení / úředně'); [print('  %-2s %-14s %4.0f / %4s   %4.0f→%4.0f   %3.0f / %3s  %s'%r) for r in lrows]

# ---------- večerní osvětlení: jen Osvětlenka u Doplíku. Kde přesně lampy stojí, ortofoto neukáže: řada u vleku po 45 metrech je odhad ----------
g=resample(P['5'][0],5); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]
lamps=[dict(at=out([g[i]-n[i]*17])[0],lights=['sjezdovka:5']) for i in range(4,len(g)-3,9)]

# ---------- kamery: jen odkazy, místo podle názvu na webu areálu a značek kamer v jeho mapě ----------
cameras=[dict(id=i,name=nm,at=out([p])[0]) for i,nm,p in(('vrchol','Vrchol Čertovy hory',top['a']+[14,10]),('delta-dole','Lanovka v centru',bot['a']+[-14,8]),('alfa-dole','Lanovka Rýžoviště',bot['b']+[16,8]),('doplik','Lyžařský vlek Doplik',bot['c']+[-12,6]))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))

# ---------- místa: souřadnice OSM a ČHMÚ ----------
place('Harrachov, Nový Svět','stanice',50.781746,15.420036,675,'dole')
def misto(n,kind,la,lo,ele=None): place(n,kind,la,lo,ele)
misto('Čertova hora','vrchol',50.761727,15.4304179,1022); misto('Studená','vrchol',50.7474313,15.4566015,989); misto('Ptačinec','vrchol',50.7659002,15.4546003,951); misto('Janova skála','vrchol',50.7535084,15.437545,1001)
misto('Harrachov','obec',50.7720087,15.4315431); misto('Rýžoviště','obec',50.7596408,15.445709); misto('Studenov','obec',50.7475535,15.4471388)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
