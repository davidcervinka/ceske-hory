# České hory

**Živě: [ceske-hory.vercel.app](https://ceske-hory.vercel.app)**

Jak se dnes lyžuje: skutečná hora ve 3D, živé počasí, otevřené sjezdovky, webkamery a upravené běžecké stopy na jedné stránce.

Prvním střediskem je **Deštné v Orlických horách**. Další česká střediska budou přibývat.

![Areál ve dne, sněží a mrzne](docs/nahled-den.jpg)

![Večerní lyžování pod lampami](docs/nahled-vecer.jpg)

## Co umí

- **Hodnocení dne** jednou větou („V sobotu dobrý den na lyže“) a důvody pod ním.
- **3D mapa areálu** ze skutečného výškopisu. Otevřené tratě svítí, zavřené jsou čárkované, podle výšky padá sníh nebo déšť a lanovky jezdí, jen když opravdu jezdí.
- **Počasí po hodinách na 7 dní** pro horní a dolní stanici. Naměřené hodnoty jsou odlišené od předpovědi.
- **Běžky:** kdy kudy projela rolba, kde rolby právě jsou a poslední zprávy z hor.
- **Šest webkamer**, pět z nich i s živým videem.
- **Sdílení:** odkaz na konkrétní den a hodinu a obrázek do zpráv.

Stránka je neoficiální. Rozhodující je vždycky to, co hlásí [areál](https://destne.cz), a značení na svahu.

## Spuštění

Potřebujete [Node.js](https://nodejs.org) 22.18 nebo novější (vyvíjeno a testováno na verzi 26) a [pnpm](https://pnpm.io).

```sh
git clone https://github.com/davidcervinka/ceske-hory.git
cd ceske-hory
pnpm install
pnpm dev          # http://localhost:5190
```

Produkční verze:

```sh
pnpm build
PORT=5190 pnpm start
```

Na [Vercel](https://vercel.com) se nasazuje samo z větve `main` přes `pnpm build:vercel` (`scripts/vercel.mjs`). Jinde stačí Node a `pnpm start`.

Testy a kontrola typů: `pnpm test`, `pnpm typecheck`.

Všechno kromě příspěvků z Facebooku funguje bez jakéhokoli klíče. Kdo je chce taky, zkopíruje `.env.example` do `.env` a doplní vlastní úlohu a token z [Apify](https://apify.com); postup je v [docs/BEZKY.md](docs/BEZKY.md).

## Kde co je

| Složka | Obsah |
|---|---|
| `lib/`, `lib/api/` | načítání a čištění dat, mezipaměť, obrázek pro náhled odkazu |
| `src/scene/` | 3D scéna v Three.js: terén, les, vleky, počasí, rolby |
| `src/ui/`, `src/logic/` | rozhraní, časová osa, pravidla pro hodnocení dne |
| `public/data/` | předpočítaný terén, stromy, domy a tratě |
| `scripts/` | Python skripty, které `public/data/` vyrábějí z otevřených dat |
| `test/` | testy, včetně uložených ukázek stránek, ze kterých se čte |

Jak jednotlivé části zapadají do sebe, popisuje [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md).

## Jak pomoct

Chybu nebo nápad napište do [Issues](https://github.com/davidcervinka/ceske-hory/issues). Úpravy posílejte jako pull request; než ho pošlete, ať projde `pnpm typecheck` a `pnpm test`.

Tři pravidla, na kterých stránka stojí:

1. **Nic se nevymýšlí.** Každé číslo má zdroj a čas. Co chybí, je „bez dat“.
2. **Když spadne jeden zdroj, zbytek stránky žije dál.**
3. **K cizím serverům šetrně.** Všechno jde přes mezipaměť v `lib/cache.ts`, návštěvníci zdroje přímo nezatěžují.

Kde by se pomoc hodila: vyzkoušení na různých telefonech a lepší záběr hřebene na mobilu, kde se stopy po stranách ořezávají.

## Další střediska

Zatím je všechno psané pro jedno středisko. Pro každé další bude potřeba:

- **mapa:** střed a výřez v `scripts/geo.py`, tratě a vleky v `scripts/network.py`; skripty pak vyrobí `public/data/`,
- **provoz a kamery:** čtečka webu areálu, vzorem je `lib/destne.ts` a `lib/kamery.ts`,
- **počasí:** nejbližší stanice v `lib/chmu.ts` a výšky pro předpověď v `lib/predpoved.ts`.

Než přibude druhé, musí se tyhle věci přesunout do nastavení pro jednotlivá střediska a stránka dostane jejich výběr. Kdo zná svoje hory a ví, odkud brát spolehlivá data, ať se ozve v Issues.

## Odkud jsou data

| Zdroj | Co z něj je |
|---|---|
| [Skicentrum Deštné](https://destne.cz) | otevřené sjezdovky a vleky, plán provozu, webkamery |
| [Skiareál Šerlišský mlýn](https://skidestne.cz) | provoz a webkamera |
| [ČHMÚ](https://opendata.chmi.cz) | naměřená teplota, sníh a vítr |
| [Open-Meteo](https://open-meteo.com) | předpověď (CC BY 4.0) |
| [Běžky v Orlických horách](https://bezkyorlickehory.cz) | průjezdy a poloha roleb, zprávy |
| [Běžky Deštné](https://www.facebook.com/bezky.destne) | příspěvky na Facebooku |
| [ČÚZK](https://ags.cuzk.gov.cz) | výškopis DMR 5G a DMP 1G (CC BY 4.0) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | lesy, domy, cesty, tratě (ODbL) |

## Licence

Kód je pod licencí [MIT](LICENSE): můžete ho používat a upravovat, jen zachovejte uvedení autora.

Na podklady se MIT nevztahuje. Data v `public/data/` vycházejí z OpenStreetMap (ODbL) a ČÚZK (CC BY 4.0). Písma Anybody a Instrument Sans mají licenci SIL OFL, její texty jsou v `lib/fonts/`. Snímky z webkamer, zprávy a příspěvky patří jejich autorům; stránka je jen zobrazuje s odkazem na zdroj a v repozitáři nejsou.
