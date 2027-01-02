/** Co musí umět serverová část střediska. Každé je v lib/strediska/<slug>.ts; společné věci (ČHMÚ, předpověď, mezipaměť) jsou mimo. */
import type { SourceInfo, StationId, StationReading, Status } from '../../src/shared/types.ts';

/** Automatická stanice ČHMÚ (opendata.chmi.cz, soubory 10m). rainWsi = odkud brát srážky, když je stanice sama neměří. */
export interface StationDef { id: StationId; name: string; elevation: number; wsi: string; rainWsi: string | null }

export interface CameraDef {
  id: string; name: string; place: string;
  /** stránka, kam vede odkaz „Zdroj“ */
  pageUrl: string;
  /** adresa snímku JPEG; width je 400 (náhled) nebo 1920 (velký). null = snímek neumíme získat */
  snapshot: ((width: number) => string) | null;
  /** máme od areálu svolení ukazovat snímky u nás? Bez něj web ukáže jen odkaz a snímek se vůbec nestahuje. */
  allowed: boolean;
  /** výška kamery v m n. m., když podle ní poznáváme mlhu na sjezdovkách; bez ní se na mlhu neptáme */
  fogAt?: number;
  /** id živého přenosu na YouTube, když ho areál má */
  youtube?: () => Promise<string | null>;
}

export interface ResortData {
  resort: Status['resort'];
  /** hlavní zdroj s id 'areal', případně další */
  sources: SourceInfo[];
  serlich?: Status['serlich'];
  /** vlastní měření areálu (owner: 'areal'); doplní místa, která nepokrývá ČHMÚ */
  stations?: StationReading[];
}
export interface Areal {
  /** Nikdy nevyhodí chybu: když web areálu neodpovídá, vrátí známý seznam s open: null a zdroj s ok: false. */
  load(now: number): Promise<ResortData>;
  stations: StationDef[];
  /** číslo obce s rozšířenou působností (číselník ČSÚ CISORP), podle něj platí výstrahy ČHMÚ; null = mimo Česko, kde žádné nevydává */
  orp: string | null;
  cameras: CameraDef[];
  /** stránka Horské služby s lavinovou předpovědí pro tohle pohoří */
  avalanche?: string;
}
