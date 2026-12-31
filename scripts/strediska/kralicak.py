"""Kraličák, areál Králický Sněžník (Stříbrnice a Hynčice pod Sušinou): výřez mapy a ruční doladění pro bake.py. Tratě a vleky skládá kralicak_sit.py."""
LAT,LON=50.1700,16.8950            # střed desky; uprostřed Štvanice, ze které se jezdí na východ do Stříbrnic a na západ k Hynčicím, vlevo nahoře ještě Sušina
SIZE=5120.0                        # hrana desky v metrech
VYSKY=(450,1450)                   # možné výšky terénu v desce (m n. m.); čísla mimo jsou díry v datech ČÚZK
TERRARIUM=None                     # celá deska je v Česku
# Poloviční šířky sjezdovek v metrech: (kam až smí v průseku sahat, co je sjezdovka vždycky). Magistrála a obě spojky jsou lesní a polní cesty, dlouhé louky u Hynčic jim šířku nedají.
SIRKY={'sjezdovka:1':(22,13),'sjezdovka:2':(26,15),'sjezdovka:3':(9,7),'sjezdovka:4':(9,7),'sjezdovka:5':(9,7),'sjezdovka:6':(20,15),'sjezdovka:7':(12,8),'sjezdovka:8':(7,5),'sjezdovka:9':(14,9)}
PLOCHY=[[(272,20),(300,18),(316,178),(330,186),(290,184),(262,150),(256,80)],                        # Fun Park na Štvanici
        [(968,-672),(1000,-672),(1020,-770),(1004,-808),(975,-812),(962,-760)],                      # Fun Park Stříbrnice s oběma pásy
        [(-176,466),(-160,462),(-124,498),(-132,512),(-168,496)]]                                    # Fun Park Hynčice
STROMU=90000                       # kolik stromů se vejde do scény
OHNISKA=[(1,250,-250,1.2,1,900),(.5,-1200,-300,1.2,1.3,900)]   # kde mají být stromy hustší: váha, x, z, protažení x, protažení z, poloměr
LISTNACE_DO=900                    # nad touto výškou už listnáče nejsou
KONTROLA=(-650,-1050,1800)          # výřez pro check.py: x, z levého horního rohu a šířka
