"""sit.json: Zieleniec Sport Arena v Polsku. Čísla, názvy, barvy a osvětlení sjezdovek i délky jsou z mapy arény na zimu 2026/27 (přetiskuje ji supernarty.pl); u tratí, které nahoře začínají
červeně a dole jsou modré, platí barva těžšího úseku. Lewa a Prawa = vlevo a vpravo na té mapě, při pohledu od údolí. Pět krátkých tratí mapa nečísluje, mají kód svého vleku.
Vleky jsou z OSM a sedí na ortofoto GUGiK; G4 a D1 tam měří 149 a 215 m, aréna uvádí 222 a 287 m, horní konce tedy mohou být jinde. Dva vleky na Šerlichu a u Šerlišského mlýna jsou české a do arény nepatří, lano Jodła je soukromé.
Sjezdovky kreslí OSM podle starší mapy s jinými čísly. Kde se průběh shoduje, beru čáru z OSM; kde od té doby přibyly nové (21, 22, 26 až 29, 39 až 41), vedu ji ručně podle nové mapy a ortofota.
Délky aréna uvádí i s částí, kterou trať jede společně s jinou; tady čára končí tam, kde se připojí (3 do 1, 5 do 2), proto je kratší.
Stožáry osvětlení: aréna kreslí jen u kterých sjezdovek se svítí. Řada podél kraje je odhad."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])
def bok(g,d):
    """čára posunutá o d metrů doleva po směru jízdy (záporné doprava)"""
    g=resample(g,8); t=np.gradient(ndi.gaussian_filter1d(g,2,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]; return g+np.c_[t[:,1],-t[:,0]]*d
dolu=lambda *i: join(*[updown(way(k),True) for k in i])

# ---------- lanovky a vleky ----------
#      název, druh, cesta v OSM, úřední délka
LIFT={'N2':('Skyway Express','sedacka6',329134298,780),'W3':('Pomarańczowa Trójka','sedacka6',242898279,638),'W5':('Piątka','sedacka4',242898339,727),'G1':('Gryglówka','sedacka4',242898256,597),'G5':('Dziesiątka (Grapa)','sedacka4',963172145,570),
      'M1':('Mieszko Czerwona','sedacka4',963172173,494),'D3':('Diament Zielona','sedacka4',327113285,400),'N1':('Transit Masarykowa','poma',327578758,143),'N3':('Patyczak I','poma',242898425,215),'N4':('Patyczak II','poma',242898447,147),
      'N5':('Transit Nartorama – Winterpol','poma',927825263,490),'N7':('Puchatek','pas',390896583,80),'D1':('Diament I','poma',390896567,287),'D2':('Diament II','poma',471192352,229),'G2':('Śnieżka','poma',390896605,219),'G3':('Kaja','poma',390896573,459),
      'G4':('Irenka','poma',467604838,222),'W4':('Czwórka','poma',242898306,411),'W6':('Szóstka','kotva',242898340,524),'WT1':('Malý pás','pas',1022741259,50),'WT2':('Velký pás','pas',467605057,100),'M2':('Mieszko II','poma',242898335,342),
      'M3':('Mieszko I','poma',185542491,262),'M4':('Mieszko S1','poma',390896576,160),'M5':('Mieszko S2','poma',1022736953,67),'B1':('Bartuś I','poma',390896563,147),'B2':('Bartuś II','poma',390896562,148),'BT':('Taśma Bartuś','pas',470313443,124),
      'N10A':('Antek I','poma',1022677855,110),'N10B':('Antek II','poma',1022677854,88),'NT':('Taśma Cezbud','pas',1022741260,50)}
lifts=[]; L={}; print('\nVLEKY  3D m / úředně, výška zdola→nahoru, sloupů')
for c,(n,kind,i,o) in LIFT.items():
    g=L[c]=updown(way(i),False); sed=kind.startswith('sedacka'); py=[] if kind=='pas' else g[1:-1] if sed else pylons(g[[0,-1]] if len(g)<4 else g,55,False)
    if kind!='pas' and len(py)<3: py=pylons(g,60,False)
    lifts.append(dict(id='vlek:'+c.lower(),code=c,name=n,kind=kind,line=out(g),pylons=out(py))); d=length3(g,dtm)
    print('  %-4s %-28s %4.0f / %3d %+4.0f %%   %4.0f→%4.0f  %+4.0f   %d'%(c,n,d,o,(d/o-1)*100,H(g[0]),H(g[-1]),H(g[-1])-H(g[0]),len(py)))

# ---------- sjezdovky ----------
NAHORE=XZ('151,978 131,986'); TUNEL=way(390896557)                 # horní stanice Skyway Expressu; podjezd silnice, kterým vede 1 i 2
LES26=XZ('-112,452 -101,427 -86,385 -76,355 -90,317 -117,284 -121,270 -108,247 -72,232')   # společný začátek 26 až 29 severním obloukem nad lanovkou W3
W5SPOL=XZ('-106,-122 -65,-152 -34,-167 -4,-168 40,-192 50,-201 64,-211 84,-225')           # 32 a 33 jedou pod silnicí stejným tunelem
V='modra'; R='cervena'
#     barva, úřední délka, kde je číslo (podíl délky), osvětlená, čára shora dolů
P={
 '1':(R,950,.33,1,join(NAHORE,XZ('145,1000'),dolu(1360619220,286493931,1360619216,390896600),bok(TUNEL,-5))),
 '2':(R,1000,.3,1,join(NAHORE,XZ('123,974 144,954'),dolu(390896558,390896584),bok(TUNEL,5))),
 '3':(V,2050,.55,1,join(NAHORE,dolu(1360619219,1360619232,1360619226,390896603,1360619231,1360619230))),
 '4':(V,2800,.62,0,join(NAHORE,*[way(i) for i in(1360619219,1360619232,1360619226,451354392,1360619228,1360619231,1360619227,451354391,308027997)])),   # začíná se 3, dole se otočí u jejího průseku
 '5':('cerna',810,.3,0,join(XZ('171,961'),dolu(1360619224,1360619223))),
 '6':(V,170,.5,1,updown(way(390896581),True)),'7':(V,120,.5,0,bok(L['N7'][::-1],9)),'8':(V,240,.5,1,dolu(390896579)),
 '9':(V,310,.5,1,dolu(390896580)),'10':(V,550,.3,0,dolu(1287221436)),'11':(V,550,.35,1,dolu(1287221435)),'12':(V,400,.5,0,dolu(390896565)),
 '13':(V,300,.55,0,dolu(470313444)),'14':(R,600,.5,1,dolu(1287221434)),'15':(R,650,.5,1,dolu(1287221433)),'16':(V,100,.5,0,bok(L['N10B'][::-1],9)),'17':(V,140,.5,0,bok(L['N10A'][::-1],9)),
 '18':(R,460,.35,1,dolu(390896572)),'19':(V,280,.35,1,bok(dolu(390896570),-5)),'20':(R,600,.35,1,dolu(390896568)),
 '21':(R,650,.42,1,XZ('-110,450 -96,436 -66,400 -30,364 20,330 70,300 120,271 180,236 240,201 300,170 341,157')),
 '22':(R,850,.3,1,XZ('-110,450 -98,428 -80,392 -62,362 -38,330 -10,303 22,278 62,258 110,239 160,222 210,205 255,187 300,166 340,154')),
 '23':(V,150,.5,1,bok(L['BT'][::-1],9)),'24':(V,200,.55,1,dolu(390896560)),'25':(V,200,.45,0,dolu(390896561)),
 '26':(V,1100,.62,0,join(LES26,XZ('-40,232 0,232 45,226 90,218 135,212 185,206 235,190 290,166 338,153'))),
 '27':(V,800,.72,0,join(LES26,XZ('-45,228 0,222 50,210 92,190 122,160 145,122 166,82 184,42 197,8 203,-8'))),
 '28':(V,750,.72,1,join(LES26,XZ('-50,222 -32,209 -17,204 28,188 62,158 92,118 116,80 132,42 146,10 166,-8 200,-10'))),
 '29':(V,820,.68,1,join(LES26,XZ('-44,205 -8,172 26,136 48,98 58,58 68,16 90,-20 140,-32 176,-29 201,-11'))),
 '30':(V,500,.55,1,dolu(390896589)),'31':(V,410,.45,1,dolu(390896591)),
 '32':(R,900,.2,1,join(XZ('-313,-55 -291,-52 -276,-71 -177,-125 -144,-136 -118,-130'),bok(W5SPOL,-5),XZ('103,-254 126,-266 165,-277 190,-285 205,-297 220,-313 240,-323 263,-336 290,-348 312,-368'))),
 '33':(R,1200,.25,1,join(XZ('-313,-55 -291,-49 -272,-47 -251,-37 -231,-30 -172,-33 -146,-41 -127,-59 -119,-89'),bok(W5SPOL,5),XZ('111,-238 147,-240 190,-239 213,-228 239,-228 263,-239 274,-257 282,-275 290,-306 301,-328 312,-350 318,-368'))),
 '34':(R,570,.45,0,dolu(390896597)),'35':(R,550,.45,0,dolu(390896595)),
 '36':(V,140,.5,0,bok(L['M5'][::-1],8)),'37':(V,220,.5,0,bok(L['M4'][::-1],-11)),'38':(V,450,.55,1,XZ('18,-352 37,-378 47,-386 84,-418 130,-456 169,-488 197,-513 240,-540 282,-554')),
 '39':(V,520,.72,1,XZ('-42,-475 -34,-461 -14,-450 8,-434 28,-412 54,-403 86,-422 112,-450 142,-480 172,-508 208,-531 250,-548 300,-565 350,-584 395,-602 424,-611')),
 '40':(V,620,.5,1,XZ('-42,-475 -46,-484 -38,-494 -17,-493 23,-500 60,-524 107,-554 150,-576 191,-590 265,-611 338,-621 399,-629 428,-615')),
 '41':(V,700,.62,1,XZ('-42,-475 -46,-484 -40,-497 -12,-500 20,-510 60,-534 100,-560 120,-586 145,-610 191,-634 235,-648 278,-655 347,-650 399,-633 428,-616')),
 '42':(V,400,.5,1,dolu(1362013709)),
 'N1':(V,147,.5,1,bok(L['N1'],8)),'N5':(V,480,.5,1,bok(L['N5'],8)),'WT1':(V,50,.5,1,dolu(1287221432)),'WT2':(V,120,.5,1,dolu(470318649)),'NT':(V,80,.5,0,bok(L['NT'][::-1],7)),
}
NAZEV={'1':'Alpina','2':'Serpentina','3':'Z Masarykowej','4':'Spacerowa','5':'Na krechę','6':'N4 Prawa','7':'N7 Lewa','8':'N3 Lewa','9':'D2 Prawa','10':'D3 Lewa','11':'D3 Prawa','12':'D1 Lewa','13':'G4 Prawa','14':'G5 Lewa','15':'G5 Prawa','16':'N10B','17':'N10A',
 '18':'G3 Prawa','19':'G2 Prawa','20':'G1 Lewa','21':'G1 Prawa','22':'G1 Prawa 2','23':'BT Prawa','24':'B1 Ośla łączka','25':'B2 Prawa','26':'G1 Prawa 3','27':'W3 Lewa','28':'W3 Prawa','29':'W3 Prawa 2','30':'W4 Lewa','31':'W4 Prawa','32':'W5 Prawa','33':'W5 Lewa',
 '34':'W6 Prawa','35':'W6 Lewa','36':'M5 Prawa','37':'M4 Lewa','38':'M2 Prawa','39':'M1 Lewa','40':'M1 Prawa','41':'M1 Prawa 2','42':'M3 Lewa','N1':'Transit Masarykowa','N5':'Přejezd Nartorama – Winterpol','WT1':'Malý pás','WT2':'Velký pás','NT':'Taśma Cezbud'}
pistes=[]; lamps=[]; f=forest.astype(float); print('SJEZDOVKY  3D m / úředně, výška shora→dolů, nejvyšší stoupání v čáře')
for c,(dif,o,u,lit,g) in P.items():
    l=smooth(g,1.6); d=length3(l,dtm); z=np.array([H(q) for q in l]); up=float((z-np.minimum.accumulate(z)).max())
    pistes.append(dict(id='sjezdovka:'+c.lower(),code=c,name=NAZEV[c],difficulty=dif,lines=[out(l)],label=out(at(l,np.array([u])))[0]))
    print('  %-4s %-28s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f   %.1f'%(c,NAZEV[c],d,o,(d/o-1)*100,z[0],z[-1],up))
    if not lit: continue
    g=resample(l,7); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    for i in range(4,len(g)-3,9):
        n=np.array([t[i,1],-t[i,0]]); k=next((k for k in np.arange(9,20,2) if sample(f,(g[i]+n*k)[None])[0]>.5),17)-2; q=g[i]+n*k
        if all(np.hypot(*(np.array(x['at'])-q))>34 for x in lamps): lamps.append(dict(at=out([q])[0],lights=['sjezdovka:'+c.lower()]))
print('stožárů',len(lamps))
# Kamery na mapě nejsou: provozovatelé nepíšou, kde přesně stojí.
# ---------- místa: souřadnice a výšky z OSM ----------
def bod(n,tag,val): e=next(e for e in osm() if e['tags'].get('name')==n and e['tags'].get(tag)==val); p=np.atleast_2d(e['xz']).mean(0); return p,e['tags'].get('ele')
for n,tag,val,kind,jak in(('Orlica / Vrchmezí','natural','peak','vrchol','Vrchmezí'),('Šerlich','natural','peak','vrchol',None),('Polomský kopec','natural','peak','vrchol',None),('Sedloňovský vrch','natural','peak','vrchol',None),('Malá Deštná','natural','peak','vrchol',None),
  ('Kamenný vrch','natural','peak','vrchol',None),('Masarykova chata','tourism','alpine_hut','sluzba',None),('Schronisko PTTK "Orlica"','tourism','alpine_hut','sluzba','Chata Orlica')):
    p,ele=bod(n,tag,val); pl.append(dict(name=jak or n,kind=kind,at=out([p])[0],elevation=round(float(ele)) if ele and kind=='vrchol' else round(H(p)))); print('  ',pl[-1],'terén %.0f'%H(p))
pl.append(dict(name='Zieleniec',kind='obec',at=[415.0,120.0],elevation=round(H([415,120]))))
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=[],lamps=lamps,places=pl)); write_nordic()
