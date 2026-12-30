"""Dolní Morava pod Králickým Sněžníkem: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá dolni-morava_sit.py."""
LAT,LON=50.148,16.823              # střed desky
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(450,1300)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8955,8960),range(5544,5549))   # dlaždice z14 pro polský okraj bez dat ČÚZK
RELACE=True                        # běžecké okruhy jsou v OSM jako relace
STRANKY={'provoz.html':'https://www.dolnimorava.cz/provozni-doby'}   # úřední délky, převýšení a obtížnosti
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(30,14),'sjezdovka:1a':(36,14),'sjezdovka:1b':(9,5),'sjezdovka:2':(38,14),'sjezdovka:2a':(36,13),'sjezdovka:3':(26,12),'sjezdovka:4':(38,13),
 'sjezdovka:5a':(15,9),'sjezdovka:5b':(15,9),'sjezdovka:5c':(16,9),'sjezdovka:6':(0,0)}
PLOCHY=[[[-380,-700],[-330,-698],[-280,-687],[-252,-672],[-268,-652],[-330,-645],[-352,-640],[-388,-656],[-392,-668]]]   # louka Mamutíkova skiparku
STROMU=100000                      # kolik stromů se vejde do scény
OHNISKA=[(1,-50,-100,1.15,1,950),(.5,900,-500,1,1,600)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-1150,-900,2350)         # výřez pro check.py: x, z levého horního rohu a šířka
