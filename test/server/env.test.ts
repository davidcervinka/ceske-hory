import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { loadEnv } from '../../lib/env.ts';

const file = join(mkdtempSync(join(tmpdir(), 'env-')), '.env');
afterEach(() => { delete process.env.T_A; delete process.env.T_B; });

test('doplní chybějící a prázdné hodnoty, nastavené nepřepíše', () => {
  process.env.T_A = 'z hostingu'; process.env.T_B = '';
  writeFileSync(file, 'T_A=ze souboru\nT_B=token\nT_C=\n');
  loadEnv(file);
  expect(process.env.T_A).toBe('z hostingu');
  expect(process.env.T_B).toBe('token');
  expect(process.env.T_C).toBeUndefined();
});
test('chybějící soubor nevadí', () => { expect(() => loadEnv(file + '-neni')).not.toThrow(); });
