"""Ski Karlov pod Pradědem: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá karlov_sit.py."""
LAT,LON=50.0195,17.282             # střed desky; na jihu svahy Myšáku, Kazmarky, Karlov Ski Expressu a Roháče, na západě Klobouk s Olomoučákem
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(500,1420)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'stav.html':'https://www.skikarlov.cz/lyzovani/sjezdovky-lanovky-a-vleky/'}   # úřední čísla, názvy, barvy a délky
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(26,11),'sjezdovka:2':(15,8),'sjezdovka:3':(36,14),'sjezdovka:4':(24,13),'sjezdovka:5':(15,8),'sjezdovka:6':(24,12),'sjezdovka:7':(36,17),
 'sjezdovka:8':(8,5),'sjezdovka:9':(36,16),'sjezdovka:9b':(24,8),'sjezdovka:11a':(28,12),'sjezdovka:12':(8,5)}
PLOCHY=[[[655,182],[700,168],[770,160],[850,172],[835,185],[775,192],[752,215],[735,180],[690,182],[660,205]]]   # louka u dolní stanice Kazmarky, kde se sbíhá Zmola a FIS – Kazmarka
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,640,420,1.2,1,800),(.6,-1010,-480,1,1,520)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-20,0,1280)              # výřez pro check.py: x, z levého horního rohu a šířka
