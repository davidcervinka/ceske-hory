"""sit.json: Rokytnice nad Jizerou. Názvy, barvy a úřední délky z tabulek areálu (svahy.html), geometrie z OSM, přiřazení čísel podle mapy areálu.
V OSM chybí Křížek (2) a Dědek (5a), jejich čáry vedou po loukách podle mapy areálu a ortofota. Výšky stanic areál píše jen do mapy."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- tabulky areálu ----------
S=re.sub(r'<!--.*?-->','',open(f'{RAW}/svahy.html',encoding='utf8').read(),flags=re.S)          # v poznámkách jsou buňky navíc (zasněžování, noční provoz)
def tabulka(i,n):
    rows=[]
    for r in re.findall(r'<tr>(.*?)</tr>',re.findall(r'<table class="sitour-table[^>]*>(.*?)</table>',S,re.S)[i],re.S):
        c=re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)
        if c: assert len(c)==n,(i,len(c)); rows.append([re.search(r'title="([^"]*)"',x)[1] if '<img' in x else re.sub(r'\s+',' ',html.unescape(x)).strip() for x in c])
    return rows
jm=lambda s: re.sub(r'\s*\([^)]*\)','',s)                             # „Kaprun I. (dětský fun park)“ je na štítek dlouhé
SJ={r[1]:dict(code=r[1],name=jm(r[2]),dif={'lehká':'modra','střední':'cervena','těžká':'cerna'}[r[3]],m=int(r[4].split()[0])) for r in tabulka(0,5)}
LAN={r[1].lower():dict(code=r[1],name=jm(r[2]),m=int(r[4].split()[0])) for r in tabulka(1,6)}
VYS={'a1':(None,907),'a2':(None,837),'a3':(None,1105),'a4':(None,1096),'a5':(None,1310),'a6':(None,847),'a7':(None,847)}       # horní stanice podle mapy areálu

# ---------- lanovky a vleky ----------
#        čára, druh, rozteč dopočtených sloupů (None = sloupy z OSM). Dětský pás (A9) v OSM není, je vidět na ortofotu
LIFT={'a1':(way(23590512),'sedacka4',None),'a2':(way(27556625),'poma',50),'a3':(way(27556622),'poma',None),'a4':(way(27556626),'poma',None),'a5':(way(27556621),'sedacka4',None),
 'a6':(way(27556623),'poma',45),'a7':(way(27556624),'poma',45),'a8':(way(29690392),'poma',45),'a9':(np.array([[-1052.7,958.],[-1051.3,982.]]),'pas',None)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(g,False) for k,(g,_,_) in LIFT.items()}
lifts=[]; lrows=[]
for k,(_,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=[] if kind=='pas' else pylons(g,gap or 0,gap is None)
    lifts.append(dict(id='vlek:'+k,code=o['code'],name=o['name'],kind=kind,line=out(g),pylons=out(py)))
    lrows.append((o['code'],o['name'],length3(g,dtm),o['m'],100*(length3(g,dtm)/o['m']-1),H(g[0]),H(g[-1]),VYS.get(k,(None,None))[1] or '?','%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
def posun(g,a,b,d,ramp=60):
    """mezi body a, b odsune čáru o d metrů vpravo po směru jízdy, s plynulým náběhem"""
    g=resample(g,6); i,j=nearest(g,a),nearest(g,b); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum((u-i)/r+(i==0),(j-u)/r+(j>=len(g)-1)),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
s1=join(D(922977532),D(210636436)); domky=D(210636433); dol=D(210636435)
spoj,rozc=domky[-1],dol[0]                                            # kde se Přibližovák od Horních Domků připojí k Turistické a kde ji zase opustí
s5=D(908965928); s4=join(D(987711479),D(908912922))
P={
 '1':[posun(nudge(s1),spoj,rozc,-8)],                                 # vlevo po směru jízdy
 '1a':[posun(join(domky,cut(s1,spoj,rozc),dol),spoj,rozc,8)],
 '1b':[D(210636438)],
 '1c':[D(210636434)],
 '1d':[D(210636437)],
 '2':[join(lift['a2'][-1][None],[[-482.,312.],[-512.,342.],[-538.,392.],[-556.,446.],[-572.,500.],[-585.,556.],[-588.,606.],[-572.,642.]],lift['a2'][0][None])],
 '3':[nudge(D(210634533))],
 '4':[s4],
 '5':[nudge(s5)],
 '5a':[join(s5[nearest(s5,[95,455])][None],[[48.,446.],[2.,428.],[-52.,396.],[-98.,352.],[-134.,312.]],lift['a3'][0][None])],
 '6':[D(1350493035)],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.22,'1a':.78,'1b':.3,'1c':.68,'1d':.5,'2':.55,'3':.42,'4':.45,'5':.4,'5a':.5,'6':.62}
NOTE={'1':'OSM, u Přibližováku rozsunuto','1a':'OSM: od horní stanice A1 kus po Turistické a dolů','2':'podle mapy areálu a ortofota','5a':'podle mapy areálu a ortofota','4':'OSM i s nájezdem z Červené','6':'OSM, autor čáry ji má za přibližnou'}
pistes=[]; rows=[]
for k in SJ:
    o=SJ[k]; ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls; m=length3(ls[0],dtm)
    pistes.append(dict(id='sjezdovka:'+k,code=o['code'],name=o['name'],difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((o['code'],o['name'],m,o['m'],100*(m/o['m']-1),H(ls[0][0]),H(ls[0][-1]),NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně (rozdíl)  výška shora→dolů'); [print('  %-3s %-14s %4.0f / %4d (%+3.0f %%)   %4.0f→%4.0f  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru (horní podle mapy areálu)'); [print('  %-3s %-26s %4.0f / %4d (%+3.0f %%)   %4.0f→%4.0f (%s)  %s'%r) for r in lrows]

# ---------- kamery: areál u kamer píše jen jména; místo je jisté u Lysé hory, kde ji má i na mapě u horní stanice lanovky ----------
cameras=[dict(id='lysa-hora',name='Lysá hora',at=out([lift['a5'][-1]+np.array([-24.,12.])])[0])]
# ---------- místa (souřadnice OSM) ----------
place('Dvoračky','stanice',50.748172,15.514525,1115,'stred')
for n,x,z,e in(('Lysá hora',1034,-883,1344),('Kotel',2427,-741,1435),('Plešivec',-1103,-1648,1209),('Čertova pláň',-1412,-543,974),('Vlčí hřeben',1046,1477,1140)): pl.append(dict(name=n,kind='vrchol',at=[x,z],elevation=e))
for n,x,z in(('Rokytnice nad Jizerou',-2183,2102),('Horní Domky',-625,10),('Rokytno',-991,1960)): pl.append(dict(name=n,kind='obec',at=[x,z],elevation=round(H([x,z]))))
for n,x,z in(('Ručičky',-738,-410),('Bouda Dvoračky',1165,-170)): pl.append(dict(name=n,kind='sluzba',at=[x,z],elevation=round(H([x,z]))))
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=[],places=pl))
write_nordic()
