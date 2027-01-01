"""sit.json: Olešnice v Orlických horách. Areál na webu uvádí jen počty a délky (dvě kotvy 500 m, poma 370 m, čtyři sjezdové tratě, dětský provazový vlek 65 m, pojízdný pás 50 m), mapu sjezdovek nemá.
Vleky jsou z OSM, sloupy a stožáry osvětlení odečtené z ortofota ČÚZK (12,5 cm na bod). Čísla a názvy sjezdovek jsou naše. Čáry vedu ručně podle OSM, stromořadí na ortofotu a fotek areálu:
 1 jede po východní straně kotev, kde na fotce ze spodní stanice leží nejširší upravený pruh, 2 za stromořadím, 3 po kraji lesa, 4 od kotev za smrkovou alejí k pomě a ústí do ní sjezd od horní stanice pomy.
 Pomu kreslí OSM i ortofoto jen 262 m dlouhou, v terénu 267 m; jestli areál uvádí i jinou délku, nevíme, proto ji u vleku nepíšeme.
Provazový vlek a pás: na ortofotu jsou v dětské části u skibaru jen betonové kotvy, místo je odhad podle nich a fotky hřiště. Dětská poma 150 m na něm není vůbec a areál její místo neuvádí, proto tu chybí."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *
XZ=lambda s: np.array([[float(v) for v in p.split(',')] for p in s.split()])

# ---------- vleky ----------
LIFT={'A':('Kotva západní',way(208151017),'kotva',XZ('-1402.5,-407.5 -1364.5,-314.5 -1332,-238.5 -1294,-150.5 -1272.5,-95.5 -1256,-55')),
      'B':('Kotva východní',way(1287221431),'kotva',XZ('-1396,-410.5 -1356,-317 -1324,-241.5 -1287,-153 -1267,-105.5 -1251.5,-68')),
      'C':('Poma',way(208151020),'poma',XZ('-1478,-379 -1473,-281 -1471,-232 -1469,-175')),
      'D':('Dětský provazový vlek',XZ('-1362,-473 -1346,-409'),'pas',[]),
      'E':('Pojízdný pás',XZ('-1378,-466 -1366,-418'),'pas',[])}
lifts=[]; lift={}; print('\nVLEKY  3D m, výška zdola→nahoru, nejdál sloup od lana')
for c,(n,g,kind,py) in LIFT.items():
    g=lift[c]=updown(g,False); a,b=g[0],g[-1]; u=(b-a)/np.hypot(*(b-a)); off=[abs(float(u[0]*(p-a)[1]-u[1]*(p-a)[0])) for p in py]; assert max(off,default=0)<3,(c,off)
    lifts.append(dict(id='vlek:'+c.lower(),code=c,name=n,kind=kind,line=out(g),pylons=out(py)))
    print('  %s %-22s %4.0f   %3.0f→%3.0f  %+4.0f   %.1f m'%(c,n,length3(g,dtm),H(a),H(b),H(b)-H(a),max(off,default=0)))

# ---------- sjezdovky: barvy podle OSM (horní část u kotev má intermediate a v terénu 30 %, platí tedy barva těžšího úseku), areál je neuvádí ----------
P={
 '1':('U kotev','cervena',[XZ('-1236,-36 -1234,-58 -1232,-85 -1235,-112 -1244,-145 -1258,-180 -1273,-212 -1290,-245 -1306,-280 -1320,-315 -1336,-350 -1352,-385 -1368,-415 -1384,-440 -1398,-454')]),
 '2':('Za stromořadím','modra',[XZ('-1234,-44 -1222,-64 -1195,-92 -1165,-118 -1140,-140 -1138,-162 -1160,-192 -1190,-223 -1222,-256 -1250,-286 -1274,-316 -1300,-350 -1325,-385 -1350,-420 -1378,-448')]),
 '3':('Podél lesa','modra',[XZ('-1140,-140 -1127,-170 -1124,-205 -1127,-240 -1140,-280 -1158,-320 -1177,-360 -1195,-398 -1212,-435 -1232,-472 -1255,-498 -1285,-510 -1318,-503 -1348,-487 -1374,-464')]),
 '4':('K pomě','modra',[XZ('-1240,-40 -1258,-46 -1275,-55 -1300,-77 -1325,-94 -1350,-110 -1380,-135 -1408,-163 -1430,-192 -1446,-222 -1456,-252 -1457,-290 -1455,-330 -1456,-365 -1462,-395 -1470,-412'),XZ('-1466,-157 -1460,-172 -1455,-190 -1451,-210 -1453,-238')]),
 'S':('Soptíkovo dětské hřiště','detska',[XZ('-1352,-410 -1356,-425 -1361,-440 -1366,-455 -1370,-468')]),
}
LAB={'1':.5,'2':.55,'3':.45,'4':.42,'S':.5}
pistes=[]; print('SJEZDOVKY  3D m, výška shora→dolů, sklon celkem a v nejprudších 60 m')
for c,(n,dif,ls) in P.items():
    ls=[smooth(l,1.5) for l in ls]; l=ls[0]; assert all(H(x[0])>H(x[-1]) for x in ls),c
    s=np.arange(0,length(l),5); z=np.array([H(at(l,np.array([k/length(l)]))[0]) for k in s]); grad=max((z[i]-z[i+12])/60 for i in range(len(z)-12)) if len(z)>12 else 0
    pistes.append(dict(id='sjezdovka:'+c.lower(),code=c,name=n,difficulty=dif,lines=[out(x) for x in ls],label=out(at(l,np.array([LAB[c]])))[0]))
    print('  %s %-24s %4.0f   %3.0f→%3.0f  −%2.0f   %.0f %% / %.0f %%'%(c,n,length3(l,dtm),H(l[0]),H(l[-1]),H(l[0])-H(l[-1]),(H(l[0])-H(l[-1]))/length(l)*100,grad*100))

# ---------- osvětlení: stožáry vedle východní kotvy, na ortofotu je vidět patka i dlouhý stín ----------
lamps=[dict(at=p,lights=['sjezdovka:1']) for p in out(XZ('-1406,-430 -1396,-405 -1385,-376 -1371,-347 -1346,-286 -1336,-264 -1310,-197 -1298,-168 -1286,-137 -1275,-112 -1263,-87'))]
# Kamery na mapě nejsou: areál píše jen „Webkamera Skiareál Olešnice 1“ a 2 a neříká, kde stojí.
# ---------- místa (souřadnice a výšky OSM) ----------
for n,k,jak in(('Orlica / Vrchmezí','vrchol','Vrchmezí'),('Polomský kopec','vrchol',None),('Sedloňovský vrch','vrchol',None),('Feistův kopec','vrchol',None),('Olešnice v Orlických horách','obec',None),('Sedloňov','obec',None),('Čihalka','chata',None)):
    e=next(e for e in osm() if e['tags'].get('name')==n and (e['tags'].get('natural')=='peak' if k=='vrchol' else e['tags'].get('place')=='village' if k=='obec' else e['tags'].get('tourism')=='alpine_hut')); p=np.atleast_2d(e['xz']).mean(0)
    assert abs(p).max()<HALF-20,n; pl.append(dict(name=jak or n,kind=k,at=out([p])[0],elevation=round(float(e['tags'].get('ele') or H(p)) if k=='vrchol' else H(p)))); print('  ',pl[-1],'terén %.0f'%H(p))
write_json('sit.json',dict(pistes=pistes,lifts=lifts,cameras=[],lamps=lamps,places=pl)); write_nordic()
