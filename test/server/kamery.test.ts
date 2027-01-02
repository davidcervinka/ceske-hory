import { encode } from 'jpeg-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCache } from '../../lib/cache.ts';
import { loadCameras, loadSnapshot, shrink } from '../../lib/kamery.ts';
import { GET } from '../../lib/api/kamera.ts';

const jpeg = (w: number, h: number) => { const data = new Uint8Array(w * h * 4); for (let i = 0; i < data.length; i++) data[i] = (i * 2654435761) >>> 24; return new Uint8Array(encode({ data, width: w, height: h }, 90).data); };
const serve = (body: BodyInit, headers: Record<string, string>, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status, headers })));
beforeEach(() => clearCache()); afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('snímky', () => {
  it('bere i špatně pojmenovaný typ image/jpg a WebP a pošle ho dál správně', async () => {
    serve('x', { 'content-type': 'image/jpg' }); expect((await loadSnapshot('ricky', 'skirz', 1920)).type).toBe('image/jpeg');
    serve('x', { 'content-type': 'image/webp' }); const r = await GET(new Request('https://x/api/kamera?misto=kuncice&id=hajovna&w=400')); expect(r.status).toBe(200); expect(r.headers.get('content-type')).toBe('image/webp');
  });
  it('stránku místo obrázku nevydává za snímek', async () => { serve('<html>', { 'content-type': 'text/html' }); await expect(loadSnapshot('ricky', 'skirz', 400)).rejects.toThrow(/text\/html/); });
  it('zaseknutou kameru neukáže, čerstvé řekne čas', async () => {
    const ago = (h: number) => ({ 'content-type': 'image/jpeg', 'last-modified': new Date(Date.now() - h * 36e5).toUTCString() });
    serve('x', ago(5)); await expect(loadSnapshot('bila', 'skola', 400)).rejects.toThrow(/nové snímky/);
    serve('x', ago(1)); expect(Date.now() - (await loadSnapshot('bila', 'panorama', 400)).at).toBeGreaterThan(59 * 60_000);
  });
  it('z velkého obrázku udělá malý náhled, velký nechá, jak přišel, a stáhne ho jednou', async () => {
    const big = jpeg(1920, 1080); serve(big, { 'content-type': 'image/jpeg' });
    const small = await loadSnapshot('zadov', 'kobyla', 400), full = await loadSnapshot('zadov', 'kobyla', 1920);
    expect(full.body.byteLength).toBe(big.byteLength); expect(small.body.byteLength).toBeLessThan(big.byteLength / 5); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('zmenšenina nikdy není větší než původní obrázek', () => { const s = jpeg(300, 200), b = s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength); expect(shrink(b).byteLength).toBeLessThanOrEqual(b.byteLength); });
  it('kameru, na kterou jen odkazujeme, nestahuje', async () => {
    serve('x', { 'content-type': 'image/jpeg' }); await expect(loadSnapshot('spindl', 'medvedin', 400)).rejects.toThrow(/neukazuje/);
    expect((await GET(new Request('https://x/api/kamera?misto=zieleniec&id=w5'))).status).toBe(404); expect(fetch).not.toHaveBeenCalled();
  });
});

describe('videa', () => {
  const youtube = async (slug: 'harrachov' | 'bublava' | 'knezicky-vrch', html: string) => { serve(html, { 'content-type': 'text/html' }); return Object.fromEntries((await loadCameras(slug)).map((c) => [c.id, c.youtube])); };
  it('čísla přenosů na YouTube čte ze stránky podle názvu kamery', async () => {
    const f = (t: string, id: string) => `<iframe loading="lazy" title="${t}" width="1170" src="https://www.youtube.com/embed/${id}?feature=oembed">`;
    expect(await youtube('harrachov', f('Lanovka v Centru', 'aaaaaaaaaaa') + f('Čertova hora 1022 m.n.m', 'xxxxxxxxxxx') + f('Vrchol Čertovy hory - Harrachov', 'bbbbbbbbbbb') + f('Lyžařský vlek Dopplik', 'ccccccccccc'))).toMatchObject({ 'delta-dole': 'aaaaaaaaaaa', vrchol: 'bbbbbbbbbbb', doplik: 'ccccccccccc', 'alfa-dole': null });
    const b = (n: string, id: string) => `<button data-webcam-kind="youtube" data-webcam-url="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&amp;mute=1" data-webcam-name="${n}">`;
    expect(await youtube('bublava', b('SKI-Bublava', 'ddddddddddd') + b('Výstupní stanice', 'eeeeeeeeeee'))).toEqual({ 'ski-bublava': 'ddddddddddd', vystupni: 'eeeeeeeeeee', 'bublava-sitour': null, nastupni: null });
    expect((await youtube('knezicky-vrch', '<iframe src="https://www.youtube.com/embed/fffffffffff?controls=0">')).expres).toBe('fffffffffff');
  });
  it('když stránka areálu mlčí, zbude odkaz', async () => { serve('', {}, 500); const c = (await loadCameras('harrachov')).find((x) => x.id === 'vrchol')!; expect(c).toMatchObject({ youtube: null, player: null, image: false }); expect(c.pageUrl).toMatch(/^https:/); });
  it('přehrávač pošle jen u kamer, které smíme ukázat', async () => {
    const z = await loadCameras('zieleniec'); expect(z.find((c) => c.id === 'w5')).toMatchObject({ image: false, player: 'https://player.webcamera.pl/zieleniec_cam_e77d95' }); expect(z.find((c) => c.id === 'arena')).toMatchObject({ image: false, player: null, youtube: null });
  });
});
