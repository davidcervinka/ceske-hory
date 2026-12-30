"""Kněžický vrch nad Vrchlabím: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá knezicky-vrch_sit.py."""
LAT,LON=50.637,15.5952
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(380,1100)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={}
# poloviční šířky sjezdovek v metrech: (kam až smí na louce sahat, co je sjezdovka vždycky). Svah je otevřená louka bez průseků,
# šířky proto drží pruhy zasněžované technicky, jak je v zimě ukazují snímky družice Sentinel-2 (viz knezicky-vrch_sit.py)
SIRKY={'sjezdovka:1':(20,11),'sjezdovka:2':(16,10),'sjezdovka:3':(14,9),'sjezdovka:4':(13,9),'sjezdovka:5':(20,12),'sjezdovka:6':(16,10),'sjezdovka:7':(18,11),
 'sjezdovka:8':(10,6),'sjezdovka:9':(8,5)}
PLOCHY=[[[330,-72],[545,2],[572,30],[560,52],[500,34],[420,14],[330,4]],                 # louka mezi vlekem F a trojsedačkou, kde se dole sbíhají 1, 2 a 3
 [[270,100],[500,104],[522,130],[505,158],[450,166],[340,160],[270,146]]]                # dojezd 5 a 6 u Kněžického Expressu
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,-40,-20,1.5,1,950),(.4,-900,-700,1,1,800)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-760,-520,1420)          # výřez pro check.py: x, z levého horního rohu a šířka
