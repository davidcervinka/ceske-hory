"""Skiareál Klínovec: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá klinovec_sit.py."""
LAT,LON=50.3981,12.9535            # střed desky; na východě Loučná a Suchá, na jihu dolní stanice Mapy.com Express nad Jáchymovem, na západě Neklid a Boží Dar
SIZE=6000.0                        # hrana desky v metrech
VYSKY=(550,1300)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8778,8785),range(5525,5532))   # dlaždice z14 pro německý sever (Oberwiesenthal) bez dat ČÚZK
STRANKY={'stav.html':'https://klinovec.cz/sjezdovy-a-lanovky-na-klinovci/'}   # úřední délky, převýšení a barvy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(30,14),'sjezdovka:2':(26,14),'sjezdovka:2a':(9,5),'sjezdovka:3':(26,12),'sjezdovka:3a':(7,5),'sjezdovka:3b':(8,5),'sjezdovka:4':(24,11),'sjezdovka:5':(28,13),'sjezdovka:6':(26,12),'sjezdovka:7':(16,9),
 'sjezdovka:8':(24,11),'sjezdovka:9':(20,10),'sjezdovka:10':(14,8),'sjezdovka:11':(32,12),'sjezdovka:12':(0,0),'sjezdovka:13':(22,12),'sjezdovka:14':(22,12),'sjezdovka:15':(24,11),'sjezdovka:16':(22,11),
 'sjezdovka:17':(22,11),'sjezdovka:18':(26,12),'sjezdovka:19':(26,12),'sjezdovka:20':(18,10),'sjezdovka:21':(10,6),'sjezdovka:22':(28,17),'sjezdovka:23':(20,11),'sjezdovka:24':(11,6),'sjezdovka:25':(15,6),
 'sjezdovka:26':(7,4),'sjezdovka:27':(30,12),'sjezdovka:28':(12,7)}
PLOCHY=[[[-852,1368],[-797,1336],[-787,1344],[-842,1381]],[[-840,1395],[-801,1367],[-790,1376],[-830,1411]]]   # dětský park u Huga: louky podél obou pásů
STROMU=110000                      # kolik stromů se vejde do scény
OHNISKA=[(1,1350,-300,1,1.05,850),(.75,-1250,-100,1,1.2,650),(.75,50,950,1.5,1,800),(.3,-200,-200,1.5,.8,700)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-2100,-1950,4400)        # výřez pro check.py: x, z levého horního rohu a šířka
