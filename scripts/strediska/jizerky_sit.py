"""sit.json: Tanvaldský Špičák a Severák, bezky.json: Jizerská magistrála. Kódy, názvy, délky a barvy z interaktivních map areálu (spicak.html, severak.html), geometrie z OSM.
Co v OSM chybí (pojízdné pásy, dětské hřiště, Spojovací), je podle ortofota ČÚZK a panoramatické mapy areálu; v tabulce dole je u toho „ortofoto“ nebo „odhad“."""
import re,collections
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from common import *
import forest as _les

def mlady_les():
    """Náhorní plošina se po kalamitě znovu zalesnila: při lidarovém měření byly stromky pod 4 m, dnes je to podle ortofota hustý zelený les. Doplní je do porost.npy, opakované spuštění nic nezmění."""
    c=_les.current_canopy().copy(); _,can,known=rasters(); o=np.array(Image.open(f'{RAW}/orto-cela.jpg').convert('RGB'),np.float32)
    lum=ndi.gaussian_filter(o@np.array([.3,.59,.11],np.float32),1.6); r=ndi.gaussian_filter(o[...,0]-o[...,1],1.6); low=ndi.gaussian_filter(np.minimum(can,5),1.5)
    wood=_les.poly_mask(lambda t:t.get('landuse')=='forest' or t.get('natural')=='wood'); bld=ndi.binary_dilation(_les.poly_mask(lambda t:'building' in t),iterations=1)
    new=wood&known&~bld&(c<=4)&(((r<-7.5)&(lum<98)&(low>.9))|((r<-8.5)&(lum<92))); rng=np.random.default_rng(5); n=ndi.gaussian_filter(rng.normal(size=c.shape),1); n/=n.std()
    c[new]=np.clip(4.4+low[new]*.8+n[new],4.2,9); np.save(f'{RAW}/porost.npy',c); _les._c=c; print('mladý les: doplněno %.1f %% desky'%(new.mean()*100))
mlady_les()
from sit import *

# ---------- mapy areálu ----------
def mapa(f):
    s=open(f'{RAW}/{f}',encoding='utf8').read(); d,_=json.JSONDecoder().raw_decode(s[s.index('mapdata:')+8:].lstrip())
    return {k:{str(v['objid']):v['dbdata'] for v in d[k].values()} for k in('downhill','lifts')}
SP,SE=mapa('spicak.html'),mapa('severak.html')
jm=lambda s: re.sub(r'\.$','',re.sub(r'^(Tanvaldský )?Špičák (I+) - ','Špičák \\2 – ',s).replace(' - ',' – '))
# Obtížnost: 1 lehká, 2 střední, 4 lehká až střední; u smíšené platí ta těžší. Slalomák mapa kreslí v tabulce areálu jako 3,5 (střední až těžká) a 3,6 (lehká až střední).
BARVA={'1':'modra','2':'cervena','4':'cervena'}

# ---------- vleky ----------
#            cesta v OSM (nebo body), druh, rozteč dopočtených sloupů (None = sloupy z OSM)
pas=lambda a,b: np.array([a,b],float)
LIFT={'a':('A',98705900,'sedacka4',None),'b':('B',36984892,'sedacka4',None),'c':('C',310921343,'poma',48),'d':('D',310921342,'poma',45),'e':('E',310921344,'poma',45),'f':('F',98705908,'poma',40),'g':('G',1280701983,'poma',40),
 'h':('H',pas((2750.5,4885),(2756,4932)),'pas',None),'i':('I',pas((2757,4941),(2762,4969)),'pas',None),
 'sa':('A',101510304,'poma',45),'sb':('B',101510299,'poma',45),'sc':('C',101511915,'poma',42),'sd':('D',101511910,'poma',42),'se':('E',pas((-3718,2864.5),(-3666,2864)),'pas',None),'sf':('F',101510306,'poma',42),'sg':('G',101510300,'poma',42),
 'sh':('H',101516681,'kotva',50),'si':('I',101516687,'poma',50),'sj':('J',101516689,'poma',42),'sk':('K',101516698,'poma',42)}
data=lambda k,druh: (SE if k[0]=='s' else SP)[druh]
assert {k[-1].upper() for k in LIFT if k[0]!='s'}==set(SP['lifts']) and {k[1].upper() for k in LIFT if k[0]=='s'}==set(SE['lifts'])
lift={k:updown(way(w) if isinstance(w,int) else w,False) for k,(_,w,_,_) in LIFT.items()}
lifts=[]; lrows=[]
for k,(code,w,kind,gap) in LIFT.items():
    g=lift[k]; o=data(k,'lifts')[code]; real=pylons(g,0) if kind!='pas' else []; py=real if len(real)>2 else pylons(g,gap or 100,False) if kind!='pas' else []
    lifts.append(dict(id='vlek:'+k,code=code,name=jm(o['nazev']),kind=kind,line=out(g[[0,-1]] if len(g)<4 and k!='si' else g),pylons=out(py)))
    lrows.append((k,jm(o['nazev']),length3(g,dtm),int(o['delka']),H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'z OSM' if len(real)>2 else 'dopočteno') if kind!='pas' else 'ortofoto'))

# ---------- sjezdovky ----------
def posun(g,a,b,d,ramp=50):
    """mezi body a, b odsune čáru o d metrů vpravo po směru jízdy, s plynulým náběhem"""
    g=resample(g,6); i,j=nearest(g,a),nearest(g,b); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum((u-i)/r+(i==0),(j-u)/r+(j>=len(g)-1)),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
top={k:g[-1] for k,g in lift.items()}; bot={k:g[0] for k,g in lift.items()}
slal=nudge(D(1350742830)); zal=nudge(D(1350742831),20,60); ruk=nudge(D(1350742835)); u6=nearest(zal,ruk[0]); u3=nearest(zal,slal[-1])
s35=join(slal,ruk); s36=join(slal,zal[u3:]) if u3 else join(slal,zal)
k3=way(101511903); k3=k3 if np.hypot(*(k3[0]-top['sc']))<30 else k3[::-1]; k3b=way(101511902); k3b=k3b if H(k3b[0])>H(k3b[-1]) else k3b[::-1]; ar2=D(101510313)
P={
 '1':[nudge(D(1347749739)),D(1350742839)],
 '2':[nudge(join(D(1350742828),cut(D(1350742827),D(1350742828)[-1],D(1350742827)[-1])))],
 '3,5':[posun(s35,s35[0],s35[-1],7)],
 '3,6':[posun(s36,s36[0],s36[-1],-7)],
 '4':[nudge(D(1350742829),24,60)],
 '5':[posun(join(top['c'][None],ruk),ruk[0],ruk[-1],-7)],
 '6':[posun(join(top['c'][None],zal[max(u3,1):]),zal[min(u3+8,len(zal)-1)],zal[-1],7)],
 '7':[D(1350742836)],
 '8':[np.array([[2659,5072],[2673,5048],[2681,5000],[2684,4950],[2684,4890],[2686,4840],[2689,4796]],float)],
 '9':[np.array([[2750,4966],[2747,4948],[2744,4928]],float)],
 's1':[D(101510296)],'s2':[ar2],'s3':[join(cut(k3,k3[0],k3b[0]),k3b,cut(ar2,k3b[-1],ar2[-1]))],
 's4':[D(101511906)],'s5':[D(101511913)],
 's6':[np.array([[-3664,2866],[-3668,2877],[-3682,2881],[-3702,2879],[-3720,2869]],float)],
 's7':[D(101510303)],'s8':[D(101510316)],'s9':[D(101516685),D(101516686)],
 's10':[join(D(101516696),D(101516697),D(101516684))],
 's11':[np.array([[-3741,3188],[-3775,3197],[-3812,3190],[-3843,3161],[-3870,3130],[-3896,3096],[-3907,3062],[-3893,3034],[-3862,3018],[-3825,3000],[-3799,2970],[-3789,2940],[-3767,2903]],float)],
 's12':[D(101516693),D(101516695)],
}
kod=lambda k: k[1:] if k[0]=='s' else k
TAB={k:data(k,'downhill').get(kod(k)) for k in P}
TAB['3,5']=dict(nazev='Slalomák do Rukávu',delka=1480,prevyseni=270); TAB['3,6']=dict(nazev='Slalomák',delka=1050,prevyseni=220)      # jen v tabulce na skijizerky.cz, mapa je nemá
DIF={k:BARVA[t['obtiznost']] for k,t in TAB.items() if 'obtiznost' in t}|{'3,5':'cerna','3,6':'cervena'}
assert {kod(k) for k in P if k[0]=='s'}==set(SE['downhill']) and {k for k in P if k[0]!='s'}-{'3,5','3,6'}==set(SP['downhill'])
NOTE={'3,5':'OSM, rozsunuto','3,6':'OSM, rozsunuto','5':'OSM, začátek u vleku C','6':'OSM, rozsunuto','8':'odhad podél vleku E','9':'ortofoto','s3':'OSM, složeno','s6':'odhad podél pásu E','s11':'odhad podle mapy a ortofota'}
LAB={'1':.45,'2':.3,'3,5':.08,'3,6':.28,'4':.45,'5':.55,'6':.45,'8':.6,'s1':.5,'s2':.45,'s3':.35,'s9':.6,'s10':.55,'s11':.55,'s12':.5}
pistes=[]; rows=[]
for k in P:
    o=TAB[k]; ls=[smooth(g,2.5,4 if length(g)<200 else 6) for g in P[k]]; P[k]=ls
    pistes.append(dict(id='sjezdovka:'+k,code=kod(k),name=jm(o['nazev']),difficulty=DIF[k],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    rows.append((k,jm(o['nazev']),length3(ls[0],dtm),int(o['delka']),H(ls[0][0])-H(ls[0][-1]),int(o['prevyseni']),NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně  převýšení / úředně'); [print('  %-4s %-24s %4.0f / %4d   %3.0f / %3d  %s'%r) for r in rows]
print('VLEKY  3D m / úředně, výška zdola→nahoru'); [print('  %-3s %-34s %4.0f / %4d   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: Zalomená a U Arniky I a II (značky lamp v mapách areálu); rozteč je odhad ----------
def rada(g,bok,ids,krok=9):
    g=resample(g,6); t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]
    return [dict(at=out([g[i]+n[i]*bok])[0],lights=['sjezdovka:'+k for k in ids]) for i in range(3,len(g)-2,krok)]
def lampy(vlek,sj):
    """řada podél vleku na té straně, kde je sjezdovka"""
    g=lift[vlek]; c=P[sj][0]; q=at(g,np.array([.5]))[0]; v=np.subtract(*g[[-1,0]]); p=c[nearest(c,q)]-q; return rada(g,5 if v[0]*p[1]-v[1]*p[0]>0 else -5,[sj])
lamps=lampy('c','6')+lampy('sa','s1')+lampy('sb','s2')

# ---------- kamery: jen odkazy; poloha podle názvu na webu areálu ----------
cameras=[dict(id=i,name=nm,at=out([p])[0]) for i,nm,p in(('spicak-dole','Špičák I, spodní stanice',bot['a']+[14,-10]),('spicak-vrchol','Špičák, vrchol',top['a']+[-14,12]),('spicak2-dole','Špičák II, spodní stanice',bot['b']+[14,-12]),
 ('slalomak','Slalomák',at(P['3,6'][0],np.array([.3]))[0]+[-22,0]),('turisticka','Turistická sjezdovka',at(P['1'][0],np.array([.62]))[0]+[18,0]),
 ('severak-arnika','Severák, U Arniky',bot['sa']+[-14,-8]),('severak-kampa','Severák, Kampa',bot['sc']+[12,-8]),('severak-jih','Severák, Jih',top['sh']+[-16,6]))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))

# ---------- místa: souřadnice OSM, u křižovatek a nástupních míst tabule magistrály. Pořadí = přednost cedulek ----------
place('Rozmezí','stanice',50.82287,15.22405,993,'vrchol')
for n,kind,la,lo,e in(
 ('Bedřichov, stadion','sluzba',50.795039,15.14276,None),('Jizerka','sluzba',50.818555,15.345073,None),('Smědava','sluzba',50.842537,15.275008,None),('Nová Louka','sluzba',50.814017,15.15762,None),
 ('Knajpa','sluzba',50.830826,15.242992,None),('Jizera','vrchol',50.833964,15.259534,1122),('Kristiánov','sluzba',50.81307,15.185894,None),('Krásná Máří','sluzba',50.851686,15.181855,None),
 ('Promenádní','sluzba',50.840766,15.295037,None),('Protržená přehrada','sluzba',50.801202,15.278458,None),('Souš','sluzba',50.795628,15.318822,None),('Hřebínek','sluzba',50.839397,15.160463,None),('Hrabětice','sluzba',50.782453,15.1886,None),('Peklo','sluzba',50.798627,15.227218,None),('Mariánská Hora','sluzba',50.769315,15.280969,None),
 ('Josefův Důl, Lesní brána','sluzba',50.783489,15.245309,None),('Mořina','sluzba',50.81166,15.352014,None),('U Bunkru','sluzba',50.817194,15.334675,None),('Čihadla','sluzba',50.831907,15.233949,None),('Prezidentská chata','sluzba',50.794376,15.163787,None),
 ('Mariánskohorské boudy','sluzba',50.79756,15.26694,None),('Holubník','vrchol',50.840721,15.183492,1071),('Smědavská hora','vrchol',50.850426,15.244293,1084),('Černá hora','vrchol',50.827136,15.209952,1085),('Kůrovec','sluzba',50.830984,15.280547,None),
 ('Špičák','vrchol',50.751489,15.282272,811),('Přehrada Josefův Důl','sluzba',50.7965,15.2015,None),('Šámalova chata','sluzba',50.814005,15.157756,None),('Panský dům','sluzba',50.81857,15.345562,None),('Horní Maxov','sluzba',50.764126,15.213895,None),
 ('Bedřichov','obec',50.791017,15.14264,None),('Josefův Důl','obec',50.781915,15.231465,None),('Albrechtice','obec',50.762362,15.276238,None),('Desná','obec',50.760138,15.302786,None),('Tanvald','obec',50.737988,15.303842,None),('Janov nad Nisou','obec',50.773218,15.168011,None)): place(n,kind,la,lo,e)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))

# ---------- Jizerská magistrála ----------
def zjednodus(g,tol=1.6):
    """Douglas–Peucker: na 16km desce by čáry se vším všudy měly čtvrt megabajtu"""
    if len(g)<3: return g
    a,b=g[0],g[-1]; v=b-a; L=np.hypot(*v); d=np.abs(v[0]*(g[:,1]-a[1])-v[1]*(g[:,0]-a[0]))/L if L>1e-6 else np.hypot(*(g-a).T); i=int(d.argmax())
    return np.vstack([zjednodus(g[:i+1],tol)[:-1],zjednodus(g[i:],tol)]) if d[i]>tol else g[[0,-1]]
okruh=collections.defaultdict(list)
for e in osm():
    if e['type']=='relation' and e['tags'].get('piste:type')=='nordic':
        for m in e['members']: okruh[m['ref']].append(e['tags']['name'].replace(' - ',', '))
DN={'novice':'modra','easy':'modra','intermediate':'cervena','advanced':'cerna'}; useky=[]
for e in osm():
    t=e['tags']
    if e['type']!='way' or 'nordic' not in t.get('piste:type',''): continue
    g=e['xz']; idx=np.where(np.abs(g).max(1)<HALF)[0]; up=t.get('piste:grooming')
    mag=[n for n in okruh[e['id']] if 'magistrála' in n]
    for run in np.split(idx,np.where(np.diff(idx)>1)[0]+1) if len(idx) else []:
        if len(run)>1: useky.append(dict(name=t.get('piste:name') or t.get('name') or (mag or okruh[e['id']] or [None])[0],difficulty=DN.get(t.get('piste:difficulty')),grooming=up,g=g[run]))
# souvislé kusy: co na síť nenavazuje a nemá ani kilometr, jsou zbytky u domů a cvičná kolečka
par=list(range(len(useky)))
def kor(i):
    while par[i]!=i: par[i]=par[par[i]]; i=par[i]
    return i
from scipy.spatial import cKDTree
B=np.vstack([u['g'] for u in useky]); W=np.repeat(np.arange(len(useky)),[len(u['g']) for u in useky])
for a,b in cKDTree(B).query_pairs(12): par[kor(W[a])]=kor(W[b])
km=collections.Counter()
for i,u in enumerate(useky): km[kor(i)]+=length(u['g'])
pryc=[u for i,u in enumerate(useky) if km[kor(i)]<1000]; useky=[u for i,u in enumerate(useky) if km[kor(i)]>=1000]
tr=[dict(name=u['name'],difficulty=u['difficulty'],grooming=u['grooming'],line=[[int(round(x)),int(round(z))] for x,z in zjednodus(u['g'])]) for u in useky]
write_json('bezky.json',dict(tracks=tr)); upr=lambda u: re.search('classic|skating',u['grooming'] or ''); suma=lambda x: sum(length(u['g']) for u in x)/1000
print('běžky: %d úseků, upravované %.1f km, ostatní %.1f km, s názvem %.1f km; vynecháno %.1f km osamělých kousků'%(len(tr),suma([u for u in useky if upr(u)]),suma([u for u in useky if not upr(u)]),suma([u for u in useky if u['name']]),suma(pryc)))
