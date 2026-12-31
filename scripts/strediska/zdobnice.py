"""Zdobnice v Orlických horách: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá zdobnice_sit.py."""
LAT,LON=50.2342,16.4152            # střed desky; areál leží 680 m západně od něj, aby se na desku vešel i hřeben Zakletého s běžeckými trasami
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(400,1100)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'stav.html':'https://www.skizdobnice.cz/aktualne_sjezdvlek.php'}   # úřední názvy, čísla a délky sjezdovek, písmena vleků
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(27,20),'sjezdovka:2':(14,8),'sjezdovka:2a':(11,6),'sjezdovka:3':(14,8),'sjezdovka:4':(32,14),'sjezdovka:5':(7,5),'sjezdovka:6':(7,5)}
PLOCHY=[[[-690,64],[-648,50],[-636,72],[-666,84],[-677,95],[-690,93]],      # nástup na vlek A pod Hlavní
        [[-668,131],[-646,125],[-612,168],[-609,212],[-668,213]]]           # dětská část u vleků D a E a dojezd od vleku B
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,-930,-60,1.3,1,900)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-1380,-560,1200)         # výřez pro check.py: x, z levého horního rohu a šířka
