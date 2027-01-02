/** Úvodní stránka při sestavení: seznam středisek, mapa a všechny počty se vypíšou rovnou do HTML podle nastavení středisek. Stránka tak dává smysl i předtím, než dorazí živá data, a bez JavaScriptu. */
import { plural } from '../logic/format.ts';
import { knowsTrails } from '../logic/prehled.ts';
import { MOUNTAINS, STREDISKA } from '../strediska/index.ts';
import type { Stredisko } from '../strediska/typy.ts';
import { LABELS, spot } from './mapa.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const all = Object.values(STREDISKA);
/** podle pohoří, uvnitř podle abecedy; mapy jen pro běžky až za sjezdovkami */
export const ORDERED: Stredisko[] = [...all].sort((a, b) => MOUNTAINS.indexOf(a.mountains) - MOUNTAINS.indexOf(b.mountains) || Number(!!a.trailsOnly) - Number(!!b.trailsOnly) || a.name.localeCompare(b.name, 'cs'));
/** střediska se sjezdovkami; o mapách jen pro běžky se při počítání provozu nemluví */
export const SKI = all.filter((r) => !r.trailsOnly).length;

const row = (r: Stredisko) => `<li data-slug="${r.slug}" data-hory="${MOUNTAINS.indexOf(r.mountains)}"${r.trailsOnly ? ' data-jen-bezky' : ''}${r.nordic ? ' data-bezky' : ''}${knowsTrails(r) ? ' data-stopy' : ''}><a href="${r.path}"><span class="ic"></span><span class="nm"><b>${esc(r.name)}</b> <small>${esc(r.region)}</small></span><span class="st"></span><span class="fx"></span><span class="op"></span><span class="wk"></span></a></li>`;
const dot = (r: Stredisko) => { const { x, y } = spot(r.center); return `<i data-slug="${r.slug}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%"></i>`; };
const label = (m: (typeof MOUNTAINS)[number], i: number) => { const { short, wide, phone } = LABELS[m], n = all.filter((r) => r.mountains === m).length; return n ? `<button type="button" data-hory="${i}" aria-pressed="false" aria-label="${esc(m)}: ${n} ${plural(n, 'mapa', 'mapy', 'map')}" style="--x:${wide[0]}%;--y:${wide[1]}%;--mx:${phone[0]}%;--my:${phone[1]}%"><span>${esc(short)}</span></button>` : ''; };

export function landing(html: string): string {
  const v: Record<string, string> = {
    seznam: ORDERED.map(row).join('\n'), tecky: all.map(dot).join(''), pohori: MOUNTAINS.map(label).join(''), volby: MOUNTAINS.map((m, i) => `<option value="${i}">${esc(m)}</option>`).join(''),
    stredisek: `${SKI} ${plural(SKI, 'lyžařské středisko', 'lyžařská střediska', 'lyžařských středisek')}`, ski: String(SKI),
  };
  return html.replace(/\{\{(\w+)\}\}/g, (_, k: string) => { if (!(k in v)) throw new Error(`uvod.html: neznámé {{${k}}}`); return v[k]!; });
}
