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

## Úvodní stránka
`/` je přehled všech středisek, každé středisko má vlastní adresu `/<slug>`. Jsou to dvě šablony: `uvod.html` a `index.html` (stránka střediska, v sestavení z ní vznikne `<slug>/index.html`; plugin `strediska` ve `vite.config.ts`).
- Seznam, tečky v mapě a všechny počty vypíše do HTML při sestavení `src/uvod/html.ts` podle `src/strediska/`. Stránka tak dává smysl ještě před živými daty a nové středisko se v ní objeví samo. `src/uvod/main.ts` ji jen plní, řadí a filtruje; nesmí si natáhnout Three.js ani nastavení středisek.
- Data dává `/api/prehled` (`lib/prehled.ts`): z běžných čteček složí o každém středisku krátký výtah (`src/logic/prehled.ts`). Hodnocení a věty jsou stejné jako na stránce střediska. Co se nenačte do 16 s, je v `missing` a stránka napíše, že stav neznáme. Všechno dohromady trvá napoprvé 8 až 15 s, CDN proto odpověď drží deset minut a den starou podává, než se složí nová. Stránka odpověď z jiného dne nevydává za dnešek a doptá se. Během prvního skládání bere průběžný stav z `?cast=1`.
- Předpovědi si přehled na Vercelu bere z naší `/api/predpoved` v CDN, ne přímo z Open-Meteo, aby studený start nesahal na denní limit.
- Pořadí: nejdřív kde se jezdí, pak kde to nevíme, nakonec co stojí. Uvnitř rozhoduje hodnocení dne, pak počasí a počet sjezdovek dohromady (`compare`).
- Mapa je stínovaný reliéf z DMR 5G (`python3 scripts/cesko.py`), stejný skript kreslí i pozadí sdíleného obrázku `/api/og?stranka=uvod`. Výřez musí sedět s `VYREZ` v `src/uvod/mapa.ts`.
- Do ledna 2027 bylo na `/` Deštné a `/destne` na něj přesměrovávalo. Odkaz na kořen s parametrem `vrstva`, `den`, `h` nebo `kamera` proto skript v hlavičce `uvod.html` pošle na `/destne`. Server sám z `/` na `/destne` nikdy nepřesměrovává: kdo by měl v prohlížeči uložené staré přesměrování, točil by se dokola. `/api/…` bez `misto` dál znamená Deštné.

## Souřadnice
Deska 5120 × 5120 m, střed 50.3080 N 16.3715 E, UTM 33N (scripts/geo.py). Lokální metry: **x = východ, z = jih**, počátek = střed. y = (výška − hMin) × 1,6. Sjezdovky padají na SEVER, výchozí kamera se tedy dívá ze severu na jih (svah čelem k nám).

## public/data (vyrábí scripts/)
Soubory čte `src/scene/format.ts`, zapisuje `scripts/common.py` (pack_heights, pack_trees); obojí drží pohromadě `test/mapa.test.ts`. Binární soubory jsou uspořádané tak, aby je hosting dobře zkomprimoval (brotli): telefon stáhne celou mapu do 1 MB.
Adresa nese otisk obsahu složky (`?v=…`, `src/data-url.ts`), prohlížeč si proto mapu nechá natrvalo a po změně dat stáhne hned novou. Ve vývoji se otisk počítá při startu Vite, po novém `bake.py` ho restartuj.
- teren.json: TerrainMeta.
- vysky.bin: n×n výšek (n = 641, krok 8 m), řádky od severu k jihu, sloupce od západu k východu, výška = hMin + 5 cm · q. Uložená je odchylka q od roviny sousedů (vlevo + nahoře − šikmo), znaménko v nejnižším bitu, nejdřív všechny dolní bajty, pak všechny horní.
- maska1.webp 2048²: R upravená sjezdovka, G hustota lesa (měkká), B světelné kaluže lamp. maska2.webp 2048²: R silnice a cesty, G voda, B otevřenost oblohy (AO, 255 = volno). Levý horní roh = SZ. Bez alfy.
- stromy-1.bin, -2, -3: 34, 26 a 40 % stromů (`DILY` ve scripts/common.py = `TIERS` ve scéně). Slabší telefon stáhne jen první díl, běžný první dva, počítač všechny. V každém dílu: počty ve 128 pásech od severu (u16), z v pásu (u8), výška po půl metru << 1 | listnáč (u8), rozestupy v x (255 = přičti 255 a čti dál); x, z na 14 bitů přes desku. Každý díl je rovnoměrný vzorek celku, hustší kolem areálu. Celkem do 90 000.
- budovy.json: pole [x, z, šířka, hloubka, úhel rad kolem y, výška okapu m, typ] (0 dům, 1 stanice/areál, 2 velká plochá střecha).
- sit.json: Network. Id sjezdovek a vleků = klíče z destne.cz/mapa ('sjezdovka:1', 'vlek:11'). Šerlišský mlýn: 'serlich:sjezdovka', 'serlich:vlek'; kamera 'serlich'. Čáry vleků zdola nahoru, sjezdovek shora dolů.
- bezky.json: { tracks: [{ name, difficulty, grooming, line: XZ[] }] } z OpenStreetMap. Používají ho střediska s `nordic.report`; Orlické hory berou stopy živě z bezkyorlickehory.cz (`lib/bezky.ts`).

Velká deska (Jizerské hory, 16 km) má ve `scripts/strediska/<slug>.py` navíc nepovinná nastavení: `RASTR` (body rastrů na hranu), `VYSKY_N`, `MASKA2` (velikost a kvalita druhé masky), `RELACE` (přehrady a okruhy z relací OSM), `BUDOVY` (daleko od tratí jen větší domy). Bez nich vyjdou data bajt po bajtu stejná jako dřív.

## API
Každý soubor v `lib/api/` exportuje `GET(request: Request): Promise<Response>`. Ve vývoji ho obslouží Vite, v provozu `server.ts`, na Vercelu jedna společná funkce `lib/vercel.ts`.
- /api/stav → Status (cache 5 min) · /api/predpoved → Forecast (30 min) · /api/kamery → CameraInfo[] · /api/kamera?id=0&w=640 → JPEG (cache 25 s, hlavička X-Snapshot-At) · /api/bezky → Nordic (1 min; pro Jizerské hory a Cínovec jen `report`, poslední zpráva o úpravě, 15 min) · /api/rolby → Groomer[] (15 s) · /api/prehled → Overview (10 min) · /api/og → JPEG 1200×630 pro náhledy odkazu · /api/vystrahy → výstrahy ČHMÚ před větrem pro celé Česko (20 min; na Vercelu si je odtud bere /api/stav, aby nestahoval celý soubor).
- Podpora stale-while-revalidate: při chybě zdroje vrátit poslední dobrá data a ok:false se stářím.

Když mají části střediska různou provozní dobu (Severák otevírá později než Špičák), je `hoursDay` od prvního otevření do posledního zavření a odlišné tratě a vleky nesou vlastní `hours`. `summed` znamená, že zprávu skládáme z údajů my a do uvozovek nepatří.

## Bez signálu
- `public/sw.js` (jen v sestavené verzi, spouští ho `src/ui/bez-signalu.ts` tři vteřiny po načtení): stránka jde nejdřív ze sítě a uložená se použije, když síť do 3 s neodpoví; `/assets/*` a `/data/*?v=` se berou z úložiště, protože se nemění. Volání `/api/*` nechává být.
- Poslední odpovědi `/api/*` ukládá `src/ui/store.ts` (úložiště `data-1`). Když nová data nepřijdou do 3 s nebo dotaz spadne, ukážou se uložená, nejvýš 48 hodin stará. `outdated()` v `src/ui/hero.ts` k nim vždycky napíše, z kdy jsou.

## Scéna
Vstup je `src/scene/index.ts`: `createScene(canvas)` vrací `SceneApi`. Scéna nic nestahuje z API, jen kreslí stav, který dostane přes `setState` a `setNordic`. Samostatně se dá zkoušet na `scena.html`. Na pomalém zařízení si sama ubere rozlišení a pak stromy.

## Pozor na
- Open-Meteo dává srážky a nárazy za **předchozí** hodinu, `lib/predpoved.ts` je posouvá.
- suncalc 2.x vrací stupně a azimut od severu, i když jeho typy tvrdí něco jiného.
- Počty sjezdovek a vleků odpovídají webu areálu, tedy včetně dětského hřiště KIDDO.
- Pozadí náhledu odkazu (`public/og/`) vyrobí `node scripts/og-sceny.mjs` proti běžícímu `pnpm dev`.
