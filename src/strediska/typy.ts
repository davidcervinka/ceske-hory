/** Nastavení jednoho střediska, společné pro web i server. Jen data, žádné výpočty a žádné importy z three ani node. */
import type { LevelId, WindLocal } from '../shared/types.ts';

export type Slug = 'destne' | 'ricky' | 'spindl' | 'jested' | 'jizerky' | 'rokytnice' | 'herlikovice' | 'klinovec' | 'dolni-morava' | 'pec' | 'kouty' | 'lipno' | 'praded' | 'plesivec' | 'cervenohorske-sedlo' | 'harrachov' | 'zadov' | 'bila' | 'karlov' | 'spicak' | 'paseky' | 'mala-upa' | 'benecko' | 'mlade-buky' | 'kuncice' | 'kamenec' | 'bublava' | 'bukova-hora' | 'knezicky-vrch' | 'zdobnice' | 'olesnice' | 'kralicak' | 'moninec' | 'hreben' | 'cinovec' | 'zieleniec';
/** záběr kamery: x, z = kam se díváme (m od středu desky), lift = výška cíle nad terénem, dist = odstup, az = odkud (0 = ze severu, kladně k východu), pitch = sklon ve stupních */
export interface Shot { x: number; z: number; lift: number; dist: number; az: number; pitch: number }

/** pohoří v pořadí, v jakém jdou v seznamu středisek */
export const MOUNTAINS = ['Orlické hory', 'Krkonoše', 'Jizerské hory a Ještěd', 'Krušné hory', 'Šumava', 'Jeseníky a Králický Sněžník', 'Beskydy', 'Střední Čechy'] as const;
export type Mountains = (typeof MOUNTAINS)[number];

export interface Stredisko {
  slug: Slug;
  /** adresa na webu, vždycky '/' a slug: '/destne', '/ricky'. Kořen webu je úvodní stránka s přehledem. */
  path: string;
  /** „Deštné“, „v Orlických horách“, „v Deštném“, „z Deštného“ */
  name: string; region: string; at: string; from: string;
  /** pod kterým nadpisem je v seznamu středisek */
  mountains: Mountains;
  /** jen běžecké stopy: areál se sjezdovkami a vleky tu není, stránka nemá vrstvu Sjezdovky a o provozu nemluví */
  trailsOnly?: true;
  /** areál je v Polsku: výškopis je tam od GUGiK a výstrahy ČHMÚ pro něj neplatí (lib/strediska: orp: null); O datech to řekne */
  polsko?: true;
  /** popis pro vyhledávače a náhledy odkazů, do 160 znaků */
  description: string;
  /** hlavní web areálu; news = stránka s aktuální zprávou */
  web: { name: string; host: string; url: string; news: string };
  /** střed a hrana desky v metrech; musí sedět se scripts/strediska/<slug>.py */
  center: { lat: number; lon: number }; size: number;
  /** místa předpovědi: vrchol = nejvyšší hora, nahore a dole = stanice hlavní lanovky; výšky z terénu ČÚZK */
  levels: Record<LevelId, { elevation: number; lat: number; lon: number }>;
  /** nejvyšší hora: „Velká Deštná“, „na Velké Deštné“ */
  summit: { name: string; at: string };
  /** běžná zimní pokrývka pro kreslení, když stanice mlčí */
  usualSnow: { elevation: number; cm: number }[];
  /** odkud vítr areálu nevadí a odkud je nejhorší; jen když to víme od místních */
  windLocal?: WindLocal;
  /** areál nevyrábí technický sníh; O datech pak netvrdí, že je ho na sjezdovkách „díky zasněžování“ víc */
  naturalSnow?: true;
  /** pohledy v horní liště v pořadí, první je výchozí; 'areal' a 'celek' jsou povinné */
  views: { id: string; name: string; shot: Shot }[];
  /** vrstva Běžky; null = středisko ji zatím nemá */
  nordic: {
    view: Shot; name: string;
    /** polohu roleb neznáme: trasy jsou z bezky.json a čerstvost ukazuje tenhle web; live = jeho zprávy o úpravě umíme číst (lib/uprava.ts) */
    report?: {
      name: string; url: string; live?: true;
      /** když o úpravě nepíše nikdo: věta místo „kdy tudy naposledy jela rolba, ukazují …“ */
      say?: string;
      /** když zpráva zná jen den úpravy u okruhů: kde ty okruhy jsou, „u Dlouhé Louky“ */
      where?: string;
      /** část mapy, o které zpráva nemluví: text je celá věta do titulku i panelu, odkaz vede tam, kde o úpravě píšou */
      rest?: { title: string; text: string; name: string; url: string };
    };
    /** jak se jmenuje místo horní teploty, když běžky nevedou po hřebeni */
    top?: string;
    tips?: { name: string; note: string; url: string }[];
    /** věta pod délkou celé sítě, když součet něco zkresluje */
    netNote?: string;
    /** místa, u kterých řekneme, kdy tam naposledy jela rolba; nejdůležitější první. at = „pod Homolí“. Tam, kde polohu roleb neznáme, jsou to výchozí místa a note říká, odkud se vyráží. */
    spots?: { name: string; at: string; x: number; z: number; note?: string }[];
  } | null;
  /** vrstva Skialp: čáry jsou ve skialp.json se stejnými id */
  tours?: {
    view: Shot; name: string;
    items: { id: string; name: string; via: string; warn?: string; url: string; gpx?: string }[];
    /** pravidla, která musí skialpinista znát, s odkazem na zdroj */
    rules: { text: string; url: string; label: string }[];
  };
  /** co ukazuje web areálu, do okna O datech */
  sourceNote: string;
  /** věta nad odkazy na kamery, když místo samo žádnou nemá */
  cameraNote?: string;
  /** odkud je krajina za hranicí, kam data ČÚZK nesahají; do okna O datech */
  abroad?: string;
}
