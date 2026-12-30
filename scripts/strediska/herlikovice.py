"""Skiareál Herlíkovice – Bubákov v Krkonoších: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá herlikovice_sit.py."""
LAT,LON=50.655,15.590              # střed desky; na západě hřeben Žalého, na východě údolí Labe a Strážné
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(400,1100)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'stav.html':'https://www.herlikovice.cz/zima/lyze-a-snowboard/'}   # úřední délky, převýšení a barvy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(30,14),'sjezdovka:2':(24,9),'sjezdovka:3':(17,11),'sjezdovka:4':(22,10),'sjezdovka:4a':(9,5),'sjezdovka:5':(7,4),'sjezdovka:6':(9,5),
 'sjezdovka:7':(20,11),'sjezdovka:8':(16,9),'sjezdovka:9':(15,8)}
PLOCHY=[]
STROMU=100000                      # kolik stromů se vejde do scény
OHNISKA=[(1,-250,-50,1.3,1,950),(.4,-1250,-350,1,1,700),(.35,1150,-300,1,1.5,600)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=800                    # nad touto výškou už listnáče nejsou
KONTROLA=(-1150,-950,2300)         # výřez pro check.py: x, z levého horního rohu a šířka
