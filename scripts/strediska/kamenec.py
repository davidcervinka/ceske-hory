"""Kamenec, Jablonec nad Jizerou: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá kamenec_sit.py."""
LAT,LON=50.697,15.4206             # střed desky
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(350,950)                    # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'trate.html':'https://skikamenec.cz/lyzarske-trate','vleky.html':'https://skikamenec.cz/vleky-a-lanovky'}   # úřední názvy, barvy, délky a převýšení
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:cervena-1':(36,14),'sjezdovka:cervena-2':(26,11),'sjezdovka:cervena-3':(26,13),'sjezdovka:modra-1':(20,8),'sjezdovka:modra-2':(22,9),'sjezdovka:detska':(9,6)}
PLOCHY=[[[120,-502],[150,-504],[186,-503],[190,-486],[205,-470],[200,-452],[182,-460],[160,-462],[140,-478],[118,-486]]]   # prostranství u dolní stanice, kde se sjíždí Červená I. i II. a kde je dětská část
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,20,-60,1,1.2,800)]     # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-480,-580,1060)          # výřez pro check.py: x, z levého horního rohu a šířka
