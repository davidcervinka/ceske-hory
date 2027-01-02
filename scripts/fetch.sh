#!/bin/bash
# Stáhne vstupní data: DMR 5G + DMP 1G (ČÚZK) a OpenStreetMap, u střediska s POLSKO=True i výšky a ortofoto GUGiK. Běží paralelně.
# Použití: STREDISKO=ricky bash scripts/fetch.sh
set -e; export STREDISKO="${STREDISKO:-destne}"; mkdir -p "$(dirname "$0")/../data-raw/$STREDISKO"; cd "$(dirname "$0")/../data-raw/$STREDISKO"
read N X0 Y0 S LA0 LO0 LA1 LO1 < <(python3 -c "
import sys; sys.path.insert(0,'../../scripts'); import geo
print(geo.N,geo.X0,geo.Y0,geo.SIZE,*geo.bbox())")
B="https://ags.cuzk.gov.cz/arcgis2/rest/services"
H=$(python3 -c "print($S/2)")
for svc in dmr5g dmp1g; do for i in 0 1; do for j in 0 1; do
  BB=$(python3 -c "x=$X0+$i*$H;y=$Y0+$j*$H;print(f'{x},{y},{x+$H},{y+$H}')")
  [ -s $svc-$i$j.tif ] || curl -sf -m 55 -o $svc-$i$j.tif "$B/$svc/ImageServer/exportImage?bbox=$BB&bboxSR=32633&imageSR=32633&size=$((N/2)),$((N/2))&format=tiff&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image" &
done; done; done
[ -s osm.json ] || curl -sf -m 55 -A ceske-hory --data-urlencode "data=[out:json][timeout:50][bbox:$LA0,$LO0,$LA1,$LO1];(way[building];way[landuse=forest];way[natural=wood];relation[landuse=forest];relation[natural=wood];way[highway];way[waterway];way[natural=water];way[aerialway];way[\"piste:type\"];node[natural=peak];node[tourism];node[aerialway];node[man_made=tower];way[man_made=tower];node[place];node[amenity=parking];way[amenity=parking];);out tags geom;" https://overpass-api.de/api/interpreter -o osm.json &
[ -s osm-lesy.json ] || curl -sf -m 55 -A ceske-hory --data-urlencode "data=[out:json][timeout:50];(relation[landuse=forest]($LA0,$LO0,$LA1,$LO1);relation[natural=wood]($LA0,$LO0,$LA1,$LO1););out geom;" https://overpass-api.de/api/interpreter -o osm-lesy.json &
if python3 -c "
import sys; sys.path.insert(0,'../../scripts'); import geo
sys.exit(not getattr(geo.M,'RELACE',False))"; then [ -s osm-relace.json ] || curl -sf -m 55 -A ceske-hory --data-urlencode "data=[out:json][timeout:50][bbox:$LA0,$LO0,$LA1,$LO1];(relation[natural=water];relation[\"piste:type\"=nordic];);out geom;" https://overpass-api.de/api/interpreter -o osm-relace.json & fi
mkdir -p terrarium   # výplň mimo Česko, kde ČÚZK nemá data
for t in $(python3 -c "
import sys; sys.path.insert(0,'../../scripts'); import geo
print(*(f'{x}/{y}' for x in geo.M.TERRARIUM[0] for y in geo.M.TERRARIUM[1]) if geo.M.TERRARIUM else [])"); do f=terrarium/14-${t/\//-}.png; [ -s $f ] || curl -sf -m 20 -o $f https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/$t.png & done
[ -s orto-cela.jpg ] || curl -sf -m 55 -o orto-cela.jpg "https://ags.cuzk.gov.cz/arcgis1/rest/services/ORTOFOTO/MapServer/export?bbox=$X0,$Y0,$(python3 -c "print(f'{$X0+$S},{$Y0+$S}')")&bboxSR=32633&imageSR=32633&size=$N,$N&format=jpg&f=image" &
python3 -c "
import sys; sys.path.insert(0,'../../scripts'); import geo
for f,u in getattr(geo.M,'STRANKY',{}).items(): print(f,u)" | while read f u; do [ -s "$f" ] || curl -sfL -m 20 -A 'Mozilla/5.0 (compatible; ceske-hory/1.0)' -o "$f" "$u"; done
wait; python3 ../../scripts/gugik.py; ls -la
