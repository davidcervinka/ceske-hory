/** Jizerská magistrála: denní zprávy o úpravě stop z jizerskaops.cz. Polohy roleb web strojově nedává, víme jen odkud, kudy a kdy. */
import type { GroomReport } from '../src/shared/types.ts';
import { pragueTime } from '../src/logic/format.ts';
import type { Slug } from '../src/strediska/typy.ts';
import { type Cached, cached, getText } from './cache.ts';
import { shorten } from './destne.ts';
import { decode, text } from './html.ts';
import { fetchKbs } from './kbstopa.ts';

export const OPS = 'https://www.jizerskaops.cz', LIST = `${OPS}/zimni-info/aktualni-uprava-stop/`;
type Item = GroomReport['older'][number];
const DATE = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/;
function when(s: string): number | null {
  const m = decode(s).match(DATE); if (!m) return null;
  return pragueTime(`${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`, m[4] ? Number(m[4]) + Number(m[5]) / 60 : 0);
}
/** seznam zpráv od nejnovější; at = půlnoc dne, hodinu má jen celá zpráva */
export function parseList(html: string): Item[] {
  const out = html.split(/<div class="event-message__item[^>]*>/).slice(1).map((b) => {
    const href = b.match(/href="(\/zimni-info\/aktualni-uprava-stop\/[^"#?]+\.html)"/)?.[1], title = text(b.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? ''), at = when(b.match(/event-message__date-value">([^<]+)/)?.[1] ?? '');
    return href && title && at ? { title, url: OPS + href, at } : null;
  }).filter((x) => x !== null);
  if (!out.length) throw new Error('jizerskaops.cz: v seznamu chybí zprávy o úpravě stop');
  return out;
}
const WARN = /pozor|upozorn|opatrn|vytát|uzavřen|neupraven/i, FROM = /nástupních?\s+míst/i;
const clean = (s: string) => s.replace(/[\p{Extended_Pictographic}\u203c\ufe0f]/gu, '').replace(/\s+/g, ' ').trim();
/** Text zprávy píšou lidé a pokaždé trochu jinak: trasa je řádek míst oddělených pomlčkami, nadpis před ní je tučně. Čemu nerozumíme, to vynecháme. */
export function parseReport(html: string): Pick<GroomReport, 'at' | 'from' | 'routes' | 'notes'> {
  const at = when(html.match(/event-message-info__date-insert-value">([^<]+)/)?.[1] ?? ''), body = html.match(/<div class="event__text editor">([\s\S]*?)<\/div>/)?.[1];
  if (!at || body === undefined) throw new Error('jizerskaops.cz: zpráva má jiný tvar');
  const from: string[] = [], routes: GroomReport['routes'] = [], notes: string[] = []; let head = '', list = false;
  for (const row of body.split(/<br\s*\/?>|<\/p>|<\/li>/)) {
    const line = clean(text(row)); if (!line) continue;
    const bold = /<strong>/.test(row) && !/<\/strong>\s*[^\s<]/.test(row), stops = line.split(/\s+[-–]\s+/).map((s) => s.trim()).filter(Boolean);
    if (FROM.test(line) && line.length < 60) { list = true; continue; }
    if (list && /^[-–•]/.test(line)) { from.push(line.replace(/^[-–•]\s*/, '')); continue; }
    list = false;
    if (stops.length >= 3) {
      const via = stops.map((s) => s.replace(/\s*\(([^)]*)\)/g, (_, n: string) => { if (WARN.test(n)) notes.push(`${s.split('(')[0]!.trim()}: ${n}.`); return ''; }).replace(/\.$/, '').trim());
      routes.push({ name: head.replace(/^trať\s+/i, '').replace(/:$/, '').replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase('cs')) || `${via[0]} – ${via.at(-1)}`, via: via.join(' – ') }); head = '';
    } else if (WARN.test(line)) notes.push(shorten(line.replace(/^upozornění:?\s*/i, ''), 180) ?? line);
    else head = bold && line.length < 60 ? line : '';
  }
  return { at, from, routes, notes: [...new Set(notes)] };
}

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let last: { url: string; at: number; body: ReturnType<typeof parseReport> } | null = null;
/** seznam a nejnovější zpráva; robots.txt chce mezi dotazy tři vteřiny a zpráva se po vydání skoro nemění */
export async function fetchReport(now = Date.now(), wait = 3000): Promise<GroomReport> {
  const [top, ...rest] = parseList(await getText(LIST));
  if (last?.url !== top!.url || now - last.at > 60 * 60_000) { await sleep(wait); last = { url: top!.url, at: now, body: parseReport(await getText(top!.url)) }; }
  return { title: top!.title, url: top!.url, ...last.body, older: rest.slice(0, 4) };
}
/** kdo čte zprávu o úpravě kterého místa; patří sem každé středisko, které má v nordic.report live */
export const READERS: Partial<Record<Slug, () => Promise<GroomReport>>> = { jizerky: () => fetchReport(), cinovec: () => fetchKbs() };
export const loadReport = (slug: Slug): Promise<Cached<GroomReport>> => cached(`bezky:uprava:${slug}`, 900_000, READERS[slug] ?? (() => Promise.reject(new Error('Zprávy o úpravě tu číst neumíme.'))));
