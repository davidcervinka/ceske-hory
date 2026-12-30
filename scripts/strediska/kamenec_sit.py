"""sit.json: Kamenec u Jablonce nad Jizerou. Názvy, barvy, délky a převýšení z tabulek na skikamenec.cz/lyzarske-trate a /vleky-a-lanovky (trate.html, vleky.html).
Areál sjezdovky nečísluje, OSM je zná jen pod čísly. Která čára je která, plyne z délky, barvy a z mapy, kterou má areál vloženou na svém webu:
 Červená I. = OSM 1 (jediná osvětlená), Červená II. = OSM 2, Modrá I. = OSM 3 + 3a a dolní kus Červené II. až dolů (1 212 m, areál píše 1 230). To je jisté, mapa má tyhle tři popsané.
 Modrá II. = OSM 3 od horní ke spodní stanici Tatrapomy (569 m, areál 600), Červená III. = pole podél Tatrapomy na její západní straně (areál 530 m). Ty mapa nejmenuje,
 plynou z délky a z toho, že u nich areál píše stejné převýšení jako u Tatrapomy (89 m; podle výškopisu má svah i vlek 122 m). OSM 4 „Měřený slalom“ leží v ploše Červené III. a areál ho neuvádí, proto ho nekreslíme zvlášť.
 Dětská a její vlek: OSM má u dolní stanice jen plochu dětského lyžařského hřiště (627589841), lyžařské hřiště je tam i na mapě areálu. Přesná čára v ní je odhad.
Čáry z OSM jsou hrubé a na Červené I. křižují vlek, osy proto vedu ručně podle ortofota ČÚZK."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- tabulky areálu: sloupec = sjezdovka nebo vlek, řádek = údaj ----------
def tabulky(f,co):
    r={}
    for t in re.findall(r'<table class="ski-table ski-table--technical[^>]*aria-label="%s">.*?</table>'%co,open(f'{RAW}/{f}',encoding='utf8').read(),re.S):
        jm=[html.unescape(x).strip() for x in re.findall(r'<th scope="col">(.*?)</th>',t)][1:]
        for tr in re.findall(r'<tr><th scope="row">.*?</tr>',t,re.S):
            k=re.search(r'<th scope="row">(.*?)</th>',tr)[1]
            for j,v in zip(jm,re.findall(r'<td>(.*?)</td>',tr,re.S)): r.setdefault(j,{})[k]=(re.search(r'aria-label="([^"]*)"',v) or re.search(r'^([^<]*)',v))[1].strip()
    return r
m=lambda s: int(re.sub(r'\D','',s))
SJ=tabulky('trate.html','Sjezdovky'); VL=tabulky('vleky.html','Vleky')

# ---------- vleky ----------
lv=updown(way(91154871),False)
fp=updown(way(91154866),False); fp=np.vstack([fp[:-1],[[-192.6,362.5]]])                      # OSM vede čáru až k vrcholové cestě, vratný kotouč je na ortofotu o 28 m níž
hr=XZ('181,-497.5 146,-499.5')                                                                 # dětský vlek: 35 m v ploše dětského hřiště u dolní stanice, přesné místo odhad
#        čára, druh, rozteč dopočtených sloupů (None = lomy čáry v OSM, čára se láme na sloupech)
LIFT={'L':('lv','LV 1000',lv,'kotva'),'T':('fp','Tatrapoma FP',fp,'poma'),'P':('lpve','LPVE 1,5 - 100',hr,'pas')}
assert {v[1] for v in LIFT.values()}==set(VL),VL
lifts=[]; print('\nVLEKY  3D m / úředně, výška zdola→nahoru, převýšení / úředně')
for c,(i,n,g,kind) in LIFT.items():
    g=updown(g,False); py=[] if kind=='pas' else [p for p in g[1:-1]]
    if kind!='pas': py=[p for p in py if np.hypot(*(p-g[-1]))>9 and np.hypot(*(p-g[0]))>9]
    lifts.append(dict(id='vlek:'+i,code=c,name=n,kind=kind,line=out(g[[0,-1]]),pylons=out(py))); L=length3(g,dtm); o=m(VL[n]['Délka'])
    print('  %s %-15s %4.0f / %4d %+4.0f %%   %3.0f→%3.0f  %3.0f / %d   %d sloupů'%(c,n,L,o,(L/o-1)*100,H(g[0]),H(g[-1]),H(g[-1])-H(g[0]),m(VL[n]['Převýšení']),len(py)))

# ---------- sjezdovky ----------
def bokem(g,uzly):
    """odsune čáru vpravo po směru jízdy; uzly = [(bod, o kolik metrů)], mezi nimi plynule"""
    g=resample(g,6); t=np.gradient(ndi.gaussian_filter1d(g,4,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
    i=[nearest(g,p) for p,_ in uzly]; assert i==sorted(i),i
    w=ndi.gaussian_filter1d(np.interp(np.arange(len(g)),i,[d for _,d in uzly]),6,mode='nearest'); return g+w[:,None]*np.c_[-t[:,1],t[:,0]]
top=lv[-1]; ftop=fp[-1]; fdol=fp[0]
c1=np.vstack([top,XZ('-246,372 -243,340 -231,290 -211,230 -186,170 -156,110 -124,60 -93,10 -69,-40 -54,-90 -45,-140 -44,-190 -46,-230 -40,-275 -20,-325 8,-378 45,-425 95,-455 146,-471')])   # západně od vleku a dolů průsekem s cestou
vychod='125,-165 150,-205 175,-250 188,-300 196,-345 235,-372 270,-392 278,-420 262,-445 225,-458 203,-460 186,-466'      # společný dojezd Červené II. a Modré I. východním průsekem
c2=np.vstack([top,XZ('-226,373 -206,357 -195,340 -186,316 -172,288 -152,248 -127,200 -100,145 -73,95 -46,45 -16,0 16,-45 48,-88 85,-130 '+vychod)])      # mezi vleky, kolem chaty u horní stanice
c3=np.vstack([ftop,XZ('-186,343 -168,315 -140,274 -108,224 -76,175 -43,124 -10,74 22,26 50,-16 74,-46 86,-60')])
modra='-110,335 -80,322 -50,322 -30,306 -12,272 6,230 20,190 28,150 28,108 36,78 62,42 90,16 108,2'                        # mezi remízky na východě, OSM 3
m1=np.vstack([top,XZ('-215,380 -185,370 -150,354 '+modra+' 135,-6 158,-14 174,-34 180,-62 176,-95 167,-130 158,-165 156,-195 '+vychod.split(' ',2)[2])])
m2=np.vstack([ftop,XZ('-170,361 -145,352 '+modra+' 106,-20 97,-44')])
P={'Červená I.':c1,'Červená II.':c2,'Modrá I.':m1,'Červená III.':c3,'Modrá II.':m2,'Dětská':XZ('181,-491.8 146,-493.8')}
assert set(P)==set(SJ),set(P)^set(SJ)
P['Červená II.']=bokem(P['Červená II.'],[(top,0),([125,-165],0),([175,-250],-5),([235,-372],-5),([262,-445],-5),([186,-466],0)])      # dole jedou obě po stejném svahu, ve scéně leží vedle sebe
P['Modrá I.']=bokem(P['Modrá I.'],[(top,0),([-110,335],5),([90,16],5),([135,-6],0),([156,-195],0),([175,-250],5),([235,-372],5),([262,-445],5),([186,-466],0)])
P['Modrá II.']=bokem(P['Modrá II.'],[(ftop,0),([-110,335],-5),([90,16],-5),([97,-44],0)])
P={k:updown(g,True) for k,g in P.items()}
#      značka, id, poloha štítku na čáře (0 nahoře, 1 dole), jistota přiřazení
ID={'Červená I.':('Č1','cervena-1',.6,'jisté, mapa areálu'),'Červená II.':('Č2','cervena-2',.36,'jisté, mapa areálu'),'Modrá I.':('M1','modra-1',.66,'jisté, mapa areálu a délka'),
 'Červená III.':('Č3','cervena-3',.72,'odvozeno z délky a vleku'),'Modrá II.':('M2','modra-2',.45,'odvozeno z délky a vleku'),'Dětská':('D','detska',.95,'plocha z OSM, čára odhad')}
DIF={'lehká':'modra','střední':'cervena','těžká':'cerna'}
pistes=[]; print('SJEZDOVKY  3D m / úředně, výška shora→dolů, převýšení / úředně')
for n,o in SJ.items():
    c,i,u,j=ID[n]; l=smooth(P[n],2.5); assert H(l[0])>H(l[-1])-.1,n; L=length3(l,dtm); q=m(o['Délka'])
    pistes.append(dict(id='sjezdovka:'+i,code=c,name=n,difficulty='detska' if i=='detska' else DIF[o['Typ']],lines=[out(l)],label=out(at(l,np.array([u])))[0]))
    print('  %-2s %-12s %4.0f / %4d %+4.0f %%   %3.0f→%3.0f  %3.0f / %d   %s'%(c,n,L,q,(L/q-1)*100,H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),m(o['Převýšení']),j))
assert [n for n,o in SJ.items() if o['Osvětlení']=='ANO']==['Červená I.']

# ---------- osvětlení Červené I.: strana a rozteč asi 45 m podle světel na mapě areálu (nahoře podél vleku, dole po východním kraji průseku) ----------
lamps=[]; g=resample(P['Červená I.'],6); t=np.gradient(ndi.gaussian_filter1d(g,3,axis=0,mode='nearest'),axis=0); t/=np.hypot(*t.T)[:,None]
u=(lv[0]-lv[-1])/np.hypot(*(lv[0]-lv[-1])); zap=np.array([u[1],-u[0]]); zap*=np.sign(-zap[0])                                       # kolmice k vleku na západ
for i in range(6,len(g)-4,8):
    k=lv[-1]+u*np.dot(g[i]-lv[-1],u)+zap*8; a=g[i]+19*np.array([-t[i,1],t[i,0]])                                                     # bod u vleku / kraj sjezdovky
    lamps.append(dict(at=out([k if g[i][1]>-60 else a])[0],lights=['sjezdovka:cervena-1']))
# ---------- kamera: areál píše „od horní stanice vleků Kamenec“; druhé dvě popisuje jen jako „na vrchu Kamenec“ a „pohled z Kamence“, ty bod nemají ----------
cameras=[dict(id='panorama',name='Panorama od horní stanice',at=out([lv[-1]+np.array([-9,9])])[0])]
# ---------- místa (souřadnice a výšky OSM) ----------
place('Na Kamenci','vrchol',50.6934639,15.4160848,688); place('Stráž','vrchol',50.718934,15.448732,782)
place('Jablonec nad Jizerou','obec',50.70344,15.4295952); place('Horní Tříč','obec',50.6888341,15.419963); place('Vysoké nad Jizerou','obec',50.6857713,15.4014639)
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=cameras,lamps=lamps,places=pl))
# Trať Kamenecká, kterou areál uvádí, v OSM není (v desce jsou jen útržky jiných tras), proto běžky nepíšeme a bezky.json nevzniká.
