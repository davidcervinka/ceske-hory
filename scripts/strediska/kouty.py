"""Kouty nad Desnou v Jeseníkách: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá kouty_sit.py."""
LAT,LON=50.089,17.133              # střed desky; na severozápadě sjezdovky a Kouty, na jihovýchodě horní nádrž Dlouhé stráně, na jihu Mravenečník
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(450,1420)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'sjezdovky.html':'https://kouty.cz/sjezdovky/'}   # úřední názvy, barvy, délky a převýšení
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky); Freeride pod lanem je neupravený průsek lanovky
SIRKY={'sjezdovka:1':(30,8),'sjezdovka:2':(34,12),'sjezdovka:3':(34,11),'sjezdovka:4':(38,14),'sjezdovka:5':(30,9),'sjezdovka:6':(26,9),'sjezdovka:7':(8,5)}
PLOCHY=[[[-1222,-1140],[-1150,-1112],[-1090,-1090],[-1052,-1062],[-900,-1100],[-862,-1078],[-884,-1010],[-930,-890],[-985,-905],[-1090,-1040],[-1140,-1055],[-1182,-1010],[-1212,-1010],[-1222,-1080]]]   # louka u dolních stanic: Večerník, dětský park a dojezdy
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,-420,-560,1.2,1,900),(.35,600,500,1,1,900)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=950                    # nad touto výškou už listnáče nejsou
KONTROLA=(-1500,-1300,2200)        # výřez pro check.py: x, z levého horního rohu a šířka
