/** Načte .env do process.env (dev i `node server.ts`). Co už je nastavené v prostředí hostingu, má přednost; prázdné hodnoty se doplní. */
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export function loadEnv(file: string | URL): void {
  let text: string;
  try { text = readFileSync(file, 'utf8'); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return; throw e; }
  for (const [k, v] of Object.entries(parseEnv(text))) if (v && !process.env[k]) process.env[k] = v;
}
