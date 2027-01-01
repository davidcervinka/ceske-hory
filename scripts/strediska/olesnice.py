"""Olešnice v Orlických horách: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá olesnice_sit.py."""
LAT,LON=50.3580,16.3265            # střed desky; areál leží 1,3 km západně od něj, aby se na desku vešlo i Vrchmezí s hřebenovými běžeckými trasami
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(430,1150)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8933,8937),range(5529,5533))   # dlaždice z14 pro polský severovýchod za hřebenem Vrchmezí bez dat ČÚZK
STRANKY={'uvod.html':'https://www.skiolesnice.cz/'}   # úřední délky vleků
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(30,20),'sjezdovka:2':(26,17),'sjezdovka:3':(28,17),'sjezdovka:4':(20,10),'sjezdovka:s':(9,7)}
PLOCHY=[[[-1428,-468],[-1380,-480],[-1352,-484],[-1338,-404],[-1362,-400],[-1410,-440]],   # nástup na kotvy a dětské hřiště pod skibarem
        [[-1484,-420],[-1455,-414],[-1448,-385],[-1470,-376],[-1482,-384]]]                # nástup na pomu
STROMU=95000                       # kolik stromů se vejde do scény
OHNISKA=[(1,-1250,-250,1,1.1,900)] # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-1800,-800,1200)         # výřez pro check.py: x, z levého horního rohu a šířka
