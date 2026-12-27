"""Ještěd nad Libercem: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá jested_sit.py."""
LAT,LON=50.733,15.040              # střed desky; na západě vysílač na Ještědu, na jihovýchodě vesecké běžecké stopy, na severu střed Liberce
SIZE=9600.0                        # hrana desky v metrech
VYSKY=(250,1050)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
_API='https://laravel.skijested.cz/api/jested/'
STRANKY={'lanovky.html':_API+'lanovky?lang=cs','sjezdovky.html':_API+'snehove-zjazdovky?lang=cs'}   # úřední délky, výšky a barvy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(30,14),'sjezdovka:1a':(18,8),'sjezdovka:2':(18,8),'sjezdovka:2a':(11,6),'sjezdovka:3':(28,11),'sjezdovka:4':(24,9),'sjezdovka:5':(26,11),'sjezdovka:6':(8,5),
 'sjezdovka:7':(26,11),'sjezdovka:8':(32,13),'sjezdovka:9':(26,11),'sjezdovka:10':(24,10),'sjezdovka:11':(30,12),'sjezdovka:12':(0,0)}
PLOCHY=[[[-2066,-444],[-2051,-477],[-2043,-503],[-2024,-500],[-1993,-487],[-2010,-451],[-2033,-424],[-2047,-430]]]   # FunPark: louka s pásy a dětským vlekem u dolní stanice Skalky
STROMU=100000                      # kolik stromů se vejde do scény
OHNISKA=[(1,-2850,350,1.1,1.3,1000),(.6,-3900,100,1,1,700),(.35,1950,650,1,1,650)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=780                    # nad touto výškou už listnáče nejsou
BUDOVY=(200,500)                   # Liberec má v desce přes 25 tisíc staveb: dál než 500 m od tratí a stop zůstanou jen ty od 200 m²
MASKA2=(2048,60)                   # silnice a stín oblohy: ve městě je jich moc, stačí nižší kvalita
KONTROLA=(-4200,-750,2600)         # výřez pro check.py: x, z levého horního rohu a šířka
