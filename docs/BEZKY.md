# Běžky: odkud jsou data

- **bezkyorlickehory.cz/trasy.json** (≈ 685 kB): 74 úseků, u každého bodu `posledni_prujezd` = kdy tudy naposled jela rolba. `lib/bezky.ts` to ořízne na desku a spočítá km upravené za 24/72 h pro celou síť.
- **Živá GPS roleb**: event-stream `skicentrumdestne.cz:8046` (7 strojů). Server posílá neúplný řetěz certifikátů, řeší `lib/tls.ts` bez vypnutí ověřování.
- **Aktuality**: bezkyorlickehory.cz/api/aktuality.json (jméno autora a fotku nepřebíráme).
- **Facebook /bezky.destne**: Apify `apify/facebook-posts-scraper`, 0,004 $ za příspěvek + 0,001 $ za běh. Web scraper sám nespouští; čte poslední běh naplánované úlohy (`APIFY_TOKEN`, `APIFY_TASK` v prostředí). Hodinově 6–21 h po 3 příspěvcích ≈ 0,21 $/den. Bez klíče se použije místní snímek `.cache/facebook.json` s přiznaným datem.
- Zobrazení: vrstva „Běžky“ v 3D (barva stopy = stáří úpravy, uzavřené červeně), rolba jako pohyblivý model, panel s km, zprávami a odkazem na zdroj.

## Jizerská magistrála
- **jizerskaops.cz/zimni-info/aktualni-uprava-stop**: zprávy, které Jizerská, o. p. s., vydává skoro denně. `lib/uprava.ts` čte seznam a nejnovější zprávu a vybere z ní čas vydání, nástupní místa, trasy a varování. Text píšou lidé a pokaždé trochu jinak; čemu čtečka nerozumí, to vynechá.
- Zpráva neříká, kdy přesně tudy rolba jela, proto stránka píše „úprava hlášená“, ne „projela rolba“, a čáry na mapě podle ní nebarví.
- `robots.txt` chce tři vteřiny mezi dotazy a zakazuje složku s kamerami. Čteme dvě stránky nejvýš jednou za čtvrt hodiny, kamery ne.
- Čáry na mapě jsou z OpenStreetMap (`public/data/jizerky/bezky.json`), stejně jako u Špindlu a Ještědu.
- V nastavení střediska to zapíná `nordic.report.live`.

## Vlastní napojení na Facebook
1. V Apify založte úlohu (Task) z `apify/facebook-posts-scraper` s adresou `https://www.facebook.com/bezky.destne`, 3 příspěvky na běh.
2. Naplánujte ji (Schedule), třeba `5 6-21 * * *` v pásmu Europe/Prague.
3. Do `.env` doplňte `APIFY_TASK` (id úlohy) a `APIFY_TOKEN`. Token nikdy nepatří do repozitáře.
