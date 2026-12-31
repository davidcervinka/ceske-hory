"""Monínec, Sedlec-Prčice: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá moninec_sit.py."""
LAT,LON=49.5462,14.5145            # střed desky
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(330,800)                    # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:velka':(34,13),'sjezdovka:u-kotvy':(22,10),'sjezdovka:hotelova':(24,11)}
PLOCHY=[]
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,60,20,1,1.2,800)]      # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-480,-580,1160)          # výřez pro check.py: x, z levého horního rohu a šířka
