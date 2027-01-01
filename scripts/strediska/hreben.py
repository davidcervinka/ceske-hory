"""Hřeben Orlických hor od Šerlichu po Homoli: výřez mapy pro bake.py. Areál se sjezdovkami tu není, jen běžecké stopy; místa skládá hreben_sit.py."""
LAT,LON=50.2960,16.4130            # střed desky je na Jelence; na severozápadě Šerlich s Masarykovou chatou, na jihovýchodě Homole, na východě Orlické Záhoří
SIZE=8000.0                        # hrana desky v metrech
VYSKY=(500,1300)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8936,8942),range(5532,5539))   # dlaždice z14 pro polskou stranu (severovýchod za Divokou Orlicí a Zieleniec) bez dat ČÚZK
SIRKY={}                           # sjezdovky Deštného a Šerlišského mlýna mají vlastní mapu, tady zůstanou jako průseky
PLOCHY=[]
STROMU=115000                      # kolik stromů se vejde do scény
OHNISKA=[(1,-250,350,1.2,1.2,1300),(.9,1650,2250,1,1.1,1000),(.5,-1900,-2700,1,1,800)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(900,1500,1800)           # výřez pro check.py: x, z levého horního rohu a šířka
