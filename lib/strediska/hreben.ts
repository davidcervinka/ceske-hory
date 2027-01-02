/** Hřeben Orlických hor: jen běžecké stopy (lib/bezky.ts) a měření. Areál tu žádný není, proto nemá ani co hlásit. */
import { still } from './kamera.ts';
import type { Areal, CameraDef } from './typy.ts';
import { SERLICH } from '../serlich.ts';
import { DESTNE } from '../destne.ts';

const near = (id: string, name: string, place: string, pageUrl: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl, snapshot: null, allowed: false, ...x });
export const hreben: Areal = {
  load: async () => ({ resort: { hoursDay: { from: '08:00', to: '16:00' }, hoursEvening: null, message: null, pistes: [], lifts: [], plan: [] }, sources: [] }),
  orp: '5213',   // Rychnov nad Kněžnou: Jelenka i Homole, ověřeno bodovým dotazem do ČÚZK; Velká Deštná už patří pod Dobrušku
  stations: [
    { id: 'vrchol', name: 'Velká Deštná', elevation: 1105, wsi: '0-203-0-10201053001', rainWsi: null },
    { id: 'dole', name: 'Luisino údolí', elevation: 875, wsi: '0-203-0-10201037002', rainWsi: '0-203-0-10201037001' },
  ],
  // přímo na hřebeni žádnou veřejnou kameru neznáme, tyhle dvě jsou nejblíž
  cameras: [near('serlich', 'Šerlišský mlýn', 'pod Šerlichem, asi 865 m', `${SERLICH}/webkamera/`, still(`${SERLICH}/kamery/webkamera1/latest.jpg`)), near('kikirikiii', 'Kikirikiii, horní stanice', 'nad Deštným, 872 m', `${DESTNE}/webcams?webcamid=1`, { snapshot: (w) => `${DESTNE}/webcams/img/1?width=${w}`, allowed: true })],
};
