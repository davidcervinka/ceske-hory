"""Východní Krušné hory: jen běžecké stopy mezi Flájemi, Dlouhou Loukou, Novým Městem a Cínovcem. Sjezdovky ani vleky stránka neukazuje, místa a trasy skládá cinovec_sit.py."""
LAT,LON=50.6905,13.6785            # střed desky: na západě se vejde hráz Flájí, na východě Cínovec, na jihu Dlouhá Louka
SIZE=16000.0                       # hrana desky v metrech
RASTR=3072                         # body rastrů na hranu: krok 5,2 m, stejně jako v Jizerkách
VYSKY=(180,1000)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8808,8821),range(5500,5514))   # dlaždice z14: sever a severozápad desky je v Německu, kam data ČÚZK nesahají
RELACE=True                        # vodní nádrž Fláje a běžecké okruhy jsou v OSM relace
VYSKY_N=961                        # bodů výškové mřížky na hranu; (n-1)/16 musí být celé číslo
MASKA2=(2560,70)                   # cesty, voda a stínění stačí hrubší: hrana v bodech a kvalita WebP
BUDOVY=(90,350)                    # dál než 350 m od stop jen domy od 90 m²: na jihu jsou podhorská města
SIRKY={}
PLOCHY=[]
STROMU=130000                      # kolik stromů se vejde do scény
OHNISKA=[(1,5600,-3900,1.1,1,1100),(1,-2300,4300,1.2,1,1200),(.8,1900,-700,1.3,1.2,1200),(.8,-5300,900,1,1.3,1300),(.4,-1200,1500,1.5,1.5,1500),(.4,3600,-2200,1,1,1200)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=750                    # nad touto výškou už listnáče nejsou
KONTROLA=(1000,-3000,3000)         # výřez pro check.py: x, z levého horního rohu a šířka
