"""WGS84 → UTM 33N a místní soustava desky (metry, x = východ, z = jih, počátek = střed desky).
Středisko vybírá proměnná STREDISKO (destne, ricky, spindl…); jeho nastavení je v scripts/strediska/<středisko>.py."""
import importlib.util,math,os
SLUG=os.environ.get('STREDISKO','destne')
_s=importlib.util.spec_from_file_location('stredisko',os.path.join(os.path.dirname(os.path.abspath(__file__)),'strediska',SLUG+'.py')); M=importlib.util.module_from_spec(_s); _s.loader.exec_module(M)
A=6378137.0; F=1/298.257223563; K0=0.9996; E0=500000.0; LON0=math.radians(15)
E2=F*(2-F); EP2=E2/(1-E2)
def utm(lat,lon,lon0=LON0,k0=K0,e0=E0,n0=0.0):
    """příčné Mercatorovo zobrazení; výchozí je UTM 33N, polský systém PL-1992 (EPSG:2180) má jiná čtyři čísla"""
    p=math.radians(lat); l=math.radians(lon)-lon0
    n=A/math.sqrt(1-E2*math.sin(p)**2); t=math.tan(p)**2; c=EP2*math.cos(p)**2; a=l*math.cos(p)
    m=A*((1-E2/4-3*E2**2/64-5*E2**3/256)*p-(3*E2/8+3*E2**2/32+45*E2**3/1024)*math.sin(2*p)
        +(15*E2**2/256+45*E2**3/1024)*math.sin(4*p)-(35*E2**3/3072)*math.sin(6*p))
    x=k0*n*(a+(1-t+c)*a**3/6+(5-18*t+t*t+72*c-58*EP2)*a**5/120)+e0
    y=k0*(m+n*math.tan(p)*(a*a/2+(5-t+9*c+4*c*c)*a**4/24+(61-58*t+t*t+600*c-330*EP2)*a**6/720))+n0
    return x,y
SIZE=float(M.SIZE)
N=getattr(M,'RASTR',2048)   # body rastrů na hranu desky
CX,CY=utm(M.LAT,M.LON)
X0,Y0=CX-SIZE/2,CY-SIZE/2
def local(lat,lon):
    x,y=utm(lat,lon); return x-CX,-(y-CY)
def bbox():
    """výřez pro OpenStreetMap: ze souboru střediska, jinak deska s okrajem 300 m"""
    if getattr(M,'BBOX',None): return M.BBOX
    h=SIZE/2+300; dla=h/111200; dlo=h/(111320*math.cos(math.radians(M.LAT))); return M.LAT-dla,M.LON-dlo,M.LAT+dla,M.LON+dlo
