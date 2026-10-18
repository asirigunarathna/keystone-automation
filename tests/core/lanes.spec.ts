import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Lanes (#640): browser, Android and iOS testing never run together, an agent's model never runs
// beside an emulator, and nothing starts without the memory it needs.
type Lock = { pid: number; what: string; since: string };
const lib = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lanes.mjs')).href)) as {
    blocker: (lane: string, holding: Record<string, Lock>, freeGB: number) => string | null;
    LANES: Record<'browser' | 'android' | 'ios' | 'model', { excludes: string[]; needsGB: number }>;
  };
const lock = (what: string): Lock => ({ pid: 1, what, since: '2026-10-18T00:00:00Z' });

test('device lanes exclude each other: browser, Android and iOS never run together', async () => {
  const { blocker } = await lib();
  expect(blocker('ios', { browser: lock('web tests') }, 12)).toBe(
    'ios cannot run beside browser (web tests)',
  );
  expect(blocker('browser', { android: lock('emulator') }, 12)).toBe(
    'browser cannot run beside android (emulator)',
  );
  expect(blocker('android', { ios: lock('simulator') }, 12)).toBe(
    'android cannot run beside ios (simulator)',
  );
});

test("an agent's model runs beside browser tests but never beside an emulator", async () => {
  const { blocker } = await lib();
  expect(blocker('model', { browser: lock('web tests') }, 12)).toBeNull();
  expect(blocker('model', { ios: lock('simulator') }, 12)).toBe('model cannot run beside ios (simulator)');
  expect(blocker('android', { model: lock('qwen') }, 12)).toBe('android cannot run beside model (qwen)');
});

test('a held lane is not shared and a lane waits for the memory it needs', async () => {
  const { blocker, LANES } = await lib();
  expect(blocker('browser', { browser: lock('web tests') }, 12)).toBe('browser is held by web tests (pid 1)');
  expect(blocker('model', {}, LANES.model.needsGB - 0.5)).toBe(
    `model needs ${LANES.model.needsGB} GB free; ${(LANES.model.needsGB - 0.5).toFixed(1)} GB is free`,
  );
  expect(blocker('model', {}, LANES.model.needsGB)).toBeNull();
  expect(blocker('gpu', {}, 12)).toMatch(/^unknown lane "gpu"/);
});
