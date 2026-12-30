"""Buková hora (Červená Voda a Čenkovice): výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá bukova-hora_sit.py."""
LAT,LON=50.0115,16.7131            # střed desky; na východě Červená Voda, na západě Čenkovice, na severu hřeben k Červenovodskému sedlu
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(400,1050)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'stav.html':'https://www.skibukovka.cz/cz/novinky/provozni-doba'}   # úřední čísla, názvy a délky
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky); spojky 8, 9 a 10 jsou lesní cesty
SIRKY={'sjezdovka:1':(36,13),'sjezdovka:2':(40,14),'sjezdovka:3':(32,11),'sjezdovka:3a':(14,8),'sjezdovka:4':(38,13),'sjezdovka:6':(14,7),'sjezdovka:7':(14,8),'sjezdovka:8':(8,4),'sjezdovka:9':(6,4),'sjezdovka:10':(6,4)}
PLOCHY=[[(1262,585),(1290,545),(1345,540),(1361,555),(1359,585),(1320,592)]]   # dojezd před dolní stanicí čtyřsedačky
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,450,350,1.3,1,1000),(.8,-700,-50,1,1,700)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=960                    # listnáče rostou až na vrchol, podle bučin se hora jmenuje
KONTROLA=(-1500,-450,3100)         # výřez pro check.py: x, z levého horního rohu a šířka
