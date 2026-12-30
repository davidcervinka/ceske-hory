"""Ski areál Bílá v Beskydech: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá bila_sit.py."""
LAT,LON=49.4426,18.4586            # střed desky: údolí Bílé Ostravice, na jih od něj Severní svah (Zbojnická), na sever Jižní svah (úbočí Javořiny)
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(400,1000)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(9030,9034),range(5594,5598))   # dlaždice z14 pro slovenský roh (jihovýchod, 2 % desky) bez dat ČÚZK
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(44,12),'sjezdovka:2':(30,9),'sjezdovka:3':(30,9),'sjezdovka:4':(34,9),'sjezdovka:5':(20,8),'sjezdovka:6':(34,10),'sjezdovka:7':(28,8),'sjezdovka:8':(26,8),'sjezdovka:9':(12,7)}
PLOCHY=[[(-172,96),(-150,66),(-60,38),(-20,36),(-30,58),(-62,92),(-120,108),(-160,128)],   # dojezdová louka u dolní stanice lanovky
        [(-12,-300),(2,-296),(62,-240),(52,-226),(20,-236),(-14,-262)]]                      # dětský lyžařský park u hotelu Bauer
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,60,250,1,1.1,900),(.8,-260,-480,1,1,650),(.3,-1500,-700,1.2,1,900),(.3,1100,300,1,1.2,900)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-900,-850,1750)          # výřez pro check.py: x, z levého horního rohu a šířka
