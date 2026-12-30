"""SKI Kunčice pod Králickým Sněžníkem: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá kuncice_sit.py."""
LAT,LON=50.1881,16.9355            # střed desky; svah padá na východ do Kunčic, na severu Kunčická hora
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(450,1100)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'stav.html':'https://skikuncice.cz/sjezdovky-lanovky-a-vleky'}   # úřední čísla, názvy, barvy a délky
# Poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Svah je louka s remízky, kde les šířku skoro neomezí, proto jsou první čísla malá.
SIRKY={'sjezdovka:1':(26,11),'sjezdovka:2':(30,15),'sjezdovka:3':(18,10),'sjezdovka:4':(28,15),'sjezdovka:5':(26,14),'sjezdovka:6':(20,11),'sjezdovka:7':(20,11)}
PLOCHY=[[(185,150),(215,140),(246,166),(243,196),(205,204),(170,196),(160,178)],                    # dojezd u dolní stanice lanovky, kde se sbíhá pět sjezdovek
        [(110,520),(150,535),(205,572),(210,598),(196,650),(178,652),(130,590),(108,548)]]          # louka s dětskými vleky vedle Centra služeb
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,0,250,1,1.1,800),(.5,200,-1500,1.3,1,900)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-420,-250,980)           # výřez pro check.py: x, z levého horního rohu a šířka
