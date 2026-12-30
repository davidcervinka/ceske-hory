"""Síť Ski Centra Bublava-Stříbrná: sjezdovky, vleky, lampy a místa z OpenStreetMap → public/data/bublava/sit.json a bezky.json.
Názvy, úřední délky, převýšení a barvy jsou z webu areálu (data-raw/bublava/stav.html), čáry z OSM podle ref, sloupy a lampy podle ortofota ČÚZK.
Jižní svah nad Stříbrnou (vlek G Lišák, sjezdovky 8 až 11) má v OSM stejnou řadu značek, areál ho ale v přehledu provozu nevede. Proto tu není."""
import re,html
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
A=lambda *p: np.array(p,float)

# ---------- přehled na webu areálu: kód a název jsou v seznamu, čísla v okně, které se k položce otevírá ----------
web=open(f'{RAW}/stav.html',encoding='utf8').read(); T=lambda s: re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>','',s))).strip()
def prehled(kind):
    r={}
    for tpl,name,code in re.findall(r'data-facility-open="(%s-detail-\d+)"[^>]*?data-facility-name="([^"]*)"[^>]*?data-facility-code="([^"]*)"'%kind,web):
        okno=re.search(r'<template id="%s">(.*?)</template>'%tpl,web,re.S)[1]; d={T(k):T(v) for k,v in re.findall(r'<dt[^>]*>(.*?)</dt>\s*<dd[^>]*>(.*?)</dd>',okno,re.S)}
        n=lambda k: int(re.sub(r'\D','',d[k])) if k in d else None
        r[code.lower()]=dict(code=code,name=re.sub(r'\s+-\s+(\w)',lambda m:' – '+m[1].lower(),T(name)),m=n('Délka'),prev=n('Převýšení'),dif={'Modrá':'modra','Červená':'cervena','Černá':'cerna',None:None}[d.get('Obtížnost')])
    return r
LAN,SJ=prehled('lift'),prehled('slope')

# ---------- lanovky a vleky ----------
#        čára, druh, sloupy (None = z OSM, seznam = podle ortofota)
LIFT={'a':(way(233147897),'sedacka4',None),
 'b':(way(52507243),'poma',[(-150,-172),(-117,-66),(-89,23),(-70.5,82)]),
 # mezi druhým a třetím sloupem vede vlek lesem, tam na ortofotu vidět není
 'c':(way(52507242),'kotva',[(-278,-164),(-247,-77),(-192,85),(-164,163),(-144.5,219)]),
 'd':(way(52507244),'poma',60),'e':(way(1018582354),'poma',55),
 # v OSM končí F1 o 17 metrů dřív; na ortofotu stojí horní kladka až na kraji lesa a délka pak sedí s webem
 'f1':(A(way(1018582353)[0],(-236.6,-35)),'poma',[(-278,-142),(-264.6,-110),(-252,-78)]),'f2':(way(1018582358),'pas',[])}
assert set(LIFT)==set(LAN),set(LIFT)^set(LAN)
lift={k:updown(g,False) for k,(g,_,_) in LIFT.items()}
lifts=[]; lrows=[]
for k,(_,kind,py) in LIFT.items():
    g=lift[k]; o=LAN[k]; jak='z OSM' if py is None else 'dopočteno' if isinstance(py,int) else 'z ortofota'
    if isinstance(py,list) and py:                             # sloup z ortofota posadit na lano
        a,b=g[0],g[-1]; t=(b-a)/np.hypot(*(b-a)); py=[a+t*((A(*p)-a)@t) for p in py]
    else: py=[] if kind=='pas' else pylons(g,py or 0,py is None)
    lifts.append(dict(id='vlek:'+k,code=o['code'],name=o['name'],kind=kind,line=out(g if k=='a' else g[[0,-1]]),pylons=out(py)))
    lrows.append((o['code'],o['name'],length3(g,dtm),o['m'],(length3(g,dtm)/o['m']-1)*100,H(g[0]),H(g[-1]),'%d sloupů %s'%(len(py),jak)))

# ---------- sjezdovky ----------
top={k:g[-1] for k,g in lift.items()}; bot={k:g[0] for k,g in lift.items()}
D=lambda i: updown(way(i),True)
fun=D(1019988254); park=join(top['f1'][None],D(1018582355)[1:-1])      # Dětský park začíná u kladky F1 a pokračuje kolem pásu F2 až k jeho dolnímu konci
P={
 '1':[D(1020003400)],
 '2':[D(1019988255),D(1019988256)],
 '3':[join(top['b'][None],fun),D(1019988257)],                          # od horní stanice vleku B, jak ji má i mapa areálu
 '4':[join(top['c'][None],D(1019988253))],
 '5':[D(1019988252)],
 '6':[D(1018582356)],
 '7':[join(park,way(1018582359)[1:] if H(way(1018582359)[0])>H(way(1018582359)[-1]) else way(1018582359)[::-1][1:])],
}
assert set(P)==set(SJ),set(P)^set(SJ)
LAB={'1':.55,'2':.5,'3':.52,'4':.5,'5':.5,'6':.5,'7':.42}
NOTE={'2':'OSM + spojka od vleku B','3':'OSM + začátek u vleku B, větev k jeho dolní stanici','7':'OSM: podél F1 a dál kolem pásu F2'}
pistes=[]; rows=[]
for k in SJ:
    o=SJ[k]; ls=[smooth(g,2.5) for g in P[k]]; P[k]=ls; L=[length3(g,dtm) for g in ls]
    pistes.append(dict(id='sjezdovka:'+k,code=o['code'],name=o['name'],difficulty=o['dif'],lines=[out(l) for l in ls],label=out(at(ls[0],np.array([LAB[k]])))[0]))
    rows.append((o['code'],o['name'],L[0],sum(L[1:]),o['m'],(L[0]/o['m']-1)*100,H(ls[0][0]),H(ls[0][-1]),H(ls[0][0])-H(ls[0][-1]),o['prev'],NOTE.get(k,'OSM')))
print('\nSJEZDOVKY  kód název 3D m (+další větve) / úředně  výška shora→dolů, převýšení (úředně)'); [print('  %-3s %-16s %4.0f (+%3.0f) / %4d %+4.0f %%   %4.0f→%4.0f  %3.0f (%d)  %s'%r) for r in rows]
print('LANOVKY  výška zdola→nahoru'); [print('  %-3s %-28s %4.0f / %4d %+4.0f %%   %4.0f→%4.0f  %s'%r) for r in lrows]

# ---------- večerní osvětlení: sjezdovky 2, 4 a 7 (areál u nich píše „Večerní lyžování: Ano“). Sloupy jsou vidět na ortofotu a řady sedí s mapou areálu ----------
L_=lambda ids,*p: [dict(at=[x,z],lights=['sjezdovka:'+i for i in ids]) for x,z in p]
lamps=L_('4',(-140,208),(-150.5,144.5),(-160.5,93.5),(-114.5,87),(-204.5,-20.5),(-228,-85.5),(-260,-149))
lamps+=L_('42',(-123,49),(-134.5,17),(-143,-13.5),(-155,-42.5),(-180,-91),(-197.5,-129.5))      # řada uprostřed louky svítí na obě strany
lamps+=L_('2',(-107,-23.5),(-138.5,-120.5),(-53,-92.5),(-35.5,-47))
lamps+=L_('7',(-254.5,-43),(-278.5,-112.5))
# ---------- místa (souřadnice OSM) ----------
def misto(n,kind,x,z,ele=None):
    pl.append(dict(name=n,kind=kind,at=[x,z],elevation=round(ele or H([x,z]))))
for n,x,z,e in(('Kamenáč',-251,-2238,936),('Olověný vrch',-140,220,802),('Stříbrný vrch',1354,406,766),('Tisovec',104,1468,807),('Vršina',-1533,609,752)): misto(n,'vrchol',x,z,e)
for n,x,z in(('Bublava',-581,-565),('Stříbrná',877,1459),('Obersachsenberg',-1286,-1101),('Tisová',-254,2337)): misto(n,'obec',x,z)
misto('Dolní stanice Bublava','sluzba',*out([bot['c']+A(-14,-10)])[0]); misto('Lanovka Stříbrná','sluzba',*out([bot['a']+A(14,-8)])[0])
# Kamery na mapě nejsou: areál u nich píše jen „Nástupní stanice“ a „Výstupní stanice“, ne u které lanovky nebo vleku.
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=[],lamps=lamps,places=pl))
write_nordic()
# Úpravu stop ukazuje web Krušné hory aktivně; za hranicí nemá data ČÚZK a stopy tam udržuje Kammloipe, proto jen česká strana. „backcountry“ jsou neupravované trasy.
kn=ndi.binary_dilation(known,iterations=8); tr=[]
for t in json.load(open(f'{OUT}/bezky.json'))['tracks']:
    if t['grooming']=='backcountry': continue
    g=np.array(t['line']); r,c=np.clip(np.round(px(g)[:,::-1]).astype(int),0,N-1).T; idx=np.where(kn[r,c])[0]
    for run in np.split(idx,np.where(np.diff(idx)>1)[0]+1) if len(idx) else []:
        if len(run)>1 and length(g[run])>15: tr.append(dict(t,line=out(g[run])))
write_json('bezky.json',dict(tracks=tr)); print('na české straně: %d úseků, %.1f km'%(len(tr),sum(length(np.array(t['line'])) for t in tr)/1000))
