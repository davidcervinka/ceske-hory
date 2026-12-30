"""Mladé Buky: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá mlade-buky_sit.py."""
LAT,LON=50.599,15.846              # střed desky je na svahu mezi stanicemi lanovky; celý areál má jen 0,4 × 0,5 km, louka padá k severu k Úpě
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(350,1000)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'provoz.json':'https://api-access-control.breadlove.cz/operations?days=14'}   # názvy, barvy a délky; volá to sama stránka areálu
# poloviční šířky sjezdovek v metrech: (kam až smí sahat, co je sjezdovka vždycky). Svah je jedna louka, mezi 1, 2 a 3 jsou jen vleky.
SIRKY={'sjezdovka:1':(19,13),'sjezdovka:2':(25,14),'sjezdovka:3':(12,8),'sjezdovka:4':(8,5),'sjezdovka:5':(7,4)}
PLOCHY=[[(-100,-206),(-84,-222),(-60,-228),(-30,-222),(-26,-196),(-40,-172),(-62,-172),(-72,-190)],
 [(-158,-206),(-117,-222),(-104,-208),(-101,-188),(-108,-178),(-156,-187)]]   # dojezd u dolních stanic; louka Kidparku a School Buky
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,30,40,1,1,700),(.35,0,0,1,1,1500)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-380,-330,760)           # výřez pro check.py: x, z levého horního rohu a šířka
