"""Rokytnice nad Jizerou: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá rokytnice_sit.py."""
LAT,LON=50.746,15.495              # střed desky; na jihozápadě dolní stanice Horních Domků, na severovýchodě Lysá hora, Dvoračky a Kotel
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(400,1500)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku, k hranici zbývají dva kilometry
STRANKY={'svahy.html':'https://rokytnice.nhr.cz/svahy'}   # úřední názvy, délky a barvy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(28,11),'sjezdovka:1a':(22,7),'sjezdovka:1b':(16,8),'sjezdovka:1c':(16,8),'sjezdovka:1d':(18,8),'sjezdovka:2':(20,9),'sjezdovka:3':(36,14),
 'sjezdovka:4':(22,10),'sjezdovka:5':(30,12),'sjezdovka:5a':(32,12),'sjezdovka:6':(7,4)}
PLOCHY=[[[-1064,956],[-1048,956],[-1046,984],[-1062,984]]]     # louka s dětským pásem u dolní stanice Horních Domků
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,150,-150,1.2,1.2,900),(.6,-700,550,1,1,600),(.45,1050,0,1,1,500)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-1250,-1050,2550)        # výřez pro check.py: x, z levého horního rohu a šířka
