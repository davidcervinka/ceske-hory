"""sit.json: Ski areál Bílá. Kódy, názvy, délky a obtížnost z tabulek na skibila.cz/zima/aktualni-stav, vedení tratí podle zimní mapy areálu (Mapa areálu, 2024, stejné číslování).
Geometrie: lanovka, vleky a osy tratí z OSM, posunuté doprostřed průseku podle lidaru ČÚZK; kudy vede horní část Biskupské a jak se dělí jižní větev, je ručně podle ortofota.
Pojízdné koberce Sun Kid (E–G) tu nejsou: v OSM ani na ortofotu vidět nejsou a areál neuvádí, kde přesně stojí."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
r=lambda *p: np.array(p,float)   # ručně zadané body: x na východ, z na jih

# ---------- lanovka a vleky: cesta v OSM, druh (B a D talířové, C kotva podle popisu na webu), rozteč dopočtených sloupů (None = sloupy z OSM), úřední délka ----------
LIFT={'a':(204181227,'Lanovka Zbojník II.','sedacka6',None,900),'b':(233904106,'Vlek Javořinka','poma',70,780),'c':(309933309,'Vlek Jih Zalomený','kotva',70,700),'d':(668870076,'Vlek Miki (dětský)','poma',28,100)}
lift={k:updown(way(v[0]),False) for k,v in LIFT.items()}; lifts=[]; lrows=[]
for k,(w,name,kind,gap,L) in LIFT.items():
    g=lift[k]; py=[p for p in g[1:-1]] if gap is None else pylons(g,gap,False) if k!='c' else [*pylons(g[:2],gap,False),g[1],*pylons(g[1:],gap,False)]   # čára lanovky v OSM se láme právě na sloupech, C má sloup i v zalomení
    lifts.append(dict(id='vlek:'+k,code=k.upper(),name=name,kind=kind,line=out(g if gap is None or k=='c' else g[[0,-1]]),pylons=out(py)))   # C je vlek zalomený doopravdy, bod uprostřed musí zůstat
    lrows.append((k.upper(),name,length3(g,dtm),L,(length3(g,dtm)/L-1)*100,H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))
A0,A1,B0,B1,C0,C1=lift['a'][0],lift['a'][-1],lift['b'][0],lift['b'][-1],lift['c'][0],lift['c'][-1]

# ---------- sjezdovky ----------
D=lambda i,lim=20: nudge(updown(way(i),True),lim,60)
def upto(g,p): g=resample(g,4); return g[:nearest(g,p)+1]
def since(g,p): g=resample(g,4); return g[nearest(g,p):]
def bok(g,uzly):
    """odsune čáru vpravo po směru jízdy; uzly = [(podíl délky 0..1, o kolik metrů)], mezi nimi plynule"""
    g=resample(g,5); t=np.gradient(ndi.gaussian_filter1d(g,4,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]; u=np.linspace(0,1,len(g))
    w=ndi.gaussian_filter1d(np.interp(u,*zip(*uzly)),5,mode='nearest'); return g+w[:,None]*np.c_[-t[:,1],t[:,0]]
zel,tre,mod,okr=D(309933311),D(309933307),D(309933299),D(309933296)
KRIZ,SPOJ,DOLE=r(208,615),r(-19,326),r(-149,182)            # 2 a 3 se rozcházejí, zase scházejí, 2 se připojuje k Modré
hreben=r((408,716),(385,724),(350,737),(318,758),(296,784),(262,798),(230,788),(204,762),(178,728),(152,717))   # od lanovky kolem vleku B vykáceným pruhem k rozcestí s Modrou
nahore=r((408,716),(362,722),(330,738),(306,738))
spolu=since(zel,SPOJ)                                        # úsek 2 a 3 od soutoku k dolní stanici vleku B
jih,tlv=D(309933294),D(309933288)
vetev=join(r((-412,-706),(-394,-683),(-370,-652),(-345,-622)),since(tlv,(-318,-597)),r((-122,-305),))
P={
 '1':('OSM, osa průseku',[join(D(309933313))]),
 '2':('OSM, osa průseku',[join(nahore,upto(since(zel,(300,735)),KRIZ),bok(join(since(upto(zel,SPOJ),KRIZ),upto(spolu,(-100,218))),[(0,0),(.6,0),(.75,-7),(1,-7)]),r((-126,206)),bok(since(mod,DOLE),[(0,6),(.7,6),(1,0)]))]),
 '3':('OSM, osa průseku',[join(tre,bok(join(upto(spolu,(-105,212)),B0[None]+[-8,-3]),[(0,2),(.2,7),(.85,7),(1,0)]))]),
 '4':('OSM, osa průseku',[bok(mod,[(0,0),(.68,0),(.78,-8),(.95,-7),(1,-2)]),upto(okr,(154,722))]),   # druhá čára = spojka ze Zelené
 '5':('OSM, vršek ručně',[join(bok(hreben,[(0,5),(.3,3),(1,0)]),since(okr,(140,724)))]),
 '6':('OSM, osa průseku',[jih]),
 '7':('OSM, vršek a spodek ručně',[bok(vetev,[(0,0),(.3,0),(.42,7),(.8,7),(.9,0),(1,0)])]),
 '9':('OSM',[updown(way(668870077),True)]),
}
# Snowpark je v horní polovině jižní větve souběžně s Jižní TLV (mapa areálu), u kraje dál od vleku
g8=resample(since(vetev,(-318,-597)),4); g8=g8[4:4+round(250/4.15)]; P['8']=('ručně podle mapy areálu',[bok(g8,[(0,-6),(.15,-9),(.85,-9),(1,-5)])])
# úřední názvy, obtížnost a délky z tabulky areálu (30. 12. 2026)
TAB={'1':('Červená FIS','cervena',950),'2':('Zelená','cervena',1050),'3':('Javořinka – Tréninková','cervena',600),'4':('Modrá','modra',800),'5':('Biskupská','modra',700),'6':('Jižní','modra',700),'7':('Jižní TLV','modra',500),'8':('Snowpark','modra',250),'9':('Miki','modra',90)}
assert set(TAB)==set(P)
LAB={'1':.45,'2':.4,'3':.4,'4':.42,'5':.62,'6':.42,'7':.8,'8':.45,'9':.5}
pistes=[]; rows=[]
for k,(name,dif,L) in TAB.items():
    note,ls=P[k]; ls=[smooth(g,2.2 if L>300 else 1.2,5) for g in ls]; P[k]=(note,ls); assert H(ls[0][0])>H(ls[0][-1]),name
    pistes.append(dict(id='sjezdovka:'+k,code=k,name=name,difficulty=dif,lines=[out(g) for g in ls],label=out(at(ls[0],np.array([LAB[k]])))[0]))
    m=length3(ls[0],dtm); rows.append((k,name,m,L,(m/L-1)*100,H(ls[0][0]),H(ls[0][-1]),note))
print('\nSJEZDOVKY  kód název 3D m / úředně  výška shora→dolů'); [print('  %-3s %-24s %4.0f / %4d  %+3.0f %%   %3.0f→%3.0f  %s'%x) for x in rows]
print('LANOVKY  3D m / úředně, výška zdola→nahoru'); [print('  %-3s %-24s %4.0f / %4d  %+3.0f %%   %3.0f→%3.0f  %s'%x) for x in lrows]

# ---------- večerní osvětlení: které tratě svítí, píše stránka Večerní lyžování; po které straně stojí lampy, ukazuje mapa areálu, rozteč je odhad ----------
def rada(g,side,off,gap,lights,a=0.,b=1.):
    g=resample(g,5); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]*side
    return [dict(at=out([g[i]+n[i]*off])[0],lights=['sjezdovka:'+x for x in lights]) for i in range(round(a*len(g))+3,round(b*len(g))-2,round(gap/5))]
lamps=rada(P['2'][1][0],-1,15,60,['2'],.06)+rada(P['3'][1][0],1,13,60,['3'],0,.95)+rada(P['6'][1][0],1,16,60,['6'])+rada(P['7'][1][0],-1,21,60,['7','8'],.36,.95)+rada(P['9'][1][0],1,9,35,['9'])
# ---------- kamery: jen ty, u kterých areál píše místo (skibila.cz/online-kamery) ----------
cameras=[dict(id=i,name=nm,at=out([p+np.array(d)])[0]) for i,nm,p,d in(('dolni-stanice','Spodní stanice lanové dráhy',A0,(-14,-10)),('vrchol','Vrchol hory Zbojnická',A1,(16,10)),('skola','Škola Sun Ski',lift['d'][0],(-20,4)))]
for c in cameras: print('kamera',c['id'],c['at'],'%.0f m n. m.'%H(c['at']))
# ---------- místa: souřadnice OSM, stanice ČHMÚ z jejich seznamu ----------
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z]))))
misto('Zbojnická','vrchol',487,671,774); misto('Javořina','vrchol',-1680,-721,832); misto('Bobek','vrchol',2313,943,871); misto('Čistý','vrchol',-1608,2214,820); misto('Šorštýn','vrchol',1128,-802,711); misto('Lukavice','vrchol',1805,2338)
misto('Bílá','obec',-391,84); misto('Hotel Bauer','sluzba',-44,-134); misto('Zámeček','sluzba',-910,407)
place('Kavalčanky','stanice',49.4238778,18.4659831,711,'stred'); place('Polaň','stanice',49.45053,18.4913758,613,'dole')
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
write_nordic()
# Druh úpravy v OSM skoro u žádné stopy není. Areál popisuje čtyři „upravované běžecké trasy“ (skibila.cz/zima/bezecke-trate) a všechny stopy z OSM v desce na nich leží,
# jen cesta na Grúň je v OSM vedená jako neupravovaná (backcountry) a tou necháváme být.
f=json.load(open(f'{OUT}/bezky.json'))
for t in f['tracks']: t['grooming']=t['grooming'] or 'classic'
write_json('bezky.json',f); print('upravovaných %.1f km v desce'%(sum(length(np.array(t['line'])) for t in f['tracks'] if t['grooming']!='backcountry')/1000))
