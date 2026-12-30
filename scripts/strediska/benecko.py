"""Benecko v Krkonoších: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá benecko_sit.py."""
LAT,LON=50.664,15.551              # střed desky; na východě hřeben Žalého, na severu Rovinka, na západě údolí Jizerky
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(400,1100)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
RELACE=True                        # Žalská běžecká trasa je v OSM jen jako relace
STRANKY={'stav.json':'https://www.benecko.info/wp-admin/admin-ajax.php?action=hi_get_temp&lang=cs'}   # úřední názvy, délky a převýšení
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Svahy jsou z velké části louky, tam drží šířku druhé číslo.
SIRKY={'sjezdovka:1':(27,20),'sjezdovka:2':(24,9),'sjezdovka:4':(18,14),'sjezdovka:5':(15,11),'sjezdovka:6':(12,9),'sjezdovka:7':(11,8),'sjezdovka:8':(12,9),'sjezdovka:9a':(14,10),'sjezdovka:9b':(9,6),
 'sjezdovka:10':(9,6),'sjezdovka:11':(16,11),'sjezdovka:12':(12,8),'sjezdovka:13':(14,8),'sjezdovka:14':(9,6)}
PLOCHY=[]
STROMU=100000                      # kolik stromů se vejde do scény
OHNISKA=[(1,250,350,1.2,1.2,800),(.7,-350,-450,1,1,500),(.5,1200,-400,1,1.6,800)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=800                    # nad touto výškou už listnáče nejsou
KONTROLA=(-800,-850,1750)          # výřez pro check.py: x, z levého horního rohu a šířka
