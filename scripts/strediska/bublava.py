"""Ski Centrum Bublava-Stříbrná: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá bublava_sit.py."""
LAT,LON=50.3695,12.5134            # střed desky; na severu Kamenáč nad Bublavou, na jihovýchodě Stříbrná, na západě Klingenthal za hranicí
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(450,1000)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8759,8764),range(5528,5533))   # dlaždice z14 pro německou stranu (Klingenthal, Aschberg) bez dat ČÚZK
STRANKY={'stav.html':'https://www.bublava.cz/cs'}   # úřední délky, převýšení a barvy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Lesní má podle areálu 70 až 80 metrů.
SIRKY={'sjezdovka:1':(38,16),'sjezdovka:2':(38,18),'sjezdovka:3':(30,15),'sjezdovka:4':(40,16),'sjezdovka:5':(26,13),'sjezdovka:6':(18,11),'sjezdovka:7':(17,9)}
PLOCHY=[]
STROMU=110000                      # kolik stromů se vejde do scény
OHNISKA=[(1,-100,50,1.2,1,900),(.6,500,100,1.2,1,700),(.4,-200,-1500,1.5,1,900)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-620,-450,1400)          # výřez pro check.py: x, z levého horního rohu a šířka
