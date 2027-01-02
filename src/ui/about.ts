import { ago, dayKey, dayMonth, time } from '../logic/format.ts';
import { dialog, h } from './dom.ts';
import { problems } from './hero.ts';
import { R, S, now } from './store.ts';

const a = (href: string, t: string) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
export function openAbout() {
  const n = now(), rows: { id: string; name: string; url: string; ok: boolean; fetchedAt: number | null; dataAt: number | null; error?: string; what: string }[] = [];
  const st = S.status?.stations ?? [], names = st.filter(s => s.owner !== 'areal').map(s => s.name), own = st.some(s => s.owner === 'areal'), snow = S.status?.resort.pistes.some(p => p.snowCm != null);
  const WHAT: Record<string, string> = { areal: R.sourceNote, serlich: 'provoz a kamera menšího areálu', chmu: `teplota, sníh a vítr ze ${names.length === 1 ? 'stanice' : 'stanic'} ${names.join(', ').replace(/, ([^,]*)$/, ' a $1')}`, openmeteo: 'předpověď po hodinách pro tři výšky',
    bezky: 'poslední průjezdy rolb, jejich poloha a zprávy', facebook: 'příspěvky stránky Běžky Deštné', uprava: 'zprávy o úpravě běžeckých stop', horska: `stupeň lavinového nebezpečí ${R.region}, licence CC BY-SA 4.0`, vystrahy: 'výstrahy a předběžná varování před větrem' };
  for (const s of [...(S.status?.sources ?? []), ...(S.forecast ? [S.forecast.source] : []), ...(S.nordic?.sources ?? []), ...(S.word?.sources ?? [])]) rows.push({ ...s, what: WHAT[s.id] ?? '' });
  const p = problems();
  dialog('about', 'O datech',
    h('p', null, `Stránka skládá veřejně dostupné údaje do jedné mapy. ${R.trailsOnly ? 'V terénu platí značení a tyče.' : 'Rozhodující je vždycky to, co hlásí samotný areál, a značení na svahu.'}`),
    p.length > 0 && h('p', { class: 'warn' }, p.join(' ')),
    h('h3', null, 'Odkud to je'),
    rows.map(r => h('div', { class: `src${r.ok ? '' : ' bad'}` }, h('i'), a(r.url, r.name), h('span', null, r.ok ? (r.fetchedAt ? `staženo ${ago(r.fetchedAt, n)}` : 'v pořádku') : r.id === 'areal' && r.fetchedAt && S.status?.resort.unknown ? 'bez dnešního stavu' : 'teď nejde načíst'), h('small', null, r.what, r.dataAt && r.dataAt !== r.fetchedAt ? `; data z ${dayKey(r.dataAt) === dayKey(n) ? '' : `${dayMonth(dayKey(r.dataAt))} `}${time(r.dataAt)}` : '', !r.ok && r.error ? `; ${r.error}` : ''))),
    h('h3', null, 'Co je měřené a co předpověď'),
    h('p', null, `Tučné teploty a výška sněhu jsou naměřené automatickými stanicemi ČHMÚ${own ? ' a čidly areálu' : ''}. Chodí s jednou až dvěma hodinami zpoždění, proto je u nich vždy čas. Srážky, vítr nahoře a všechno od teď dál je předpověď modelu. Jestli jde o sníh nebo déšť, dopočítáváme z teploty a vlhkosti v dané výšce.`),
    h('p', null, S.cameras.some(c => c.image) ? 'Mlhu přes den poznáváme přímo ze snímků kamer: když na nich zmizí obrysy, zahalíme i mapu od té výšky nahoru. V noci a na příští dny se řídí předpovědí.' : 'Mlha na mapě se řídí předpovědí.'),
    h('p', null, `${st.length && !st.some(s => s.snowCm != null) ? 'Výšku sněhu v přírodě tu žádná stanice neměří, na mapě je proto jen přibližná.' : 'Sníh měří stanice v přírodě.'}${R.trailsOnly ? '' : ` ${R.naturalSnow ? `Areál nezasněžuje, na sjezdovkách leží jen přírodní sníh${/\d\scm/.test(S.status?.resort.message ?? '') ? '. Výšku, kterou hlásí, najdete ve zprávě nad seznamem sjezdovek' : ''}` : `Na sjezdovkách bývá díky zasněžování vyšší${snow ? ', tu výšku uvádí areál a najdete ji u každé sjezdovky' : /\d\scm/.test(S.status?.resort.message ?? '') ? ', tu výšku uvádí areál a najdete ji ve zprávě nad seznamem sjezdovek' : ', tu výšku ale areál strojově nezveřejňuje'}`}.`}`),
    R.nordic?.report && h('h3', null, R.tours ? 'Běžecké a skialpové trasy' : 'Běžecké trasy'),
    R.nordic?.report && h('p', null, R.nordic.report.where ? ['Čáry na mapě jsou z OpenStreetMap, které z nich jsou zrovna upravené, na nich nepoznáte. Den poslední úpravy u okruhů píše ', a(R.nordic.report.url, R.nordic.report.name), '. Hodinu ani polohu rolby neuvádí a zafoukat nebo zasněžit mohlo až potom. ', ...(R.nordic.report.rest ? [R.nordic.report.rest.text, ' O úpravě píše na ', a(R.nordic.report.rest.url, R.nordic.report.rest.name), '.'] : [])] : R.nordic.report.live ? ['Čáry na mapě jsou z OpenStreetMap. Odkud a kudy se upravovalo, bereme ze zpráv, které píše ', a(R.nordic.report.url, R.nordic.report.name), ' Polohu roleb neznáme. '] : [`Běžecké trasy jsou z OpenStreetMap. ${R.nordic.report.say ?? 'Jejich denní úpravu tady neznáme.'} ${R.nordic.report.say ? 'Víc je na ' : 'Živě ji ukazují '}`, a(R.nordic.report.url, R.nordic.report.name), '. '], R.tours && ['Skialpové trasy vedeme podle popisu ', a('https://www.krnap.cz/navstevnici/zimni-aktivity/skialpy/trasy-pro-skialpinisty/popis-tras/', 'Správy KRNAP'), ' a webu ', a('https://www.krkonose.eu', 'krkonose.eu'), '. Délky a převýšení počítáme z výškopisu.']),
    R.trailsOnly && !R.nordic?.report && h('h3', null, 'Běžecké stopy'),
    R.trailsOnly && !R.nordic?.report && h('p', null, 'Průjezdy a polohu roleb bereme z webu ', a(R.web.url, R.web.host), '. U rozcestí ukazujeme poslední průjezd, který ten web zaznamenal do 120 metrů. Říká, kdy tudy rolba jela, ne jaká stopa je teď: zafoukat nebo zasněžit mohla až potom.'),
    !R.trailsOnly && h('h3', null, 'Jak vzniká hodnocení dne'),
    !R.trailsOnly && h('p', null, `Jsou to jednoduchá pravidla: kolik tratí jede, jestli prší, jak moc je nad nulou, jestli v noci přimrzlo, kolik napadlo a jestli nárazy větru nepřesáhnou 60 km/h nebo před větrem nevaruje ČHMÚ. Takový den mezi nejlepší nedáme, dokud je v týdnu klidnější.${R.windLocal ? ' Odkud vítr areálu vadí a odkud ne, víme od místních.' : ''} Hodnocení je vodítko, ne záruka. Nejlepší dny vybíráme podle stejných pravidel; předpověď na víc než tři dny dopředu se ještě může změnit.`),
    h('h3', null, 'Ovládání mapy'),
    h('p', null, 'Tažením mapu otáčíte, kolečkem nebo tlačítky + a − přibližujete. Na klávesnici ji posouvají šipky, + a − fungují taky. Předpověď dole jde skrýt tlačítkem vpravo.'),
    h('h3', null, R.trailsOnly ? 'Na horách bez signálu' : 'Na svahu bez signálu'),
    h('p', null, 'Po první návštěvě se stránka otevře i bez připojení. Ukáže poslední známý stav, nejvýš dva dny starý, a napíše, z kdy je.'),
    h('h3', null, 'Co je jen na okrasu'),
    h('p', null, R.trailsOnly ? `Terén, lesy, domy a stopy jsou na skutečných místech podle výškopisu ČÚZK${R.nordic?.report ? ' a OpenStreetMap' : ', OpenStreetMap a webu běžek'}. ${R.abroad ? `${R.abroad} ` : ''}Pro přehlednost je krajina svisle převýšená a stromy${R.nordic?.report ? ' i domy' : ', domy a rolby'} větší než ve skutečnosti. Mraky a hustota sněžení jsou ilustrace.` : 'Terén, lesy, domy, tratě a vleky stojí na skutečných místech podle výškopisu ČÚZK, OpenStreetMap a mapy areálu. Pro přehlednost je krajina svisle převýšená a stromy, domy a sedačky větší než ve skutečnosti. Lyžaři, mraky a hustota sněžení jsou ilustrace.'),
    h('h3', null, 'Počítání návštěv'),
    h('p', null, 'Počítáme, kolikrát se stránka otevřela, bez cookies a přes službu Vercel. Vidíme přitom, z jakého webu, země a města a na jakém zařízení návštěva přišla, ne čí byla.'),
    h('h3', null, 'Autoři podkladů'),
    h('p', null, a('https://geoportal.cuzk.gov.cz', 'Výškopis © ČÚZK'), ', ', a('https://www.openstreetmap.org/copyright', 'mapa © přispěvatelé OpenStreetMap'), ', ', a('https://open-meteo.com', 'předpověď Open-Meteo'), ', ', a('https://opendata.chmi.cz', 'měření ČHMÚ'), `. Snímky a videa kamer patří provozovatelům areálů. Stránka není oficiálním webem ${R.trailsOnly ? 'provozovatelů stop' : 'areálu'}.`));
}
