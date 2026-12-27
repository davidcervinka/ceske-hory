"""Skiareál Špindlerův Mlýn: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá spindl_sit.py."""
LAT,LON=50.7362,15.5995            # střed desky; sahá od Pláně po Davidovy boudy a od Labské boudy ke Stohu
SIZE=8000.0                        # hrana desky v metrech
VYSKY=(550,1650)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=(range(8899,8905),range(5501,5507))   # dlaždice z14 pro polský roh (severovýchod za Špindlerovou boudou) bez dat ČÚZK
_API='https://laravel.skiareal.cz/api/spindleruv-mlyn/'
STRANKY={'lanovky.html':_API+'lanovky?lang=cs','sjezdovky.html':_API+'snehove-zjazdovky?lang=cs'}   # úřední délky, výšky a barvy
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={'sjezdovka:1':(30,15),'sjezdovka:2':(24,11),'sjezdovka:3':(24,11),'sjezdovka:4':(30,15),'sjezdovka:5':(26,12),'sjezdovka:5a':(20,10),
 'sjezdovka:6':(40,14),'sjezdovka:6a':(40,14),'sjezdovka:6b':(40,14),'sjezdovka:6c':(40,14),'sjezdovka:7':(36,14),'sjezdovka:9':(18,11),'sjezdovka:10':(14,9),'sjezdovka:11':(20,11),
 'sjezdovka:12':(24,11),'sjezdovka:13':(34,14),'sjezdovka:14':(44,14),'sjezdovka:15':(22,13),'sjezdovka:16':(44,14),'sjezdovka:17':(26,13),'sjezdovka:18':(7,5),'sjezdovka:19':(14,7),
 'sjezdovka:20':(26,12),'sjezdovka:21':(22,8)}
PLOCHY=[]
STROMU=110000                      # kolik stromů se vejde do scény
OHNISKA=[(1,850,2250,1,1.05,1000),(.75,-700,150,1.5,1,800),(.6,2750,1600,1,1,600),(.45,-1650,1800,1,1,650),(.3,150,-2950,.8,1,650)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=850                    # nad touto výškou už listnáče nejsou
KONTROLA=(-650,950,2500)           # výřez pro check.py: x, z levého horního rohu a šířka
