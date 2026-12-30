"""sit.json: skiareál Malá Úpa. Názvy, barvy a úřední čísla z tabulek areálu (stav.html), kódy z jeho mapy (skimu.cz/files/images/Mapa-arealu.webp), geometrie z OSM.
Spojky v OSM nemají jména nebo mají cizí; přiřazení je podle mapy areálu, délek a převýšení. Spojka II. v OSM chybí, je vedená podle mapy areálu a ortofota."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- tabulky areálu ----------
def tabulka(nadpis):
    s=open(f'{RAW}/stav.html',encoding='utf8').read(); s=s[s.index(nadpis):]; rows=[]
    for r in re.findall(r'<tr>(.*?)</tr>',s[:s.index('</table>')],re.S):
        c=re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)
        if len(c)==5 and 'class="state' in c[0]: rows.append([re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',x))).strip() for x in c[1:]])
    return rows
cislo=lambda s:int(re.match(r'\d+',s.replace(' ',''))[0]); jm=lambda s: s.replace(' - ',' – ')
BARVA={'Lehká':'modra','Středně těžká':'cervena','Těžká':'cerna'}
KOD={'Pomezky':'1','Dětský Skimu Park Pomezky':'2','Trautenberk':'3','Kolbenka':'4','Moravanská spojka':'5','Rennerovka':'6','Vlčí spojka':'7','U Kostela 1000':'8','U Kostela 400':'9','Spojka I.':'10','Spojka II.':'11','Dětský Skimu Park U Kostela':'12','Hýbnerka':'13'}
PISMENO={'Pomezky':'A','Dětský park Pomezky – zastřešený pás':'B','Trautenberk':'D','Kolbenka':'E','Rennerovka':'F','U Kostela 1000':'G','U Kostela 400':'H','Dětský park U Kostela – dětský vlek':'I','Hýbnerka':'J'}
SJ={KOD[n]:dict(name=n,dif=BARVA[d],m=cislo(m),prev=cislo(v)) for d,n,m,v in tabulka('PROVOZ SJEZDOVEK')}
LAN={PISMENO[jm(n)].lower():dict(name=jm(n),m=cislo(m)) for n,_,m,_ in tabulka('PROVOZ VLEKŮ')}
SJ=dict(sorted(SJ.items(),key=lambda x:int(x[0]))); LAN=dict(sorted(LAN.items()))

# ---------- vleky ----------
#        cesta v OSM, druh, rozteč dopočtených sloupů (None = sloupy z OSM, 0 = bez sloupů)
LIFT={'a':(209049576,'kotva',75),'b':(1253317920,'pas',0),'d':(971170351,'kotva',70),'e':(856103687,'poma',60),'f':(108095001,'kotva',65),'g':(81096775,'kotva',75),'h':(108094985,'poma',60),'i':(476063686,'poma',40),'j':(1280952412,'poma',55)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
# dětský vlek U Kostela je v OSM vedený od silnice do svahu a tak ho kreslí i mapa areálu; oba konce leží skoro stejně vysoko, podle výšky by se obrátil
lift={k:way(w) if k=='i' else updown(way(w),False) for k,(w,_,_) in LIFT.items()}
lifts=[]; lrows=[]
for k,(w,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=[] if gap==0 else pylons(g,gap or 0,gap is None)
    lifts.append(dict(id='vlek:'+k,code=k.upper(),name=o['name'],kind=kind,line=out(g if gap is None else g[[0,-1]]),pylons=out(py)))
    lrows.append((k.upper(),o['name'],length3(g,dtm),o['m'],(length3(g,dtm)/o['m']-1)*100,H(g[0]),H(g[-1]),'bez sloupů' if gap==0 else '%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
D=lambda i: updown(way(i),True)
B=lambda *p: np.array(p,float)
top={k:g[-1] for k,g in lift.items()}; bot={k:g[0] for k,g in lift.items()}
kostel=D(81096760); rozc=[511,1042]                                    # rozcestí nad vlekem H: vpravo pokračuje U Kostela 1000 obloukem kolem louky, vlevo se jede na U Kostela 400
stopa=way(135875632)                                                   # Moravanská spojka vede po běžecké stopě („společná trasa lyžařů a běžkařů“ na mapě areálu)
P={
 '1':[join(top['a'][None],D(476061033)[1:],D(476061034))],
 '2':[D(1598737637)],
 '3':[D(1050569272),join(D(1050569280)[::-1] if H(D(1050569280)[0])<H(D(1050569280)[-1]) else D(1050569280),D(1050569273))],
 '4':[D(856103688),D(1050569271)],
 '5':[join(top['e'][None],cut(stopa,top['e'],stopa[-1]),cut(way(397857355),[8,603],[36,1040]))],
 '6':[D(108094991)],
 '7':[D(856103686)],
 '8':[join(top['g'][None],cut(kostel,kostel[0],rozc),D(108094988),cut(D(108094990),[391,1104],D(108094990)[-1]),bot['g'][None])],
 '9':[join(D(108094997)),cut(kostel,rozc,kostel[-1])],
 '10':[join(top['h'][None],B([420,966]),way(81096766)[::-1])],
 '11':[B([179,870],[168,905],[115,945],[55,985],[32,1010],[24,1040])],
 '12':[way(476063687)],
 '13':[at(lift['j'][::-1],np.linspace(0,1,9))+np.c_[np.sin(np.linspace(0,np.pi,9))*28,np.sin(np.linspace(0,np.pi,9))*-10]],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.42,'3':.5,'4':.3,'5':.45,'6':.45,'7':.5,'8':.3,'9':.62,'10':.55,'11':.5}
NOTE={'4':'OSM, i s větví k vleku D','5':'OSM: běžecká stopa','8':'OSM, dole obloukem podle mapy areálu','10':'OSM: spojovací cesta','11':'odhad: mapa areálu a ortofoto','13':'odhad: louka podél vleku J'}
pistes=[]; rows=[]
for k,o in SJ.items():
    ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls; m=length3(ls[0],dtm)
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=o['name'],difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((k,o['name'],m,o['m'],(m/o['m']-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),o['prev'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů, převýšení (úředně)'); [print('  %-3s %-28s %4.0f / %4d (%+3.0f %%)  %4.0f→%4.0f  %3.0f (%d)  %s'%r) for r in rows]
print('VLEKY  výška zdola→nahoru'); [print('  %-2s %-38s %4.0f / %4d (%+3.0f %%)  %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- kamery: areál u nich píše jen stanici nebo sjezdovku ----------
cameras=[dict(id=i,name=nm,at=out([p+np.array(d)])[0]) for i,nm,p,d in(('pomezky-dole','Pomezky, dolní stanice',bot['a'],(16,10)),('pomezky-nahore','Pomezky, horní stanice',top['a'],(16,-10)),
 ('kostel-400','U Kostela, sjezdovka 400',top['h'],(16,-10)),('kostel-nahore','U Kostela, horní stanice',top['g'],(12,14)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
for n,la,lo,e in(('Tabule',50.7529209,15.7921639,1284),('Čelo',50.7552318,15.8129113,1270),('Lysečinská hora',50.7253243,15.8301489,1190),('Kraví hora',50.7184675,15.804611,1072),('Haida',50.7320547,15.8011514,998)): place(n,'vrchol',la,lo,e)
for n,la,lo in(('Pomezní Boudy',50.7459455,15.8225556),('Černá Voda',50.7379166,15.8177893),('Malá Úpa',50.7240834,15.8137272)): place(n,'obec',la,lo)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=[],places=pl))
write_nordic()
