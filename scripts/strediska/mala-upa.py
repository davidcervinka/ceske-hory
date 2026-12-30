"""Skiareál Malá Úpa (SKiMU) v Krkonoších: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá mala-upa_sit.py."""
LAT,LON=50.7375,15.817             # střed desky; na severu Lesní hřeben nad Pomezními Boudami, na jihu vleky U Kostela a okruh kolem Kraví hory, na západě okruh Haida
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(550,1350)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8909,8915),range(5500,5506))   # dlaždice z14 pro polskou stranu hřebene bez dat ČÚZK
STRANKY={'stav.html':'https://www.skimu.cz/zima/vleky-a-sjezdovky'}   # úřední délky, převýšení a barvy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:'+k:v for k,v in {'1':(26,13),'2':(11,7),'3':(26,12),'4':(20,10),'5':(6,4),'6':(24,11),'7':(9,5),'8':(24,11),'9':(28,12),'10':(8,5),'11':(8,5),'12':(12,7),'13':(24,11)}.items()}
PLOCHY=[]
STROMU=100000                      # kolik stromů se vejde do scény
OHNISKA=[(1,250,-1100,1,1.3,800),(.9,500,900,1.3,1,800),(.4,-900,0,1,1.3,700)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-1000,-1950,3400)         # výřez pro check.py: x, z levého horního rohu a šířka
