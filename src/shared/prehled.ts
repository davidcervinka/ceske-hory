/** Co posílá /api/prehled: o každém středisku jen to, co potřebuje úvodní stránka. Podrobnosti si nechává /api/stav a /api/predpoved. */
import type { VerdictLevel } from '../logic/verdict.ts';
import type { Slug } from '../strediska/typy.ts';

/** jede = areál to hlásí nebo má v plánu, asi = plán nezveřejňuje a počítáme s tím, co jede dnes, nejede = hlásí mimo provoz, nevime = stav neznáme a nikdy ho nevydáváme za zavřeno */
export type Runs = 'jede' | 'asi' | 'nejede' | 'nevime';
export interface DayBrief {
  date: string; runs: Runs; level: VerdictLevel;
  /** stejná věta jako titulek na stránce střediska */
  title: string;
  /** „−3° až 0°, 4 cm nového sněhu, slabý vítr“ */
  brief: string | null;
  /** kolik sjezdovek ten den jede nebo má jet; null = nevíme */
  pistes: number | null;
  /** jemné pořadí počasí, vyšší je lepší */
  rank: number | null;
  /** „18:00–21:00“, když se ten den jezdí i večer */
  evening?: string;
  /** nárazy, při kterých lanovky stávají, nebo výstraha ČHMÚ */
  windy?: true;
}
export interface PlaceBrief {
  slug: Slug;
  /** kdy jsme naposledy načetli web areálu (u map jen pro běžky měření); null = teď to nejde */
  at: number | null;
  /** denní provoz „8:30–16:00“; null u map jen pro běžky */
  hours: string | null;
  /** všechny sjezdovky, které areál vypisuje */
  pistes: number;
  snow: {
    /** na otevřených sjezdovkách podle areálu, od–do v cm */
    pistes: [number, number] | null;
    /** v přírodě podle stanice, která je výškou nejblíž horní stanici lanovky */
    nature: { cm: number; elevation: number } | null;
  };
  /** teplota nahoře; at = čas měření, null = předpověď na teď */
  temp: { value: number; at: number | null } | null;
  /** dnešek a dny, na které sahá předpověď */
  days: DayBrief[];
  /** stejné doporučení jako na stránce střediska */
  best: { short: string; dates: string[] } | null;
  /** jen kde víme, kdy se upravovaly běžecké stopy; null = teď to nejde zjistit */
  trails?: { title: string; note: string | null; at: number; byDay?: true } | null;
}
export interface Overview {
  generatedAt: number;
  places: PlaceBrief[];
  /** střediska, která se nestihla načíst nebo spadla; stránka u nich napíše, že stav neznáme */
  missing: Slug[];
}
