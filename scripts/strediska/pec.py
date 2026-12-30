"""SkiResort Černá hora – Pec: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá pec_sit.py."""
LAT,LON=50.668,15.748              # střed desky; na severu Pec a Velká Úpa, na jihozápadě Černý Důl, na jihovýchodě Svoboda. Sněžka se na desku nevejde, je 7,5 km severně
SIZE=9600.0                        # hrana desky v metrech; pětice areálů je od sebe až 7,4 km
VYSKY=(430,1450)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
_API='https://data.skiresort.cz/api/v2/'
STRANKY={'slopes.json':_API+'slopes?limit=100','lifts.json':_API+'lifts?limit=100'}   # úřední čísla, názvy, obtížnost i kódy: otevřené API provozovatele
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
_S={'1a1':(26,12),'1a2':(26,10),'2a':(30,14),'3a':(28,13),'4a':(28,11),'5a':(26,12),'6a':(26,11),'7a':(30,12),'8a':(24,12),'9a':(16,9),'10a':(24,11),'11a':(22,10),'12a':(26,11),'13a':(30,14),'14a':(14,8),'15a':(10,6),'16a':(20,9),'17a':(8,5),
 '1b':(28,13),'2b':(28,13),'3b':(26,12),'4b':(16,9),'5b':(12,7),'6b':(24,11),'7b':(28,13),'8b':(24,11),'9b':(12,7),'10b':(26,12),'11b':(14,8),'12b':(26,11),'13b':(24,11),'14b':(26,12),'15b':(26,12),'16b':(24,11),'17b':(18,9),'18b':(24,11),'20b':(24,11),'21b':(22,10),
 '1c':(24,11),'2c':(26,12),'3c':(24,11),'4c':(24,11),'5c':(26,12),'6c':(16,8),'7c':(16,8),'8c':(10,6),'9c':(28,12),'10c':(12,7),'11c':(7,5),'12c':(18,9),
 '1d':(28,13),'2d':(28,12),'3d':(24,11),'1e':(24,11),'2e':(22,10),'3e':(22,10)}
SIRKY={'sjezdovka:'+k:v for k,v in _S.items()}
PLOCHY=[]
STROMU=130000                      # kolik stromů se vejde do scény
OHNISKA=[(1,1150,3000,1,1.05,1100),(.8,-1500,-1500,1.1,1,1000),(.7,-3050,2950,1,1,700),(.5,1350,-3200,.8,1.2,700),(.35,3300,3600,1,1,600)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=820                    # nad touto výškou už listnáče nejsou
KONTROLA=(-200,2000,2700)          # výřez pro check.py: x, z levého horního rohu a šířka
