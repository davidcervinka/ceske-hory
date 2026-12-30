"""Červenohorské sedlo v Jeseníkách: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá cervenohorske-sedlo_sit.py."""
LAT,LON=50.124,17.155              # střed desky
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(450,1420)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'vleky.html':'https://cervenohorskesedlo.eu/vleky-a-lanovky/'}   # úřední názvy, barvy, délky a převýšení
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(24,9),'sjezdovka:1a':(18,9),'sjezdovka:2':(28,11),'sjezdovka:2a':(26,11),'sjezdovka:3':(40,12),'sjezdovka:3a':(24,10),'sjezdovka:4':(44,14),'sjezdovka:5':(20,9)}
PLOCHY=[[[-302,-184],[-286,-190],[-262,-145],[-246,-118],[-256,-102],[-276,-112]]]   # louka u dětského pásu
STROMU=110000                      # kolik stromů se vejde do scény
OHNISKA=[(1,150,-20,1,1.1,850),(.7,-400,-300,1,1,500)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-720,-680,1400)          # výřez pro check.py: x, z levého horního rohu a šířka
