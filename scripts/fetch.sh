#!/bin/bash
# Stáhne vstupní data: DMR 5G + DMP 1G (ČÚZK) a OpenStreetMap. Běží paralelně.
set -e; cd "$(dirname "$0")/../data-raw"
read X0 Y0 S LA0 LO0 LA1 LO1 < <(python3 -c "
import sys; sys.path.insert(0,'../scripts'); import geo
print(geo.X0,geo.Y0,geo.SIZE,50.281,16.332,50.335,16.411)")
B="https://ags.cuzk.gov.cz/arcgis2/rest/services"
H=$(python3 -c "print($S/2)")
for svc in dmr5g dmp1g; do for i in 0 1; do for j in 0 1; do
  BB=$(python3 -c "x=$X0+$i*$H;y=$Y0+$j*$H;print(f'{x},{y},{x+$H},{y+$H}')")
  [ -s $svc-$i$j.tif ] || curl -sf -m 55 -o $svc-$i$j.tif "$B/$svc/ImageServer/exportImage?bbox=$BB&bboxSR=32633&imageSR=32633&size=1024,1024&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image" &
done; done; done
[ -s osm.json ] || curl -sf -m 55 -A destne-zive --data-urlencode "data=[out:json][timeout:50][bbox:$LA0,$LO0,$LA1,$LO1];(way[building];way[landuse=forest];way[natural=wood];relation[landuse=forest];relation[natural=wood];way[highway];way[waterway];way[natural=water];way[aerialway];way[\"piste:type\"];node[natural=peak];node[tourism];node[aerialway];node[man_made=tower];way[man_made=tower];node[place];node[amenity=parking];way[amenity=parking];);out tags geom;" https://overpass-api.de/api/interpreter -o osm.json &
[ -s osm-lesy.json ] || curl -sf -m 55 -A destne-zive --data-urlencode "data=[out:json][timeout:50];(relation[landuse=forest]($LA0,$LO0,$LA1,$LO1);relation[natural=wood]($LA0,$LO0,$LA1,$LO1););out geom;" https://overpass-api.de/api/interpreter -o osm-lesy.json &
mkdir -p terrarium   # výplň polského rohu, kde ČÚZK nemá data
for x in 8936 8937 8938; do for y in 5532 5533 5534 5535; do [ -s terrarium/14-$x-$y.png ] || curl -sf -m 20 -o terrarium/14-$x-$y.png https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/$x/$y.png & done; done
[ -s orto-cela.jpg ] || curl -sf -m 55 -o orto-cela.jpg "https://ags.cuzk.gov.cz/arcgis1/rest/services/ORTOFOTO/MapServer/export?bbox=$X0,$Y0,$(python3 -c "print(f'{$X0+$S},{$Y0+$S}')")&bboxSR=32633&imageSR=32633&size=2048,2048&format=jpg&f=image" &
[ -s mapa.html ] || curl -sfL -m 20 -A Mozilla/5.0 -o mapa.html https://destne.cz/mapa &
wait; ls -la
