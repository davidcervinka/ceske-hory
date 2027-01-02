/** Odkud se bere obraz kamery. Obrázky stahuje náš server, videa si návštěvník pouští rovnou od toho, kdo je vysílá, a až když klepne. */
import { cached, getText } from '../cache.ts';
import type { CameraDef } from './typy.ts';

/** jeden obrázek na stálé adrese; náhled z něj zmenšíme sami */
export const still = (url: string): Partial<CameraDef> => ({ snapshot: () => url, allowed: true });
/** přehrávač, který areál vkládá na svůj web */
export const live = (player: string): Partial<CameraDef> => ({ allowed: true, player });
/** přenos na YouTube. Nový přenos dostane nové číslo, proto ho pokaždé čteme ze stránky areálu. */
export const tube = (page: string, find: RegExp): Partial<CameraDef> => ({
  allowed: true, youtube: async () => find.exec((await cached(`video:${page}`, 10 * 60_000, () => getText(page))).value)?.[1] ?? null,
});
