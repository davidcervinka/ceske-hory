"""Zadov a Churáňov na Šumavě: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá zadov_sit.py."""
LAT,LON=49.0671,13.6267            # střed desky; na jihu Kobyla, na severu Churáňov a U Horejšů
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(700,1250)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Bočná vede přes otevřené louky, kde les šířku neomezí, proto má první číslo malé.
SIRKY={'sjezdovka:1':(30,13),'sjezdovka:2':(36,14),'sjezdovka:3':(14,6),'sjezdovka:4':(36,14),'sjezdovka:5':(16,11),'sjezdovka:6':(26,7),'sjezdovka:7':(14,9),'sjezdovka:8':(30,14)}
PLOCHY=[[(330,88),(316,140),(262,284),(240,262),(206,214),(172,228),(152,212),(188,166),(252,104)],   # široká louka pod Pucalkou a u malého vleku
        [(252,102),(206,146),(170,142),(158,118),(176,84),(206,72),(246,78)]]                       # dětský park
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,150,300,1.1,1.2,900),(.6,-100,-600,1.2,1,800)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=1000                   # nad touto výškou už listnáče nejsou
KONTROLA=(-700,-900,1800)          # výřez pro check.py: x, z levého horního rohu a šířka
