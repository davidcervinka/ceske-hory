/**
 * Některé servery neposílají mezilehlý certifikát. Prohlížeče si ho dohledají (AIA), Node ne.
 * Tady ho dohledáme taky, ale ověřování NEVYPÍNÁME: stažený certifikát nesmí být samopodepsaný,
 * takže spojení projde jen tehdy, když řetěz končí u běžné důvěryhodné autority.
 */
import { X509Certificate } from 'node:crypto';
import https from 'node:https';
import tls from 'node:tls';

const cache = new Map<string, { at: number; ca: string[] }>();
const issuerUrl = (c: X509Certificate) => c.infoAccess?.match(/CA Issuers - URI:(\S+)/)?.[1];

function peerCert(host: string, port: number): Promise<X509Certificate> {
  return new Promise((ok, fail) => {
    // jen přečteme certifikát, nic neposíláme; samotné spojení níže už se ověřuje
    const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: 5000 }, () => {
      const c = s.getPeerX509Certificate(); s.destroy();
      if (c) ok(c); else fail(new Error('server neposlal certifikát'));
    });
    s.on('error', fail); s.on('timeout', () => { s.destroy(); fail(new Error('vypršel čas TLS')); });
  });
}

export async function chainFor(host: string, port: number): Promise<string[]> {
  const key = `${host}:${port}`, hit = cache.get(key);
  if (hit && Date.now() - hit.at < 24 * 36e5) return hit.ca;
  const extra: string[] = [];
  let cur = await peerCert(host, port);
  for (let i = 0; i < 3; i++) {
    const url = issuerUrl(cur);
    if (!url) break;
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const next = new X509Certificate(Buffer.from(await r.arrayBuffer()));
    if (next.subject === next.issuer || !cur.checkIssued(next)) break;
    extra.push(next.toString()); cur = next;
  }
  const ca = [...tls.rootCertificates, ...extra];
  cache.set(key, { at: Date.now(), ca });
  return ca;
}

/** Přečte začátek event-streamu: končí po `quietMs` ticha nebo po `maxMs`. */
export async function readStream(url: string, headers: Record<string, string>, maxMs = 3000, quietMs = 700): Promise<string> {
  const u = new URL(url), ca = await chainFor(u.hostname, Number(u.port || 443));
  return new Promise((ok, fail) => {
    let text = '', quiet: NodeJS.Timeout | undefined;
    const done = (e?: Error) => { clearTimeout(quiet); clearTimeout(hard); req.destroy(); if (text) ok(text); else fail(e ?? new Error('stream nic neposlal')); };
    const hard = setTimeout(() => done(), maxMs + 3000);
    const req = https.get(u, { ca, headers: { ...headers, accept: 'text/event-stream' } }, res => {
      if (res.statusCode !== 200) return done(new Error(`stream odpověděl ${res.statusCode}`));
      res.setEncoding('utf8');
      res.on('data', (d: string) => { text += d; clearTimeout(quiet); quiet = setTimeout(done, quietMs); });
      res.on('end', () => done()); res.on('error', done);
    });
    req.on('error', done);
  });
}
