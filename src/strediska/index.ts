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
import { plesivec } from './plesivec.ts';
import { cervenohorskeSedlo } from './cervenohorske-sedlo.ts';
import { harrachov } from './harrachov.ts';
import { zadov } from './zadov.ts';
import { bila } from './bila.ts';
import { karlov } from './karlov.ts';
import { spicak } from './spicak.ts';
import { knezickyVrch } from './knezicky-vrch.ts';
import type { Slug, Stredisko } from './typy.ts';

export { MOUNTAINS } from './typy.ts';
export type { Mountains, Shot, Slug, Stredisko } from './typy.ts';
export const STREDISKA: Record<Slug, Stredisko> = { destne, ricky, spindl, pec, rokytnice, herlikovice, jested, jizerky, klinovec, lipno, 'dolni-morava': dolniMorava, kouty, praded, plesivec, 'cervenohorske-sedlo': cervenohorskeSedlo, harrachov, zadov, bila, karlov, spicak, 'knezicky-vrch': knezickyVrch };
export const isSlug = (s: string | null | undefined): s is Slug => !!s && Object.hasOwn(STREDISKA, s);
/** středisko podle adresy stránky; '/' a neznámé = Deštné */
export const byPath = (path: string): Stredisko => Object.values(STREDISKA).find((s) => s.path !== '/' && path.replace(/\/+$/, '') === s.path) ?? destne;
