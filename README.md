# Deštné živě

Jak se dnes lyžuje v Deštném v Orlických horách: skutečná hora ve 3D, živé počasí, otevřené sjezdovky, webkamery a upravené běžecké stopy na jedné stránce.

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
git clone https://github.com/davidcervinka/destne-zive.git
cd destne-zive
pnpm install
pnpm dev          # http://localhost:5190
```

Produkční verze:

```sh
pnpm build
PORT=5190 pnpm start
```

Testy a kontrola typů: `pnpm test`, `pnpm typecheck`.

Všechno kromě příspěvků z Facebooku funguje bez jakéhokoli klíče. Kdo je chce taky, zkopíruje `.env.example` do `.env` a doplní vlastní úlohu a token z [Apify](https://apify.com); postup je v [docs/BEZKY.md](docs/BEZKY.md).

## Kde co je

| Složka | Obsah |
|---|---|
| `api/`, `lib/` | načítání a čištění dat, mezipaměť, obrázek pro náhled odkazu |
| `src/scene/` | 3D scéna v Three.js: terén, les, vleky, počasí, rolby |
| `src/ui/`, `src/logic/` | rozhraní, časová osa, pravidla pro hodnocení dne |
| `public/data/` | předpočítaný terén, stromy, domy a tratě |
| `scripts/` | Python skripty, které `public/data/` vyrábějí z otevřených dat |
| `test/` | testy, včetně uložených ukázek stránek, ze kterých se čte |

Jak jednotlivé části zapadají do sebe, popisuje [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md).

## Jak pomoct

Chybu nebo nápad napište do [Issues](https://github.com/davidcervinka/destne-zive/issues). Úpravy posílejte jako pull request; než ho pošlete, ať projde `pnpm typecheck` a `pnpm test`.

Tři pravidla, na kterých stránka stojí:

1. **Nic se nevymýšlí.** Každé číslo má zdroj a čas. Co chybí, je „bez dat“.
2. **Když spadne jeden zdroj, zbytek stránky žije dál.**
3. **K cizím serverům šetrně.** Všechno jde přes mezipaměť v `lib/cache.ts`, návštěvníci zdroje přímo nezatěžují.

Kde by se pomoc hodila: vyzkoušení na různých telefonech a lepší záběr hřebene na mobilu, kde se stopy po stranách ořezávají.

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

Snímky z webkamer, zprávy a příspěvky patří jejich autorům. Stránka je jen zobrazuje s odkazem na zdroj a v repozitáři nejsou. Písma Anybody a Instrument Sans mají licenci SIL OFL.
