"""Sportovní areál Harrachov: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá harrachov_sit.py."""
LAT,LON=50.766,15.434              # střed desky
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(450,1400)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8892,8897),range(5500,5504))   # dlaždice z14 pro polský severozápadní roh desky bez dat ČÚZK
STRANKY={'sjezdovky.html':'https://skiareal.com/sjezdovky/','lanovky.html':'https://skiareal.com/lanovky-a-vleky/'}   # úřední délky a převýšení
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Louka v Rýžovišti je bez lesa, tam šířku drží druhé číslo.
SIRKY={'sjezdovka:1':(30,14),'sjezdovka:2':(26,10),'sjezdovka:3':(28,11),'sjezdovka:4':(32,11),'sjezdovka:5':(22,11),'sjezdovka:7':(22,12),'sjezdovka:z':(16,10)}
PLOCHY=[[[245,536],[594,502],[577,536],[509,612],[390,680],[377,621],[305,570]]]   # horní louka v Rýžovišti mezi Červenou I a Modrou, na mapě areálu celá šrafovaná jako sjezdovka
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,250,450,1.1,1,900),(.7,-550,0,1,1.2,700),(.35,0,-950,1.4,1,700)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-1300,-1250,2500)        # výřez pro check.py: x, z levého horního rohu a šířka
