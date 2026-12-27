/** Lavinová předpověď Horské služby pro celé pohoří. Vychází každé ráno; starší než 30 hodin už za platnou nepovažujeme. */
import type { Avalanche } from '../src/shared/types.ts';
import { pragueTime } from '../src/logic/format.ts';
import { getText } from './cache.ts';
import { text } from './html.ts';

const VALID = 30 * 3600_000;
export function parseAvalanche(html: string, url: string): Avalanche {
  const head = html.match(/<h2>\s*Lavinová předpověď\s+(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}),\s*(\d{1,2}):(\d\d)\s*<\/h2>/);
  if (!head) throw new Error('horskasluzba.cz: na stránce chybí datum lavinové předpovědi');
  const from = head.index! + head[0].length, end = html.indexOf('avalancheTendencyPanel', from), part = html.slice(from, end < 0 ? undefined : end);
  // dopoledne a odpoledne nebo dole a nahoře se můžou lišit: platí ten vyšší
  const levels = [...part.matchAll(/title="([1-5])\. stupeň lavinového nebezpečí\s*-\s*([^"]+)"/g)].map((m) => ({ level: Number(m[1]), name: m[2]!.trim() })).sort((a, b) => b.level - a.level);
  if (!levels.length) throw new Error('horskasluzba.cz: v předpovědi chybí stupeň');
  const problems = [...part.matchAll(/typicke-lavinove-problemy#[^"]*">([^<]+)<\/a><\/b>([\s\S]*?)<\/td>/g)].map((m) => [text(m[1]!), text(m[2]!)].filter(Boolean).join(' ').replace(/\s+/g, ' ').replace(/^Vítr - n/, 'N').replace('m n. m.', 'm\u00a0n.\u00a0m.')).filter((x, i, a) => a.indexOf(x) === i);
  const [, d, m, y, hh, mm] = head, date = `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`;
  return { level: levels[0]!.level as Avalanche['level'], name: levels[0]!.name, varies: levels.some((l) => l.level !== levels[0]!.level), issuedAt: pragueTime(date, Number(hh) + Number(mm) / 60), problems, url };
}
export const isValid = (a: Avalanche, now: number) => now - a.issuedAt < VALID && a.issuedAt - now < 3600_000;
export const loadAvalanche = async (url: string): Promise<Avalanche> => parseAvalanche(await getText(url), url);
