/** Sdílený kontrakt mezi serverem, scénou a UI. Mění ho jen integrátor. Větry v km/h, výšky v m n. m., čas v ms (epoch), pokud není uvedeno jinak. */

/** areal = web střediska, serlich = menší soused Deštného */
export type SourceId = 'areal' | 'serlich' | 'chmu' | 'openmeteo' | 'horska' | 'vystrahy';
/** co zrovna ukazuje mapa */
export type Layer = 'sjezdovky' | 'bezky' | 'skialp';
export interface SourceInfo {
  id: SourceId; name: string; url: string;
  ok: boolean;
  /** kdy jsme zdroj naposledy úspěšně stáhli */
  fetchedAt: number | null;
  /** ke kterému okamžiku se data vztahují (čas měření, čas běhu modelu…) */
  dataAt: number | null;
  error?: string;
}

/** 'snih' = další stanice v okolí, ze kterých bereme jen výšku sněhu pro mapu; může jich být víc */
export type StationId = 'vrchol' | 'stred' | 'dole' | 'snih';
export interface StationReading {
  id: StationId; name: string; elevation: number;
  /** kdo měří: ČHMÚ, nebo vlastní čidlo areálu */
  owner?: 'chmu' | 'areal';
  /** čas posledního měření teploty / sněhu; když chybí, je null a hodnoty taky */
  at: number | null;
  temp: number | null; snowCm: number | null; humidity: number | null;
  windKmh: number | null; gustKmh: number | null; windDir: number | null;
  /** změna výšky sněhu za posledních 24 h v cm */
  snowChange24h: number | null;
  /** srážky za poslední hodinu v mm, jen kde se měří */
  precip1h: number | null;
  /** hodinové body za posledních ~36 h, od nejstaršího */
  history: { t: number; temp: number | null; snowCm: number | null }[];
}

/** vlastní provozní doba části střediska, když se liší od ostatních; evening null = večer tahle část nejezdí */
export interface OwnHours { day: Hours; evening: Hours | null }
export type Difficulty = 'modra' | 'cervena' | 'cerna' | 'detska';
export interface PisteInfo {
  /** 'sjezdovka:…' */
  id: string; code: string; name: string; difficulty: Difficulty; lengthM: number | null; lit: boolean; open: boolean | null;
  /** výška sněhu na trati podle areálu v cm, když ji zveřejňuje */
  snowCm?: number | null;
  /** druh sněhu podle areálu, česky a krátce („technický sníh“) */
  snowType?: string | null;
  /** část velkého střediska („Svatý Petr“); v panelu podle ní dělíme seznam */
  area?: string;
  hours?: OwnHours;
}
export interface LiftInfo {
  /** 'vlek:…', i pro lanovky */
  id: string; code: string; name: string; lengthM: number | null; perHour: number | null; seats: number | null; open: boolean | null; area?: string;
  /** jezdí i na večerní lyžování; potřeba jen tam, kde areál nezveřejňuje plán */
  lit?: boolean;
  hours?: OwnHours;
}
export interface DayPlan { date: string; day: string[]; evening: string[] }
export interface Hours { from: string; to: string }

export interface Status {
  generatedAt: number;
  resort: {
    hoursDay: Hours; hoursEvening: Hours | null;
    /** dny, na které areál večerní lyžování vypsal (RRRR-MM-DD), když plán nezveřejňuje; bez nich počítáme s každým večerem */
    eveningDays?: string[];
    /** nejbližší dny (RRRR-MM-DD), na které areál večerní lyžování vyloučil, i když jinak večer jezdí (Silvestr); bez plánu bychom je hádali podle dneška */
    eveningOff?: string[];
    /** večer v ostatní dny, když má ten dnešní výjimečné hodiny (na Silvestra do 22:00); hoursEvening pak platí jen dnes */
    eveningUsual?: Hours;
    /** dnešní zpráva z webu areálu, zkrácená na první věty */
    message: string | null;
    /** zprávu jsme složili z údajů na webu my, takže nepatří do uvozovek */
    summed?: true;
    pistes: PisteInfo[]; lifts: LiftInfo[];
    /** plán provozu po dnech, klíče jako 'sjezdovka:1', 'vlek:11'; prázdný, když areál plán dopředu nezveřejňuje */
    plan: DayPlan[];
    /**
     * Co dnes jede, z webu areálu nevíme: buď to tam není (Kraličák), nebo web neodpovídá (doplní lib/stav.ts). Bez téhle značky by si appka samé „nevíme“ vyložila tak, že se nejezdí.
     * why = proč, celá věta pro lidi; more = co s tím, končí odkazem link.
     */
    unknown?: { why: string; more: string; link: { name: string; url: string }; /** areál hlásí provoz jako celek, jen nepíše, které sjezdovky a vleky jedou (Olešnice); platí pro dnešek */ running?: true };
    /** poslední den sezony (RRRR-MM-DD), když ho areál uvádí */
    seasonEnd?: string | null;
  };
  /** jen Deštné */
  serlich: { open: boolean | null; hours: Hours | null; liftsText: string | null; groomingText: string | null } | null;
  stations: StationReading[];
  /** co je teď vidět na kamerách; chybí v noci a když kamery mlčí */
  fog?: CameraFog | null;
  /** lavinová předpověď, jen v horách, kde ji Horská služba vydává; null = teď ji nemáme nebo je stará */
  avalanche?: Avalanche | null;
  /** platné a ohlášené výstrahy ČHMÚ před větrem pro tohle místo */
  wind?: WindWarning[];
  /** zkušenost místních, odkud vítr areálu nevadí a odkud je nejhorší; kde ji neznáme, chybí */
  windLocal?: WindLocal;
  sources: SourceInfo[];
}
/** výseč směrů, odkud vítr vane, ve stupních po směru hodinových ručiček; say = celá věta do důvodů dne */
export interface WindSector { from: number; to: number; say: string }
export interface WindLocal { calm: WindSector; worst?: WindSector }
export interface WindWarning {
  from: number;
  /** null = platí do odvolání */
  to: number | null;
  /** nejvyšší nárazy z textu výstrahy, když je uvádí */
  gustKmh: number | null;
  /** jen předběžné varování (výhled jevů) */
  outlook: boolean;
}
export interface Avalanche {
  level: 1 | 2 | 3 | 4 | 5; name: string;
  /** během dne nebo podle výšky se stupeň liší; level je ten vyšší */
  varies: boolean;
  issuedAt: number;
  /** „Mokrý sníh nad 1200 m n. m.“, „Navátý sníh“ */
  problems: string[];
  url: string;
}
/** seřazeno podle výšky kamery (m n. m.) */
export interface CameraFog { at: number; seen: { id: string; elevation: number; foggy: boolean }[] }

export type PrecipKind = 'snih' | 'dest' | 'smisene';
export interface HourPoint {
  t: number;
  temp: number;
  /** celkové srážky mm/h (vodní ekvivalent) */
  precip: number;
  kind: PrecipKind | null;
  /** nový sníh cm/h a déšť mm/h v této výšce (dopočteno z precip a vlhkého teploměru) */
  snowCm: number; rainMm: number;
  wind: number; gust: number; dir: number;
  humidity: number;
  cloud: number; cloudLow: number;           // 0..100
  visibility: number | null;                 // m
  code: number;                              // WMO
}
export type LevelId = 'vrchol' | 'nahore' | 'dole';
export interface Forecast {
  generatedAt: number;
  model: string;
  /** vrchol = nejvyšší hora, nahore = horní stanice hlavní lanovky, dole = dolní stanice; místa určuje src/strediska */
  levels: Record<LevelId, { elevation: number; hours: HourPoint[] }>;
  days: { date: string; sunrise: number; sunset: number }[];
  source: SourceInfo;
}

export interface CameraInfo {
  id: string; name: string; place: string; youtube: string | null; pageUrl: string;
  /** smíme ukázat snímek přímo u nás? */
  image: boolean;
  /** živé video, které se pustí u nás na klepnutí: adresa do rámu, .mp4, nebo .m3u8. Bez snímku, přehrávače i YouTube zbývá jen odkaz. */
  player?: string | null;
  /** poznáváme z ní mlhu na sjezdovkách? */
  fog?: boolean;
}

/* ---------- statická data upečená skripty (public/data) ---------- */
export type XZ = [number, number];
export interface TerrainMeta { size: number; n: number; hMin: number; hMax: number; center: { lat: number; lon: number }; trees: number }
export interface NetPiste { id: string; code: string; name: string; difficulty: Difficulty; lines: XZ[][]; label: XZ }
export interface NetLift { id: string; code: string; name: string; kind: 'sedacka6' | 'sedacka4' | 'sedacka2' | 'kotva' | 'poma' | 'pas'; line: XZ[]; pylons: XZ[] }
export interface NetCamera { id: string; name: string; at: XZ }
export interface NetLamp { at: XZ; lights: string[] }
export interface NetPlace { name: string; kind: 'vrchol' | 'obec' | 'stanice' | 'sluzba'; at: XZ; elevation: number; station?: StationId }
export interface Network { pistes: NetPiste[]; lifts: NetLift[]; cameras: NetCamera[]; lamps: NetLamp[]; places: NetPlace[] }

/* ---------- scéna ---------- */
export interface SceneState {
  time: number;
  precip: number;                 // mm/h
  /** nad touto výškou (m n. m.) padá sníh, pod ní déšť; -Infinity = všude sníh, +Infinity = všude déšť */
  snowLine: number;
  windKmh: number; gustKmh: number; windDir: number;   // směr odkud, stupně
  cloud: number; cloudLow: number;                     // 0..1
  visibility: number | null;                           // m
  /** mlha od výšky base (m n. m.) nahoru, density 0..1 */
  fog: { base: number; density: number };
  snowDepth: { elevation: number; cm: number }[];      // seřazeno vzestupně podle výšky
  freshSnowCm: number;                                 // posledních 24 h nahoře, pro ojínění stromů
  open: Record<string, boolean>;                       // sjezdovky i vleky podle id v daném čase
  running: boolean;                                    // jsme v provozní době → lanovky jedou
  evening: boolean;                                    // svítí lampy
}
/** 'areal' a 'celek' má každé středisko, 'hreben' je výchozí pohled běžek; další podle src/strediska */
export type ViewId = string;
export interface Projected { x: number; y: number; visible: boolean; distance: number }
export interface SceneApi {
  ready: Promise<void>;
  /** 0..1 průběh načítání */
  onProgress(cb: (p: number) => void): void;
  setState(s: SceneState): void;
  setView(v: ViewId, animate?: boolean): void;
  /** plynulý posun z klávesnice: x doprava, y dopředu, zoom blíž; každé −1..1, nuly zastaví */
  drive(x: number, y: number, zoom: number): void;
  /** přiblíží na sjezdovku, vlek, kameru ('kamera:0') nebo místo ('misto:x,z') */
  focus(id: string): void;
  highlight(id: string | null): void;
  /** kolik px okrajů zakrývá UI; scéna podle toho posune střed záběru */
  setPadding(p: { top: number; right: number; bottom: number; left: number }): void;
  /** souřadnice v CSS px; liftM = metry nad terénem */
  project(at: XZ, liftM?: number): Projected;
  onFrame(cb: () => void): () => void;
  /** klik do 3D na sjezdovku/vlek; null = klik mimo */
  onPick(cb: (id: string | null) => void): void;
  /** 'light' = nahoře je světlá obloha, text má být tmavý */
  tone(): 'light' | 'dark';
  onTone(cb: (t: 'light' | 'dark') => void): void;
  /** kompaktní kód kamery do odkazu, a zpět */
  getCamera(): string; setCamera(code: string): void;
  /** běžecké stopy a rolby; null = vrstva bez dat */
  setNordic(data: Nordic | null): void;
  /** zapnutá vrstva Běžky zvýrazní stopy a rolby a ztlumí sjezdovky */
  setLayer(layer: Layer): void;
  /** vyrenderuje čistou scénu bez UI */
  capture(width: number, height: number): Promise<HTMLCanvasElement>;
  dispose(): void;
}

/* ---------- běžky (etapa 2) ---------- */
export interface NordicSection {
  /** u stop číslo úseku, u skialpové trasy její id („skialp:2“) */
  id: number | string; area: string; closed: boolean;
  /** medián posledních průjezdů rolby po úseku */
  groomedAt: number | null;
  lengthKm: number;
  /** jen část uvnitř desky: [x, z, poslední průjezd v minutách od epochy nebo 0] */
  line: [number, number, number][];
  /** trasa bez živých dat: jen druh, podle něj se kreslí */
  kind?: TrailKind;
}
/** upravovaná a neupravovaná běžecká trasa, skialpová trasa (vybraná / ostatní, když je jedna vybraná) */
export type TrailKind = 'trasa' | 'volna' | 'skialp' | 'skialp-bok';
/** public/data/<slug>/bezky.json */
export interface TrackFile { tracks: { name: string | null; difficulty: string | null; grooming: string | null; line: XZ[] }[] }
/** public/data/<slug>/skialp.json; délka a převýšení celé trasy, čáry jen uvnitř desky */
export interface TourLine { id: string; code: string; lengthKm: number; upM: number; topM: number; whole: boolean; lines: XZ[][]; label: XZ }
export interface Groomer { id: string; name: string; kind: 'rolba' | 'skutr' | 'ctyrkolka'; at: XZ | null; heading: number; seenAt: number; active: boolean }
export interface NordicNews { id: string; text: string; at: number; source: 'bezkyorlickehory.cz' | 'Facebook'; url: string }
/** zpráva provozovatele o úpravě stop: odkud, kudy a kdy; polohu roleb neznáme */
export interface GroomReport {
  title: string; url: string; at: number;
  /** nástupní místa, ze kterých je upraveno; prázdné = zpráva je nevypisuje */
  from: string[]; routes: { name: string; via: string; at?: number; km?: number }[];
  /** upozornění, třeba na vytátá místa */
  notes: string[];
  older: { title: string; url: string; at: number }[];
  /** zpráva zná jen den úpravy, u každého okruhu zvlášť (routes[].at); hodinu pak nikde nepíšeme */
  byDay?: true;
  /** co provozovatel k danému dni uvádí o stavu tratí */
  state?: { at: number; snow: string | null; note: string | null };
  /** den, kdy provozovatel napsal vzkaz v title */
  said?: number;
}
export interface Nordic {
  generatedAt: number;
  sections: NordicSection[];
  /** celá síť včetně úseků mimo desku */
  summary: { totalKm: number; km24h: number; km72h: number; lastGroomedAt: number | null };
  groomers: Groomer[];
  news: NordicNews[];
  report?: GroomReport | null;
  sources: { id: 'bezky' | 'facebook' | 'uprava'; name: string; url: string; ok: boolean; fetchedAt: number | null; dataAt: number | null; error?: string }[];
}
