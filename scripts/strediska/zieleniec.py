"""Zieleniec: výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá zieleniec_sit.py."""
LAT,LON=50.3365,16.3835            # střed desky; areál leží hned u něj a na desku se vejde i Šerlich s Masarykovou chatou a Vrchmezí
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(560,1150)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou místa bez dat
TERRARIUM=None
POLSKO=True                        # východní polovina desky je v Polsku: výšky, povrch a ortofoto bere gugik.py
# poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky)
SIRKY={f'sjezdovka:{c}':(26,13) for c in(1,2,14,15,18,20,21,22,26,27,28,29,30,31,32,33,34,35,38,39,40,41,42)}|{f'sjezdovka:{c}':(20,11) for c in(8,9,10,11,12,13,24,25,37,6,19)}|{'sjezdovka:3':(14,8),'sjezdovka:4':(10,6),'sjezdovka:5':(13,9),
 'sjezdovka:7':(10,8),'sjezdovka:16':(13,9),'sjezdovka:17':(13,9),'sjezdovka:23':(11,8),'sjezdovka:36':(11,8),'sjezdovka:n1':(9,6),'sjezdovka:n5':(9,5),'sjezdovka:wt1':(10,7),'sjezdovka:wt2':(11,8),'sjezdovka:nt':(8,6)}
PLOCHY=[]
STROMU=105000                      # kolik stromů se vejde do scény
OHNISKA=[(1,250,250,1,1.15,1100),(.35,-1500,-1500,1,1,700)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=930                    # nad touto výškou už listnáče nejsou
KONTROLA=(-700,-900,2300)          # výřez pro check.py: x, z levého horního rohu a šířka
