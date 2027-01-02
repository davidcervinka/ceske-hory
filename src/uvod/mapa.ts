/** Kam na obrázek Česka (scripts/cesko.py) patří střediska a názvy pohoří. Počítá se při sestavení, do prohlížeče jdou jen hotová procenta. */
import { utm } from '../../lib/geo.ts';
import type { Mountains } from '../strediska/typy.ts';

/** výřez obrázku v metrech UTM 33N: západ, jih, východ, sever; stejný jako VYREZ ve scripts/cesko.py */
export const VYREZ = [289000, 5375000, 782000, 5660000] as const;
/** místo na obrázku v procentech zleva a shora */
export function spot({ lat, lon }: { lat: number; lon: number }): { x: number; y: number } {
  const [e, n] = utm(lat, lon), [w, s, o, v] = VYREZ; return { x: ((e - w) / (o - w)) * 100, y: ((v - n) / (v - s)) * 100 };
}
/** Krátké jméno do mapy a kde stojí: [zleva, shora] v procentech obrázku na počítači a na telefonu, kde je písmo proti mapě větší. Názvy stojí mimo hory, ať nezakrývají tečky. */
export const LABELS: Record<Mountains, { short: string; wide: [number, number]; phone: [number, number] }> = {
  'Krušné hory': { short: 'Krušné hory', wide: [13, 11], phone: [14, 8] },
  'Jizerské hory a Ještěd': { short: 'Jizerky', wide: [43, -2], phone: [40, -7] },
  Krkonoše: { short: 'Krkonoše', wide: [58, 2], phone: [62, -2] },
  'Orlické hory': { short: 'Orlické hory', wide: [71, 20], phone: [82, 15] },
  'Jeseníky a Králický Sněžník': { short: 'Jeseníky', wide: [87, 32], phone: [88, 31] },
  Beskydy: { short: 'Beskydy', wide: [91, 78], phone: [87, 82] },
  Šumava: { short: 'Šumava', wide: [11, 86], phone: [11, 88] },
  'Střední Čechy': { short: 'Střední Čechy', wide: [36, 69], phone: [42, 73] },
};
