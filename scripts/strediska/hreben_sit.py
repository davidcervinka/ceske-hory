"""sit.json: hřeben Orlických hor. Žádné sjezdovky ani vleky, jen místa na mapě (souřadnice a výšky z OSM).
Běžecké stopy chodí živě z bezkyorlickehory.cz, bezky.json je jen záloha s čarami z OSM."""
import os,sys; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
from sit import *

place('Velká Deštná','stanice',50.3031217,16.3964594,1105,'vrchol'); place('Luisino údolí','stanice',50.287003,16.38829,875,'dole')
def find(n,ok):
    e=next(e for e in osm() if e['tags'].get('name')==n and ok(e['tags'])); return np.atleast_2d(e['xz']).mean(0),e['tags'].get('ele')
def put(n,kind,p,ele=None):
    assert abs(p).max()<HALF-20,n; t=H(p); assert ele is None or abs(t-float(ele))<15,(n,ele,t); pl.append(dict(name=n,kind=kind,at=out([p])[0],elevation=round(float(ele or t)))); print('  ',pl[-1],'terén %.0f'%t)
PEAK=lambda t: t.get('natural')=='peak'
for n in('Velká Deštná','Malá Deštná','Maruša','Jelenka','Koruna','Homole','Tetřevec','Vápenný vrch','Zadní hora'): put(n,'vrchol',*find(n,PEAK))
# dva vrcholy Šerlich v OSM: hraniční 1018 m u chaty a hlavní 1027 m, o 500 m dál v Polsku; popíšeme ten hlavní
put('Šerlich','vrchol',*next((e['xz'][0] if np.ndim(e['xz'])>1 else e['xz'],e['tags']['ele']) for e in osm() if e['tags'].get('name')=='Šerlich' and PEAK(e['tags']) and e['tags'].get('ele')=='1026.7'))
# rozcestí, kde se stopy sbíhají; výška z rozcestníku KČT
put('Pod Jelenkou','sluzba',*find('Pod Jelenkou',lambda t:t.get('information')=='guidepost')); put('Pod Homolí','sluzba',*find('Pod Homolí',lambda t:t.get('information')=='guidepost' and t.get('ele')))
put('Masarykova chata','sluzba',find('Masarykova chata',lambda t:t.get('tourism')=='alpine_hut')[0]); put('Bedřichovka','sluzba',find('Chata Bedřichovka',lambda t:t.get('tourism')=='alpine_hut')[0])
t=next(e for e in osm() if e['tags'].get('name')=='Rozhledna' and e['tags'].get('man_made')=='tower'); put('Rozhledna Velká Deštná','sluzba',np.atleast_2d(t['xz']).mean(0))
write_json('sit.json',dict(pistes=[],lifts=[],cameras=[],lamps=[],places=pl)); write_nordic()
