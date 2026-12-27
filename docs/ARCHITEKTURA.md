# Architektura

Jak je stránka postavená a jaké formáty si její části předávají. Typy jsou v `src/shared/types.ts`, tam je i přesná podoba každé odpovědi.

## Zásady
- Nic se nevymýšlí. Každé číslo má zdroj a čas. Co chybí, je „bez dat“, ne odhad vydávaný za měření. Měřeno / předpověď je vždy odlišené.
- Ilustrativní věci (počet stromů, lyžaři, obláčky, převýšení ×1,6) přizná panel „O datech“.
- Když jeden zdroj spadne, zbytek stránky žije.
- Celé UI česky, přirozeně, s diakritikou, formáty cs-CZ (−2,5 °C, 27 cm, 13:00). Pozor na skloňování: „1 sjezdovka, 2 sjezdovky, 5 sjezdovek“.
- Funguje na telefonu (360 px) i na velkém monitoru. Klávesnice, focus, prefers-reduced-motion.

## Vzhled: plakát z lyžáku
Plochý tisk jako československý lyžařský plakát ze 70. let, ale s živou 3D horou. Obloha je pozadí celé stránky: hladký přechod podle skutečné polohy slunce, slunce jako čistý plochý kotouč. Text leží přímo na obloze, ne v kartách. Dole jediná bílá plocha (časová osa) přes celou šířku jako závěj.
- Písmo: nadpisy a čísla **Anybody** (variable, wdth ~115–130, wght 750–850), text **Instrument Sans**. Obojí self-hosted z @fontsource-variable.
- Barvy: inkoust #17233A, sníh #FFFFFF, linky #DCE3EC, druhotný text #52617A; červená #E4312B jen pro „teď“ a zavřeno; sníh = modrá #2F6FED, déšť = malinová #D43D78; slunce #FFC83D. Obtížnost: modrá #2563D9, červená #DE2F2A, černá #15181F, dětská #1E9E62.
- Zakázáno: skleněné karty, neon na tmavé, fialové přechody, verzálkové nadpisky s prostrkáním, emoji, barevné proužky na kartách.

## Souřadnice
Deska 5120 × 5120 m, střed 50.3080 N 16.3715 E, UTM 33N (scripts/geo.py). Lokální metry: **x = východ, z = jih**, počátek = střed. y = (výška − hMin) × 1,6. Sjezdovky padají na SEVER, výchozí kamera se tedy dívá ze severu na jih (svah čelem k nám).

## public/data (vyrábí scripts/)
- teren.json: TerrainMeta. vyska.bin: Uint16 LE, n×n (n = 641, krok 8 m), řádky od severu k jihu, sloupce od západu k východu; výška = hMin + v/65535·(hMax−hMin).
- maska1.webp 2048²: R upravená sjezdovka, G hustota lesa (měkká), B světelné kaluže lamp. maska2.webp 2048²: R silnice a cesty, G voda, B otevřenost oblohy (AO, 255 = volno). Levý horní roh = SZ. Bez alfy.
- stromy.bin: záznam 6 B: u16 x, u16 z (0–65535 přes desku), u8 výška po 0,2 m, u8 druh (0 jehličnan, 1 listnáč). Náhodné pořadí, takže libovolný prefix je rovnoměrný vzorek; hustší kolem areálu. Do 90 000.
- budovy.json: pole [x, z, šířka, hloubka, úhel rad kolem y, výška okapu m, typ] (0 dům, 1 stanice/areál, 2 velká plochá střecha).
- sit.json: Network. Id sjezdovek a vleků = klíče z destne.cz/mapa ('sjezdovka:1', 'vlek:11'). Šerlišský mlýn: 'serlich:sjezdovka', 'serlich:vlek'; kamera 'serlich'. Čáry vleků zdola nahoru, sjezdovek shora dolů.
- bezky.json: { tracks: [{ name, difficulty, grooming, line: XZ[] }] } z OpenStreetMap. Stránka ho zatím nepoužívá, stopy bere živě z bezkyorlickehory.cz (`lib/bezky.ts`).

## API
Každý soubor v `lib/api/` exportuje `GET(request: Request): Promise<Response>`. Ve vývoji ho obslouží Vite, v provozu `server.ts`, na Vercelu jedna společná funkce `lib/vercel.ts`.
- /api/stav → Status (cache 5 min) · /api/predpoved → Forecast (15 min) · /api/kamery → CameraInfo[] · /api/kamera?id=0&w=640 → JPEG (cache 25 s, hlavička X-Snapshot-At) · /api/bezky → Nordic (1 min) · /api/rolby → Groomer[] (15 s) · /api/og → JPEG 1200×630 pro náhledy odkazu.
- Podpora stale-while-revalidate: při chybě zdroje vrátit poslední dobrá data a ok:false se stářím.

## Scéna
Vstup je `src/scene/index.ts`: `createScene(canvas)` vrací `SceneApi`. Scéna nic nestahuje z API, jen kreslí stav, který dostane přes `setState` a `setNordic`. Samostatně se dá zkoušet na `scena.html`. Na pomalém zařízení si sama ubere rozlišení a pak stromy.

## Pozor na
- Open-Meteo dává srážky a nárazy za **předchozí** hodinu, `lib/predpoved.ts` je posouvá.
- suncalc 2.x vrací stupně a azimut od severu, i když jeho typy tvrdí něco jiného.
- Počty sjezdovek a vleků odpovídají webu areálu, tedy včetně dětského hřiště KIDDO.
- Pozadí náhledu odkazu (`public/og/`) vyrobí `node scripts/og-sceny.mjs` proti běžícímu `pnpm dev`.
