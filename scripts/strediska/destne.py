"""Skicentrum Deštné v Orlických horách: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá destne_sit.py."""
LAT,LON=50.3080,16.3715            # střed desky
SIZE=5120.0                        # hrana desky v metrech
BBOX=(50.281,16.332,50.335,16.411) # výřez OpenStreetMap: jih, západ, sever, východ
VYSKY=(400,1300)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8936,8939),range(5532,5536))   # dlaždice z14 pro polský roh bez dat ČÚZK; None = celá deska je v Česku
STRANKY={'mapa.html':'https://destne.cz/mapa'}  # co ještě stáhnout do data-raw
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(17,9),'sjezdovka:2':(48,16),'sjezdovka:3':(15,9),'sjezdovka:4':(30,13),'sjezdovka:9':(14,8),'sjezdovka:10':(12,8),'sjezdovka:5':(34,14),'sjezdovka:8':(34,12),'sjezdovka:16':(9,6),'sjezdovka:11':(0,0),'serlich:sjezdovka':(45,16)}
PLOCHY=[[[-884,887],[-829,874],[-824,980],[-862,985],[-880,942]]]   # sjezdové plochy zadané obrysem (dětské hřiště KIDDO)
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,-330,1300,1.15,1,750),(.5,-200,-1900,1,1,350)]          # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=960                    # nad touto výškou už listnáče nejsou
KONTROLA=(-950,780,1400)           # výřez pro check.py: x, z levého horního rohu a šířka
