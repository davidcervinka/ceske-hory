"""Jizerské hory: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá jizerky_sit.py."""
LAT,LON=50.803,15.243              # střed desky; vejde se od stadionu v Bedřichově po Jizerku a od Tanvaldského Špičáku za Smědavu
SIZE=16000.0                       # hrana desky v metrech
RASTR=3072                         # body rastrů na hranu: na dvojnásobné desce by 2048 dalo 7,8 m a sjezdovky by se rozmazaly
VYSKY=(330,1150)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8885,8892),range(5493,5500))   # dlaždice z14 pro polský roh (severovýchod za Jizerou) bez dat ČÚZK
RELACE=True                         # Souš a Josefův Důl jsou v OSM relace; z relací jsou i názvy okruhů magistrály
_MAPA='https://intmap.holidayinfo.cz/webmap.php?mapname='
STRANKY={'spicak.html':_MAPA+'spicak','severak.html':_MAPA+'severak2025'}   # úřední čísla, délky a barvy: interaktivní mapy z odkazu „Mapa areálu“ na skijizerky.cz
VYSKY_N=961                        # bodů výškové mřížky na hranu; (n-1)/16 musí být celé číslo
MASKA2=(2560,70)                   # cesty, voda a stínění stačí hrubší: hrana v bodech a kvalita WebP
BUDOVY=(90,350)                    # dál než 350 m od sjezdovek a stop jen domy od 90 m²: jihozápadní roh je Jablonec
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(22,11),'sjezdovka:2':(34,14),'sjezdovka:3,5':(36,13),'sjezdovka:3,6':(36,13),'sjezdovka:4':(36,14),'sjezdovka:5':(20,11),'sjezdovka:6':(34,14),'sjezdovka:7':(34,12),
 'sjezdovka:8':(14,8),'sjezdovka:9':(14,8),'sjezdovka:s1':(24,13),'sjezdovka:s2':(34,14),'sjezdovka:s3':(26,12),'sjezdovka:s4':(26,12),'sjezdovka:s5':(28,12),'sjezdovka:s6':(14,8),
 'sjezdovka:s7':(20,11),'sjezdovka:s8':(18,10),'sjezdovka:s9':(28,12),'sjezdovka:s10':(26,12),'sjezdovka:s11':(16,9),'sjezdovka:s12':(26,12)}
PLOCHY=[]
STROMU=130000                      # kolik stromů se vejde do scény
OHNISKA=[(1,2450,5250,1,1,900),(.8,-3850,3000,1,1,650),(.35,-6300,0,.8,1.4,1500),(.35,-900,-2800,2,.8,1300),(.35,6700,-1600,1,1,1200),(.25,2500,-4300,1,1,900)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=700                    # nad touto výškou už listnáče nejsou
KONTROLA=(1700,4500,1500)          # výřez pro check.py: x, z levého horního rohu a šířka
