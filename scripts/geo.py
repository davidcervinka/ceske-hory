"""WGS84 -> UTM 33N and the slab's local frame (metres, x = east, z = south, origin = slab centre)."""
import math
A=6378137.0; F=1/298.257223563; K0=0.9996; E0=500000.0; LON0=math.radians(15)
E2=F*(2-F); EP2=E2/(1-E2)
def utm(lat,lon):
    p=math.radians(lat); l=math.radians(lon)-LON0
    n=A/math.sqrt(1-E2*math.sin(p)**2); t=math.tan(p)**2; c=EP2*math.cos(p)**2; a=l*math.cos(p)
    m=A*((1-E2/4-3*E2**2/64-5*E2**3/256)*p-(3*E2/8+3*E2**2/32+45*E2**3/1024)*math.sin(2*p)
        +(15*E2**2/256+45*E2**3/1024)*math.sin(4*p)-(35*E2**3/3072)*math.sin(6*p))
    x=K0*n*(a+(1-t+c)*a**3/6+(5-18*t+t*t+72*c-58*EP2)*a**5/120)+E0
    y=K0*(m+n*math.tan(p)*(a*a/2+(5-t+9*c+4*c*c)*a**4/24+(61-58*t+t*t+600*c-330*EP2)*a**6/720))
    return x,y
SIZE=5120.0                       # slab edge in metres
CX,CY=utm(50.3080,16.3715)        # slab centre
X0,Y0=CX-SIZE/2,CY-SIZE/2
def local(lat,lon):
    x,y=utm(lat,lon); return x-CX,-(y-CY)
