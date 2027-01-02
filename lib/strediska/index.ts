import type { Slug } from '../../src/strediska/typy.ts';
import { isSlug } from '../../src/strediska/index.ts';
import { destne } from './destne.ts';
import { dolniMorava } from './dolni-morava.ts';
import { jested } from './jested.ts';
import { jizerky } from './jizerky.ts';
import { klinovec } from './klinovec.ts';
import { pec } from './pec.ts';
import { kouty } from './kouty.ts';
import { lipno } from './lipno.ts';
import { ricky } from './ricky.ts';
import { rokytnice } from './rokytnice.ts';
import { spindl } from './spindl.ts';
import { herlikovice } from './herlikovice.ts';
import { praded } from './praded.ts';
import { cervenohorskeSedlo } from './cervenohorske-sedlo.ts';
import { harrachov } from './harrachov.ts';
import { zadov } from './zadov.ts';
import { bila } from './bila.ts';
import { karlov } from './karlov.ts';
import { spicak } from './spicak.ts';
import { paseky } from './paseky.ts';
import { benecko } from './benecko.ts';
import { kamenec } from './kamenec.ts';
import { bublava } from './bublava.ts';
import { bukovaHora } from './bukova-hora.ts';
import type { Areal } from './typy.ts';
import { plesivec } from './plesivec.ts';
import { malaUpa } from './mala-upa.ts';
import { mladeBuky } from './mlade-buky.ts';
import { kuncice } from './kuncice.ts';
import { knezickyVrch } from './knezicky-vrch.ts';
import { zdobnice } from './zdobnice.ts';
import { zieleniec } from './zieleniec.ts';
import { kralicak } from './kralicak.ts';
import { moninec } from './moninec.ts';
import { olesnice } from './olesnice.ts';
import { hreben } from './hreben.ts';
import { cinovec } from './cinovec.ts';

export const AREALY: Record<Slug, Areal> = { destne, hreben, ricky, spindl, jested, jizerky, rokytnice, herlikovice, klinovec, cinovec, 'dolni-morava': dolniMorava, pec, kouty, lipno, praded, plesivec, 'cervenohorske-sedlo': cervenohorskeSedlo, harrachov, zadov, bila, karlov, spicak, paseky, 'mala-upa': malaUpa, benecko, 'mlade-buky': mladeBuky, kuncice, kamenec, bublava, 'bukova-hora': bukovaHora, 'knezicky-vrch': knezickyVrch, zdobnice, olesnice, zieleniec, kralicak, moninec };
/** středisko z adresy /api/…?misto=ricky; bez parametru Deštné, neznámé = null */
export function slugOf(request: Request): Slug | null {
  const q = new URL(request.url).searchParams.get('misto');
  return q === null ? 'destne' : isSlug(q) ? q : null;
}
