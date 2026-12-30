"""Skiareál Plešivec: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá plesivec_sit.py."""
LAT,LON=50.3570,12.8308            # střed desky; na severozápadě Abertamy, na jihozápadě dolní stanice lanovky v Pstruží
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(400,1150)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
STRANKY={'stav.html':'https://www.plesivec.cz/zima/sjezdovky-a-lanovky/'}   # úřední délky, převýšení a barvy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Daniela je lyžařská cesta po lesní silnici.
SIRKY={'sjezdovka:1':(28,13),'sjezdovka:2':(26,13),'sjezdovka:3':(24,12),'sjezdovka:4':(26,13),'sjezdovka:5':(26,13),'sjezdovka:6':(34,18),'sjezdovka:7':(6,4)}
PLOCHY=[[(-790,-1086),(-690,-1108),(-575,-1082),(-556,-1068),(-600,-1046),(-700,-1036),(-796,-1030)],   # svah kotvy D pod Abertamami (na mapě areálu Magda a Veronika, v tabulce sjezdovek chybí)
 [(786,-558),(806,-562),(824,-530),(810,-520)],[(822,-502),(850,-494),(896,-402),(880,-392),(834,-396),(820,-450)]]   # dětský park: louky podél pohyblivých pásů
STROMU=110000                      # kolik stromů se vejde do scény
OHNISKA=[(1,50,100,1.1,1,1000),(.5,-200,-500,1.3,1,700),(.35,900,200,1,1.4,800)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-950,-1200,2400)         # výřez pro check.py: x, z levého horního rohu a šířka
