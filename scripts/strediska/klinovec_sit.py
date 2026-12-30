"""sit.json: Skiareál Klínovec. Kódy, názvy, barvy a úřední čísla z tabulek areálu (stav.html), geometrie z OSM ověřená podle ortofota ČÚZK a mapy areálu (klinovec.cz/mapa).
Fichtelberg za hranicí má v OSM stejná čísla i písmena, proto se bere jen podle id cesty, nikdy podle ref. Sousední Novako u Božího Daru k areálu nepatří."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- tabulky areálu ----------
def tabulka(tid,n):
    s=open(f'{RAW}/stav.html',encoding='utf8').read(); i=s.index(f'id="{tid}"'); rows=[]
    for r in re.findall(r'<tr class=[^>]*>(.*?)</tr>',s[i:s.index('</table>',i)],re.S):
        c=[re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',x))).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)]; assert len(c)==n,(tid,len(c)); rows.append(c)
    return rows
# areál píše názvy pokaždé trochu jinak („neklid Karásek I.“, „U Pomy“); LD = lanová dráha
def jm(s): s=re.sub(r'^LD ','',s).replace(' - ',' – ').replace('U Pomy','U pomy').replace('Dar za Prahou','Dar Za Prahou'); return s[0].upper()+s[1:]
LAN={r[0].lower():dict(code=r[0],name=jm(r[1]),m=int(r[4])) for r in tabulka('liftsdata2',7)}
SJ={r[0]:dict(code=r[0],name=jm(r[1]),m=int(r[2]),prev=int(r[4]),dif={'lehká':'modra','střední':'cervena','těžká':'cerna'}[r[5]]) for r in tabulka('slopesdata2',8)}

# ---------- lanovky a vleky ----------
#        čára, druh, rozteč dopočtených sloupů (None = sloupy z OSM). Pásy I a J jsou vidět na ortofotu a délkou sedí na metr; T a U taky, který je který, říká jen mapa areálu (U blíž k lanovce)
LIFT={'a':(way(186975104),'sedacka4',None),'b':(way(122592136),'sedacka4',None),'c':(way(61751504),'sedacka4',None),'d':(way(52612041),'sedacka4',None),'e':(way(52612045),'poma',70),'f':(way(52612026),'poma',55),
 'h':(way(52612048),'poma',60),'i':(np.array([[-851.,1366.],[-796.,1334.]]),'pas',None),'j':(way(1377050473),'pas',None),'k':(way(71275458),'sedacka4',None),'l':(way(52612022),'kotva',None),'n':(way(52612037),'kotva',None),
 'p':(way(52612034),'kotva',None),'r':(way(331505450),'kotva',None),'s':(way(680720821),'kotva',60),'t':(way(1377050475),'pas',None),'u':(way(1377050474),'pas',None),'v':(way(648799569),'pas',None)}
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
D=lambda i: updown(way(i),True)
def F(i,a):
    """cesta otočená tak, aby začínala u bodu a (krátké a skoro rovné úseky podle výšky otočit nejde)"""
    g=way(i); return g if np.hypot(*(g[0]-a))<np.hypot(*(g[-1]-a)) else g[::-1]
def chain(a,*ids):
    """navazující cesty z OSM jedna za druhou od bodu a"""
    r=[]
    for i in ids: r.append(F(i,a)); a=r[-1][-1]
    return join(*r)
top={k:g[-1] for k,g in lift.items()}; bot={k:g[0] for k,g in lift.items()}
def podel(k,d,u0=0,u1=1):
    """čára vedle vleku k, d metrů vpravo po směru jízdy; u OSM ploch bez vlastní čáry"""
    a,b=top[k],bot[k]; t=(b-a)/np.hypot(*(b-a)); n=np.array([-t[1],t[0]]); return np.array([a+(b-a)*u0,a+(b-a)*(u0+.12)+n*d,a+(b-a)*(u1-.12)+n*d,a+(b-a)*u1])
jach=join(top['a'][None],D(331998925),D(371482300),D(1114975610)); laz=F(979781894,[513,925]); odb=laz[0]   # Lázeňská začíná společně s Jáchymovskou, odpojí se až po 800 metrech
lazd=chain(laz[0],979781894,637977086,371482299,1250929139,484485383,948792545)
rondo=join(top['a'][None],chain([1046,430],1084480987,631354729,1084480988)); moser=D(93110421); mu=moser[0]                       # Rondo se u Neklidu připojí k Moseru a jede po něm až ke Štikovce
leva=D(93110418); kriz=rondo[-1]; spolu=cut(leva,kriz,leva[-1])                                                                      # k Moseru jede Rondo po konci Neklid Levé
funpark=D(134427272)
park=np.array([[1480.,-507.],[1494,-541],[1520,-592],[1547,-642],[1572,-690],[1602,-742],[1634,-784],[1658,-807]])                   # mezi vlekem MiniAreál a vnějším okrajem louky
kidsi=np.array([[-792.,1339.],[-815,1356],[-838,1370],[-852,1377]]); kidsj=np.array([[-800.,1380.],[-818,1394],[-836,1408]])          # louky podél pásů Huga I. a II.
neklidp=np.array([[-1078.,-590.],[-1092,-545],[-1106,-495],[-1112,-440],[-1125,-390],[-1146,-343]])                                 # louka mezi Levou a Karáskem
P={
 '1':[posun(jach,jach[0],odb,-9)],
 '2':[D(52531459)],
 '2a':[chain(D(129583114)[0],129583114,155858504,1188808243)],
 '3':[D(55797350)],
 '3a':[D(149953787)],
 '3b':[chain([2141,-701],150407525,150407529,150407532)],
 '4':[join(top['e'][None],D(52523076),D(134427274)),D(55797346)],
 '5':[D(52531466)],
 '6':[park],
 '7':[cut(funpark,[1456,-600],funpark[-1])],
 '8':[join(D(149953779),D(438834876)),D(55797331)],
 '9':[join(D(55797339),bot['h'][None])],
 '10':[chain(top['c'],149953782,134427271)],
 '11':[D(129583102)],
 '12':[kidsi,kidsj],
 '13':[D(648799571)],
 '14':[D(93110422),D(648799572)],
 '15':[posun(leva,kriz,leva[-1],7),D(93110424)],
 '16':[D(93110420)],
 '17':[D(93110428)],
 '18':[posun(join(D(1280694270),moser),mu,moser[-1],7)],
 '19':[D(93110414)],
 '20':[D(93110417)],
 '21':[D(451997995),np.array([[-1104.,-711.],[-1185,-711],[-1262,-714],[-1324,-744],[-1390,-773],[-1454,-794]])],
 '22':[podel('r',28),podel('r',-15)],
 '23':[D(640616442)],
 '24':[posun(join(rondo,spolu,moser,chain(moser[-1],631354728,715981144,715981143,491082549,491082548,715981145),bot['a'][None]),kriz,moser[-1],-7)],
 '25':[D(631971932)],
 '26':[chain([353,693],52531468,177044709,31485108)],
 '27':[neklidp],
 '28':[posun(join(cut(jach,jach[0],odb),lazd,cut(jach,lazd[-1],jach[-1])),jach[0],odb,9)],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.62,'2':.45,'3':.45,'8':.42,'10':.3,'24':.36,'28':.68,'18':.75,'15':.35,'16':.45,'17':.35,'22':.5,'26':.5,'4':.55,'9':.5,'21':.35}
NOTE={'1':'OSM, rozsunuto','28':'OSM, začátek společný s 1','24':'OSM, po 18 rozsunuto','18':'OSM, rozsunuto','15':'OSM + spojka k vleku P','4':'OSM + spojka k Pařezovce','6':'odhad podle louky a mapy areálu','7':'OSM (tam jako 6)','12':'odhad podle louky','27':'odhad podle louky','21':'OSM + spojka od Štikovky','22':'OSM: plocha kolem vleku'}
pistes=[]; rows=[]
for k in SJ:
    o=SJ[k]; ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls; L=[length3(g,dtm) for g in ls]
    pistes.append(dict(id='sjezdovka:'+k,code=o['code'],name=o['name'],difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((o['code'],o['name'],L[0],sum(L[1:]),o['m'],(L[0]/o['m']-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),o['prev'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m (+další větve) / úředně  výška shora→dolů, převýšení (úředně)'); [print('  %-3s %-26s %4.0f (+%3.0f) / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f (%d)  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru'); [print('  %-3s %-20s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: jen Dámská (večer „ano“ v tabulce). Sloupy jsou vidět na ortofotu: po levé straně ve směru jízdy, zhruba po 31 metrech ----------
g=resample(P['2'][0],6.2); t=np.gradient(ndi.gaussian_filter1d(g,2,axis=0),axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[t[:,1],-t[:,0]]
lamps=[dict(at=out([g[i]+n[i]*22])[0],lights=['sjezdovka:2']) for i in range(4,len(g)-3,5)]
# ---------- kamery: areál uvádí jen název místa. U Dámské a Přemostěné z něj nejde poznat, kde na kilometru a půl stojí, na mapě proto nejsou ----------
cameras=[dict(id=i,name=nm,at=out([p])[0]) for i,nm,p in(('vrchol','Vrchol',np.array([1040.,190.])),('jachymovska','Jáchymovská, střed sjezdovky',at(P['1'][0],np.array([.5]))[0]+[0,-30]),('hugo','Dětský park u Huga',np.array([-822.,1376.])),('miniareal','Miniareál',top['f']+[-14,8]))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
def misto(n,kind,x,z,ele=None,station=None):
    o=dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z])))
    if station: o['station']=station
    pl.append(o)
misto('Klínovec','stanice',1022,239,1244,'vrchol')                    # stanice ČHMÚ stojí 150 m od vrcholu
for n,x,z,e in(('Macecha',2783,58,1114),('Černá skála',1455,1995,1130),('Dub',-1896,1094,1001)): misto(n,'vrchol',x,z,e)
for n,x,z in(('Boží Dar',-2028,-1351),('Loučná pod Klínovcem',2047,-2252),('Háj',2830,-1359),('Oberwiesenthal',1306,-2332)): misto(n,'obec',x,z)
misto('Neklid','sluzba',-1085,-770); misto('Jáchymov, lanovka','sluzba',-925,1450); misto('Suchá, lanovka Dámská','sluzba',2170,-560)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
# Úpravu stop ukazuje web Krušné hory aktivně jen na české straně, německé stopy kolem Fichtelbergu proto vynecháme (za hranicí nemá data ani ČÚZK).
kn=ndi.binary_dilation(known,iterations=8); tr=[]
for t in json.load(open(f'{OUT}/bezky.json'))['tracks']:
    g=np.array(t['line']); r,c=np.clip(np.round(px(g)[:,::-1]).astype(int),0,N-1).T; idx=np.where(kn[r,c])[0]
    for run in np.split(idx,np.where(np.diff(idx)>1)[0]+1) if len(idx) else []:
        if len(run)>1 and length(g[run])>15: tr.append(dict(t,line=out(g[run])))
write_json('bezky.json',dict(tracks=tr)); print('na české straně: %d úseků, %.1f km'%(len(tr),sum(length(np.array(t['line'])) for t in tr)/1000))
