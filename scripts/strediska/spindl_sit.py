"""sit.json: Skiareál Špindlerův Mlýn. Názvy, barvy a úřední čísla z tabulek areálu (lanovky.html, sjezdovky.html), geometrie z OSM.
Souběžné sjezdovky (3/4, 6/6a/6b/6c) mají v OSM jednu čáru; rozsunou se vedle sebe, ať se ve scéně nepřekrývají."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
import forest as _les

def mlady_les():
    """Na hřebenech rostly při lidarovém měření stromky pod 4 m; dnes je to podle ortofota hustý zelený les. Doplní je do porost.npy, opakované spuštění nic nezmění."""
    c=_les.current_canopy().copy(); _,can,known=rasters(); o=np.array(Image.open(f'{RAW}/orto-cela.jpg').convert('RGB'),np.float32)
    lum=ndi.gaussian_filter(o@np.array([.3,.59,.11],np.float32),1.6); r=ndi.gaussian_filter(o[...,0]-o[...,1],1.6); low=ndi.gaussian_filter(np.minimum(can,5),1.5)
    wood=_les.poly_mask(lambda t:t.get('landuse')=='forest' or t.get('natural')=='wood'); bld=ndi.binary_dilation(_les.poly_mask(lambda t:'building' in t),iterations=1)
    new=wood&known&~bld&(c<=4)&(((r<-7.5)&(lum<98)&(low>.9))|((r<-8.5)&(lum<92))); rng=np.random.default_rng(5); n=ndi.gaussian_filter(rng.normal(size=c.shape),1); n/=n.std()
    c[new]=np.clip(4.4+low[new]*.8+n[new],4.2,9); np.save(f'{RAW}/porost.npy',c); _les._c=c; print('mladý les: doplněno %.1f %% desky'%(new.mean()*100))
mlady_les()
from sit import *

# ---------- tabulky areálu ----------
def tabulka(f,n):
    s=open(f'{RAW}/{f}',encoding='utf8').read(); rows=[]
    for r in re.findall(r'<tr id="item_\d+">(.*?)</tr>',s,re.S):
        c=re.findall(r'<td[^>]*>(.*?)</td>',r,re.S); assert len(c)==n,(f,len(c))
        rows.append([re.search(r'/(\w+)\.png',x)[1] if '<img' in x else re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',x))).strip() for x in c])
    return rows
LAN={r[2].lower():dict(code=r[2],name=r[3],m=int(r[4]),dole=int(r[6]),nahore=int(r[7])) for r in tabulka('lanovky.html',9)}
SJ={r[2].lower():dict(code=r[2],name=r[3],dif={'xobtiaz1':'modra','xobtiaz2':'cervena','xobtiaz3':'cerna'}[r[1]],m=int(r[7]),nahore=int(r[9]),dole=int(r[10])) for r in tabulka('sjezdovky.html',11)}
jm=lambda s: s.replace(' - ',' – ')

# ---------- lanovky a vleky ----------
#        cesta v OSM, druh, rozteč dopočtených sloupů (None = sloupy z OSM)
LIFT={'a':(1559005234,'sedacka6',105),'b':(29292430,'sedacka4',None),'c':(28577865,'sedacka6',None),'d':(27595087,'sedacka4',None),'e':(28577866,'sedacka2',None),'f':(109002848,'kotva',70),
 'i':(46725108,'kotva',75),'j':(108211378,'poma',50),'k':(72658077,'poma',75),'l':(531759789,'sedacka4',None),'m1':(27595198,'poma',42),'m2':(46725389,'poma',46),'n':(46724478,'sedacka4',None),'p':(28577868,'kotva',None)}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(way(w),False) for k,(w,_,_) in LIFT.items()}
lifts=[]; lrows=[]
for k,(w,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=pylons(g,gap or 0,gap is None)
    lifts.append(dict(id='vlek:'+k,code=o['code'],name=jm(o['name']),kind=kind,line=out(g[[0,-1]] if gap else g),pylons=out(py)))
    lrows.append((o['code'],jm(o['name']),length3(g,dtm),o['m'],H(g[0]),H(g[-1]),o['dole'],o['nahore'],'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
def posun(g,a,b,d,ramp=60):
    """mezi body a, b odsune čáru o d metrů vpravo po směru jízdy, s plynulým náběhem"""
    g=resample(g,6); i,j=nearest(g,a),nearest(g,b); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum((u-i)/r+(i==0),(j-u)/r+(j>=len(g)-1)),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
top={k:g[-1] for k,g in lift.items()}; bot={k:g[0] for k,g in lift.items()}
t4=nudge(D(38657726),24,60); t5=D(47892495); h2=D(48029619); h6a=D(48029621); fis=D(108090332)
j34=way(29420234)[0]; j34=j34 if H(j34)>800 else way(29420234)[-1]                              # kde se Hromovka II odpojí od Turistické
k4=way(48029625)[-1] if np.hypot(*(way(48029625)[-1]-top['b']))>20 else way(48029625)[0]        # Turistická pod horní stanicí Hromovky
s6=[D(673449161),D(108090326)]; h6c=cut(way(48029646),s6[1][-1],bot['e']); a6,b6,c6=s6[0][0],s6[0][-1],s6[1][-1]
velka=join(cut(t5,t5[0],fis[0]),fis,cut(h6a,fis[-1],a6),*s6,h6c[:nearest(h6c,D(108090333)[0])],D(108090333))
p17=np.array([[-1815,216],[-1872,232],[-1960,268],[-2050,303],[-2088,322]])                     # Cvičná louka: střed louky mezi vleky M1 a bývalým M
P={
 '1':[join(nudge(D(1246920021)),[[-466,1499],[-479,1463]]),D(1595920082)],
 '2':[nudge(h2)],
 '3':[posun(join(top['b'][None],way(48029625) if np.hypot(*(way(48029625)[0]-top['b']))<20 else way(48029625)[::-1],cut(t4,k4,j34),D(29420234)),k4,j34,-9)],
 '4':[posun(t4,k4,j34,9)],
 '5':[nudge(t5)],
 '5a':[D(48029643)],
 '6':[posun(velka,fis[-1],velka[-1],-9)],
 '6a':[posun(cut(h6a,h6a[0],b6),fis[-1],b6,9)],
 '6b':[posun(s6[1],b6,c6,9,1)],
 '6c':[posun(h6c,c6,h6c[-1],9,1)],
 '7':[join(top['i'][None],nudge(join(D(108090328),D(908906558),cut(D(108090322),D(908906558)[-1],D(108090322)[-1]))))],
 '9':[D(108090329)],
 '10':[D(150474761)],
 '11':[D(449632056)],
 '12':[nudge(D(29420320))],
 '13':[nudge(D(48029640),30,75)],
 '14':[join(nudge(D(48029627),30,75),D(422765996),D(263136117),bot['d'][None])],
 '15':[join(nudge(D(1263237509)),[[-512,1400],[-487,1450]])],
 '16':[nudge(D(48029631),30,80)],
 '17':[p17],
 '18':[D(672698731)],
 '19':[join(D(108209848),D(38657014),D(1484399196))],
 '20':[nudge(D(48029633)),D(48029637)],
 '21':[nudge(D(474402697),20,60)],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.55,'2':.62,'3':.8,'4':.13,'5':.42,'6':.12,'6a':.3,'6c':.55,'14':.33,'15':.6,'16':.42,'18':.4}
NOTE={'1':'OSM + konec u terminálu P1','15':'OSM + most k terminálu P1','6':'OSM, rozsunuto','6a':'OSM, rozsunuto','6b':'OSM, rozsunuto','6c':'OSM, rozsunuto','3':'OSM, rozsunuto','4':'OSM, rozsunuto','17':'odhad podle louky','7':'OSM + výstup z vleku'}
pistes=[]; rows=[]
for k in SJ:
    o=SJ[k]; ls=[smooth(g,5 if k in('13','14','16') else 2.5) for g in P[k]]; P[k]=ls
    pistes.append(dict(id='sjezdovka:'+k,code=o['code'],name=jm(o['name']),difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((o['code'],jm(o['name']),length3(ls[0],dtm),o['m'],H(ls[0][0]),H(ls[0][-1]),o['nahore'],o['dole'],NOTE.get(k,'OSM')))
klic=lambda p:(int(re.match(r'\d+',p['code'])[0]),p['code']); pistes.sort(key=klic); rows.sort(key=lambda r:klic({'code':r[0]}))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů (úředně)'); [print('  %-3s %-27s %4.0f / %4d   %4.0f→%4.0f (%d→%d)  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru'); [print('  %-3s %-27s %4.0f / %4d   %4.0f→%4.0f (%d→%d)  %s'%r) for r in lrows]

# ---------- večerní osvětlení: Hromovka I (mapa areálu: řada lamp po západní straně od horní stanice k dolní; OSM lit=yes); rozteč je odhad ----------
g=resample(P['2'][0],6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[t[:,1],-t[:,0]]                 # vlevo po směru jízdy = západ
lamps=[dict(at=out([g[i]+n[i]*18])[0],lights=['sjezdovka:2']) for i in range(4,len(g)-3,9)]
# ---------- kamery: poloha podle toho, co je na obrazu vidět (stanice, sloupy, chaty) ----------
cameras=[dict(id=i,name=nm,at=[x,z]) for i,nm,x,z in(('medvedin','Medvědín',-1200,-590),('medvedin-vlek','Medvědín, vlek',-352,-128),('na-plani','Na Pláni',1243,3128),
 ('svaty-petr','Svatý Petr',1012,1758),('hromovka','Hromovka',408,2640),('horni-misecky','Horní Mísečky',-2128,338))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa (souřadnice OSM) ----------
def misto(n,kind,x,z,ele=None,station=None):
    o=dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z])))
    if station: o['station']=station
    pl.append(o)
place('Labská bouda','stanice',50.769883,15.544927,1320,'vrchol')
for n,la,lo,e in(('Medvědín',50.7416621,15.5819096,1235),('Pláň',50.7062111,15.6209268,1198),('Stoh',50.7180033,15.6496176,1319),('Železný vrch',50.7380831,15.6274665,1321),('Kozí hřbety',50.7351476,15.6415863,1318),
 ('Malý Šišák',50.759177,15.6486309,1439),('Čihadlo',50.7641685,15.6283752,1216),('Ptačí kámen',50.7695568,15.5975842,1310),('Zlaté návrší',50.7503065,15.554212,1411),('Mechovinec',50.7275783,15.5701233,1081)): place(n,'vrchol',la,lo,e)
place('Špindlerův Mlýn','obec',50.7256448,15.6067567); place('Horní Mísečky','obec',50.7363366,15.5690898)
for n,x,z in(('Bedřichov',-191,1137),('Svatý Petr',2216,1154),('Labská',-1600,2060),('Davidovy boudy',175,-2389),('Dolní Mísečky',-3761,573)): misto(n,'obec',x,z)
misto('Labská přehrada','sluzba',-895,2200)
for n,i in(('Špindlerova bouda',20897239),('Moravská bouda',31126083),('Medvědí bouda',27594740),('Brádlerovy boudy',32597735),('Vrbatova bouda',20900544),('Bouda Bílé Labe',31128149),('Erlebachova bouda',31128152)):
    q=way(i).mean(0); misto(n,'sluzba',*out([q])[0])
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
