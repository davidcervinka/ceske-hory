"""Skiareál Paseky nad Jizerou na západním okraji Krkonoš: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá paseky_sit.py."""
LAT,LON=50.726,15.385              # střed desky; jižní stráň s oběma lanovkami, na severu hřeben k Hvězdě se Štěpánkou, na jihu obec
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(380,1050)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'stav.html':'https://www.skipaseky.cz/cs/aktualne-z-arealu'}   # úřední čísla, názvy, barvy a délky
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(12,6),'sjezdovka:2':(18,8),'sjezdovka:3':(30,12),'sjezdovka:4':(20,9),'sjezdovka:5':(28,11),'sjezdovka:6':(24,10),'sjezdovka:7':(28,11),
 'sjezdovka:8':(20,9),'sjezdovka:9':(20,10),'sjezdovka:10':(20,9),'sjezdovka:11':(16,8)}
PLOCHY=[]
STROMU=95000                       # kolik stromů se vejde do scény
OHNISKA=[(1,0,-120,1.1,1,900),(.35,-650,-1300,1.4,1,800)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=820                    # nad touto výškou už listnáče nejsou
KONTROLA=(-720,-680,1380)          # výřez pro check.py: x, z levého horního rohu a šířka
