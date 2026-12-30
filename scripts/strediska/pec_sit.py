"""sit.json: SkiResort Černá hora – Pec. Kódy, názvy, obtížnost a úřední čísla z otevřeného API areálu (slopes.json, lifts.json), geometrie z OSM.
API u sjezdovek uvádí i cesty v OSM, jenže u pěti z nich jinou sjezdovku; přiřazení je proto ruční podle mapy areálu, délky a převýšení. Co v OSM chybí, je vedené podle ortofota a má v tabulce „odhad“."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

# ---------- úřední katalog ----------
def katalog(f): return {r['designation'].lower():r for r in json.load(open(f'{RAW}/{f}',encoding='utf8'))['data'] if r['inResortStats'] and r['areaId']!='area:mala-upa'}
SJ,LAN=katalog('slopes.json'),katalog('lifts.json')
BARVA={'easy':'modra','easy-intermediate':'cervena','intermediate':'cervena','intermediate-difficult':'cerna','difficult':'cerna'}   # dvojí obtížnost se kreslí tou těžší
jm=lambda s: s.replace(' - ',' – ').replace('park -','park – ')

# ---------- lanovky a vleky ----------
#        cesta v OSM, druh (kabinku scéna neumí, kreslí se jako šestisedačka), rozteč dopočtených sloupů (None = sloupy z OSM)
LIFT={'a1':(22932689,'sedacka6',None),'a2':(99006708,'sedacka4',None),'a3':(32612289,'kotva',85),'a4':(377008004,'sedacka6',None),'a5':(199261987,'poma',60),'a6':(199261986,'poma',55),'a7':(326571420,'poma',60),'a8':(326571425,'pas',0),
 'a9':(326571428,'poma',55),'a10':(326237658,'poma',60),'a11':(326237659,'poma',65),'a12':(326237660,'poma',60),
 'b1':(22491685,'kotva',80),'b2':(22491624,'kotva',80),'b3':(22491706,'sedacka4',None),'b4':(37716016,'kotva',78),'b5':(37716017,'sedacka4',None),'b6':(108094999,'kotva',75),'b7':(108094995,'poma',60),'b8':(108094986,'poma',60),
 'b9':(108095003,'poma',65),'b10':(108094977,'poma',60),'b11':(1010220133,'pas',0),'b12':(1010220134,'pas',0),'b13':(570969838,'kotva',75),'b15':(225747309,'poma',62),
 'c1':(278786622,'sedacka4',None),'c2':(204843094,'sedacka4',None),'c3':(395251830,'kotva',75),'c4':(395251828,'kotva',75),'c5':(278786623,'poma',50),'c6':(1280952410,'pas',0),'c7':(1280952411,'pas',0),
 'd1':(45588542,'sedacka4',None),'d2':(109069296,'kotva',78),'d3':(109069299,'kotva',None),'d4':(1013843468,'poma',55),'e1':(211459607,'poma',60),'e2':(468978162,'poma',55),'e3':(211459661,'kotva',65)}
BEZ_MISTA={'a13'}                  # Panorama pás na Černé hoře: v OSM není a na ortofotu není vidět; zůstává jen v seznamu
assert set(LIFT)|BEZ_MISTA==set(LAN),(set(LIFT)|BEZ_MISTA)^set(LAN)
lift={k:updown(way(w),False) for k,(w,_,_) in LIFT.items()}
num=lambda v:'–' if v is None else '%d'%v
lifts=[]; lrows=[]
for k,(w,kind,gap) in LIFT.items():
    g=lift[k]; o=LAN[k]; py=[] if gap==0 else pylons(g,gap or 0,gap is None)
    lifts.append(dict(id='vlek:'+k,code=o['designation'],name=jm(o['name']),kind=kind,line=out(g if gap is None else g[[0,-1]]),pylons=out(py)))
    lrows.append((o['designation'],jm(o['name']),length3(g,dtm),num(o['lengthMeters']),H(g[0]),H(g[-1]),num(o['bottomStationElevationMeters']),num(o['topStationElevationMeters']),'bez sloupů' if gap==0 else '%d sloupů %s'%(len(py),'dopočteno' if gap else 'z OSM')))

# ---------- sjezdovky ----------
def vedle(g,d,ramp=60):
    """celá čára o d metrů vpravo po směru jízdy, s plynulým náběhem od začátku i do konce"""
    g=resample(g,6); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    u=np.arange(len(g)); r=ramp/6; w=np.clip(np.minimum(u/r,(len(g)-1-u)/r),0,1); w=w*w*(3-2*w); return g+(w*d)[:,None]*np.c_[-t[:,1],t[:,0]]
D=lambda i: updown(way(i),True)
B=lambda *p: np.array(p,float)
top={k:g[-1] for k,g in lift.items()}; bot={k:g[0] for k,g in lift.items()}
andel=D(99006704); rozc=way(99006702)[0]; protez=way(99006710)[2]                                # rozcestí pod vrcholem: tady se od Anděla odpojí Černohorská
b2=D(108095014); kl1=D(108094972); smrk=D(860213989); portasky=D(109069294)
b4=at(lift['c4'][::-1],np.linspace(0,.92,9)); n4=(lift['c4'][-1]-lift['c4'][0])/np.hypot(*(lift['c4'][-1]-lift['c4'][0])); b4=b4+np.array([-n4[1],n4[0]])*24
P={
 '1a1':[join(D(673961766)[[0,3,4]],cut(andel,way(673961766)[-1],rozc),D(99006702),cut(D(99006710),protez,andel[-1]))],
 '1a2':[join(cut(D(99006710),andel[-1],D(99006710)[-1]),D(99006707),D(300959380),D(99006701),D(99006711)[[0,1,-1]],D(99006698)[[0,3,4,5,-1]]),cut(D(99006710),D(99006710)[0],protez)],
 '2a':[join(D(673961767),D(32612290)[2:])],
 '3a':[cut(andel,rozc,andel[-1])],
 '4a':[join(D(99006700),D(99006709),way(238362464),D(238362481),D(300959381))],
 '5a':[D(326237652)[[0,*range(5,18),-1]]],
 '6a':[D(326237655)],
 '7a':[D(825954544)],'8a':[D(827917541)],'9a':[D(468973431)],'10a':[D(326571419)],'11a':[D(326571416)],
 '12a':[D(326237657),D(1279950143)],'13a':[D(326237661)],'14a':[join(way(99006705)[:9])],'15a':[join(D(326239139),D(673961765))],'16a':[D(326237651)],'17a':[D(825954548)],
 '1b':[D(108094978),D(108094980)],'2b':[b2],'3b':[join(D(1010220138),B((-1345,-2272),(-1388,-2324)))],'4b':[vedle(cut(b2,b2[1],at(b2,np.array([.31]))[0]),-20)],
 '5b':[D(108094975)],'6b':[smrk],'7b':[join(D(108095016),D(423576032))],'8b':[D(108095002)],'9b':[D(108556175)],
 '10b':[join(D(108095012),D(1038014603)),D(108095007),D(108094987)],'11b':[D(108094983)],
 '12b':[kl1],'13b':[D(108094979),D(1038014602)],'14b':[D(108094993),D(1038014601)],'15b':[D(108094981)],'16b':[D(108094971)],
 '17b':[B((-1345,-1181),(-1400,-1160),(-1455,-1168),(-1508,-1215),(-1545,-1290),(-1564,-1375),(-1598,-1467))],
 '18b':[D(825954541)],'20b':[D(826582847)],
 '21b':[B((-2136,-978),(-2088,-975),(-2010,-930),(-1950,-945),(-1892,-1005),(-1862,-1080),(-1868,-1155),(-1802,-1220),(-1805,-1288),(-1807,-1322),(-1839,-1349))],
 '1c':[B((-3077,2555),(-3087,2590),(-3072,2680),(-3060,2760),(-3030,2815),(-2985,2850),(-2962,2920),(-2945,3000),(-2920,3080),(-2893,3180),(-2880,3300),(-2872,3400),(-2843,3494))],
 '2c':[B((-3077,2555),(-3097,2590),(-3094,2660),(-3084,2740),(-3066,2805),(-3030,2870),(-3006,2950),(-2985,3080),(-2964,3187),(-2938,3305),(-2895,3400),(-2843,3494))],
 '3c':[D(204843095)[6:]],'4c':[D(204843096)],'5c':[D(468974811)],
 '6c':[join(B((-3281,2507),(-3312,2560),(-3350,2632),(-3362,2660),(-3388,2700)),cut(way(290576965)[::-1],(-3415,2695),(-3413,2958)),way(288600231)[::-1],way(288600204)[::-1][:18],B((-3093,3417),(-3020,3425),(-2959,3437)))],
 '7c':[D(468974812)],'8c':[lift['c6'][::-1]+B(-8,0)],
 '9c':[cut(D(468977498),top['c1'],(-2900,3125))],'10c':[B((-3096,2632),(-3135,2668),(-3180,2694),(-3212,2700))],
 '11c':[join(B((-3281,2507),(-3248,2535)),cut(way(38525813),way(38525813)[0],(-3090,2584)),top['c1'][None])],'12c':[b4],
 '1d':[portasky[[0,*range(6,len(portasky))]],D(109069297)],'2d':[join(D(109069293),vedle(cut(portasky,D(109069293)[-1],D(109069300)[0]),8,30),D(109069300))],'3d':[D(1013843469)],
 '1e':[D(825954549)],'2e':[D(468978164)],'3e':[D(825954550),D(825954551),join(D(825954552),D(825954554))],
}
ODHAD={'4b':'odhad: pás vedle Javoru 2','6c':'odhad: cesty a louky','8c':'odhad: podél pásu C6','10c':'odhad: ortofoto','12c':'odhad: podél vleku C4','17b':'odhad: ortofoto','21b':'odhad: ortofoto + OSM','1c':'odhad: ortofoto','2c':'OSM, nahoře ortofoto','11c':'OSM, lesní cesta'}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1a1':.45,'1a2':.35,'2a':.55,'3a':.45,'4a':.3,'5a':.5,'6a':.35,'16a':.6,'17a':.5,'1b':.35,'2b':.55,'4b':.5,'3b':.4,'1c':.6,'2c':.35,'9c':.45,'11c':.5,'1d':.4,'2d':.4,'14b':.5}
pistes=[]; rows=[]
for k,o in SJ.items():
    ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls
    pistes.append(dict(id='sjezdovka:'+k,code=o['designation'],name=jm(o['name']),difficulty=BARVA[o['difficulty']],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB.get(k,.5)])))[0]))
    m=length3(ls[0],dtm); u=o['lengthMeters']; rows.append((o['designation'],jm(o['name']),m,num(u),'%+.0f %%'%((m/u-1)*100) if u else '–',H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),num(o['verticalDropMeters']),ODHAD.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m / úředně rozdíl  výška shora→dolů, převýšení / úředně'); [print('  %-4s %-26s %4.0f / %4s %6s  %4.0f→%4.0f %4.0f / %3s  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru (úředně)'); [print('  %-4s %-26s %4.0f / %4s   %4.0f→%4.0f (%s→%s)  %s'%r) for r in lrows]

# ---------- večerní osvětlení: jen tratě, na kterých areál večer lyžuje; strana podle mapy areálu, rozteč lamp je odhad ----------
def lampy(k,side,ids,a=0,b=1,gap=9):
    g=resample(P[k][0],6); g=g[int(a*len(g)):int(b*len(g))]; t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; n=np.c_[-t[:,1],t[:,0]]*side
    return [dict(at=out([g[i]+n[i]*17])[0],lights=['sjezdovka:'+q for q in ids]) for i in range(4,len(g)-3,gap)]
lamps=lampy('2a',-1,['2a'])+lampy('1b',1,['1b'])+lampy('2b',-1,['2b'])+lampy('14b',1,['14b'])+lampy('2d',1,['2d'])

# ---------- místa ----------
def misto(n,kind,x,z,ele=None): pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z]))))
place('Černá hora','vrchol',50.6528305,15.7418438,1299,'vrchol')
for n,la,lo,e in(('Světlá hora',50.6582778,15.7722005,1244),('Liščí hora',50.6930664,15.6885435,1363),('Jelení vrch',50.6560459,15.6970911,1025),('Špičák',50.6512624,15.7024933,1001),('Vlašský vrch',50.6812469,15.7611977,1037),('Pěnkavčí vrch',50.7013617,15.7843574,1105),('Slatinná stráň',50.6722995,15.7347434,1153),('Lesní hora',50.7075285,15.7120518,1129)): place(n,'vrchol',la,lo,e)
for n,x,z in(('Pec pod Sněžkou',-1048,-2833),('Velká Úpa',1560,-2330),('Janské Lázně',2354,4138),('Černý Důl',-2677,3683),('Temný Důl',3641,327)): misto(n,'obec',x,z)
for n,i in(('Kolínská bouda',31360798),('Pražská bouda',19923488),('Lesní bouda',31360795),('Zinneckerovy boudy',88752328),('Hoffmannovy boudy',88752209),('Kolonáda',88759173)):
    q=way(i).mean(0); misto(n,'sluzba',*out([q])[0])
# u samotné boudy má OSM v názvu otazník, bereme jméno osady
misto('Thámovy boudy','sluzba',330,-663)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=[],lamps=lamps,places=pl))
write_nordic()
