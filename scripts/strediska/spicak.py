"""Šumavský Špičák nad Železnou Rudou: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá spicak_sit.py."""
LAT,LON=49.1676,13.2120            # střed desky; posunutý od sjezdovek o 350 m na západ, aby se vešlo celé Černé jezero, a přitom zůstala deska v Česku
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(600,1400)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku, k německé hranici zbývá asi 200 m
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1a':(24,9),'sjezdovka:1b':(27,10),'sjezdovka:2a':(34,12),'sjezdovka:2b':(30,12),'sjezdovka:2c':(28,9),'sjezdovka:2d':(20,8),'sjezdovka:3a':(34,12),'sjezdovka:3b':(30,12),'sjezdovka:4a':(20,8),'sjezdovka:4b':(28,11),
 'sjezdovka:5':(38,15),'sjezdovka:6':(24,9),'sjezdovka:7':(20,12),'sjezdovka:8':(18,12),'sjezdovka:10':(11,8),'sjezdovka:11':(11,8)}
PLOCHY=[[(640,276),(668,268),(684,240),(676,205),(690,182),(712,190),(716,240),(708,262),(690,272),(668,292),(652,318),(625,336),(560,336),(600,316),(632,300)]]   # dojezdy u spodních stanic lanovky a Spodní Šance
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,330,0,1.1,1,1100)]     # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-400,-700,1600)          # výřez pro check.py: x, z levého horního rohu a šířka
