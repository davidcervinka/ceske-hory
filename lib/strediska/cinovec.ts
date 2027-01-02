/** Východní Krušné hory: jen běžecké stopy a měření. Areál tu stránka neukazuje žádný, den úpravy okruhů čte lib/kbstopa.ts. */
import { still } from './kamera.ts';
import type { Areal, CameraDef } from './typy.ts';
import { KBS } from '../kbstopa.ts';

const link = (id: string, name: string, place: string, pageUrl: string, x: Partial<CameraDef> = {}): CameraDef => ({ id, name, place, pageUrl, snapshot: null, allowed: false, ...x });
export const cinovec: Areal = {
  load: async () => ({ resort: { hoursDay: { from: '08:00', to: '16:00' }, hoursEvening: null, message: null, pistes: [], lifts: [], plan: [] }, sources: [] }),
  orp: '4213',   // Teplice: Cínovec, Nové Město, Moldava i Dlouhá Louka, ověřeno bodovým dotazem do RÚIAN. Fláje a Loučná už patří pod Litvínov (4206)
  // Přímo na desce ČHMÚ teplotu ani sníh automaticky neměří. Obě stanice stojí na stejném hřebeni jihozápadně od Flájí: Klíny asi 6 km, Nová Ves asi 13 km od hráze.
  stations: [
    { id: 'dole', name: 'Nová Ves v Horách', elevation: 725, wsi: '0-203-0-11432', rainWsi: '0-203-0-11432' },
    { id: 'snih', name: 'Klíny', elevation: 807, wsi: '0-203-0-11401020001', rainWsi: null },
  ],
  cameras: [link('dlouha-louka', 'Dlouhá Louka', 'u penzionu Rozcestí, web Krušnohorského klubu', `${KBS}web-kamera/`, still('http://www.penzionrozcesti.eu/files/cam/image.jpg')), link('loucna', 'Loučná', '956 m n. m., web Meteopressu', 'https://www.meteopress.cz/kamery/cam001089/')],
};
