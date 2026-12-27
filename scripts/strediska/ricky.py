"""Ski centrum Říčky v Orlických horách: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá ricky_sit.py."""
LAT,LON=50.2265,16.4600            # střed desky
SIZE=5120.0                        # hrana desky v metrech
BBOX=(50.1995,16.4195,50.2535,16.5005) # výřez OpenStreetMap: jih, západ, sever, východ
VYSKY=(400,1200)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'mapa.html':'https://intmap.holidayinfo.cz/webmap.php?dc=v7tm5mpsjkvrtv0i&mapname=ricky&bgcolor=FFFFFF'}  # interaktivní mapa vložená na skiricky.cz/mapa-arealu
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:slalomka':(36,13),'sjezdovka:sjezdovka':(36,13),'sjezdovka:loucky':(26,8),'sjezdovka:skola':(0,0)}
PLOCHY=[[[-210,-228],[-190,-232],[-160,-196],[-132,-150],[-106,-108],[-93,-92],[-118,-80],[-136,-90],[-196,-166],[-204,-190]]]   # Bobíkova výcviková louka
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,-380,-330,1,1.1,800)]  # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=985                    # nad touto výškou už listnáče nejsou (bučiny u Mezivrší rostou až k 980 m)
KONTROLA=(-1050,-950,1400)         # výřez pro check.py: x, z levého horního rohu a šířka
