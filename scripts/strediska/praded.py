"""Praděd – Ovčárna v Jeseníkách: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá praded_sit.py."""
LAT,LON=50.073,17.234              # střed desky; vrchol Pradědu na severu, Vysoká hole a Velká kotlina na jihu
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(750,1500)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'areal.html':'https://www.resortpraded.cz/ski-areal/'}   # úřední názvy, barvy, délky a převýšení
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Nad Ovčárnou je holý svah bez lesa, tam drží šířku druhé číslo.
SIRKY={'sjezdovka:1':(20,11),'sjezdovka:2':(20,11),'sjezdovka:3':(20,11),'sjezdovka:4':(20,11),'sjezdovka:6':(24,11),'sjezdovka:7':(20,8),'sjezdovka:8':(22,8)}
PLOCHY=[]
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,350,50,1.2,1.2,900),(.6,-500,-450,1,1,650)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=950                    # nad touto výškou už listnáče nejsou
KONTROLA=(-900,-950,2000)          # výřez pro check.py: x, z levého horního rohu a šířka
