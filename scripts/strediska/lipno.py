"""Skiareál Lipno (Kramolín): výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá lipno_sit.py."""
LAT,LON=48.6505,14.2326            # střed desky
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(500,1000)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
RELACE=True                        # Lipenská přehrada je v OSM relace s ostrovy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Severní svah je louka bez lesa, tam drží šířku druhé číslo.
SIRKY={'sjezdovka:1':(30,16),'sjezdovka:2':(34,15),'sjezdovka:3':(28,13),'sjezdovka:4':(26,14),'sjezdovka:5':(28,14),'sjezdovka:6':(18,13),'sjezdovka:7':(26,14),'sjezdovka:8':(14,9),'sjezdovka:9':(36,15),'sjezdovka:9a':(18,9),
 'sjezdovka:10':(16,12),'sjezdovka:11':(34,16),'sjezdovka:12a':(9,6),'sjezdovka:12b':(9,6),'sjezdovka:13':(16,10),'sjezdovka:14':(14,8)}
PLOCHY=[[(-798,600),(-706,570),(-738,602),(-786,660),(-798,655)]]   # louka Fox parku mezi lanovkou a rybníkem
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,150,-100,1.2,1,1100),(.5,-700,500,1,1,700),(.3,-1700,-600,1,1,900)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-950,-850,1900)          # výřez pro check.py: x, z levého horního rohu a šířka
