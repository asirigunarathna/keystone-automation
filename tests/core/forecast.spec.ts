import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Evidence center forecasts (#530): least squares with a prediction interval, deterministic, and honest
// about series too short to forecast.
type Fc = {
  reliable: boolean;
  reason?: string;
  slope?: number;
  points?: { step: number; value: number; low: number; high: number }[];
};
const lib = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/forecast.mjs')).href)) as {
    forecast: (ys: number[], o?: object) => Fc;
    timeToTarget: (
      ys: number[],
      target: number,
      better?: string,
    ) => { reached: boolean; steps?: number; reason?: string };
    baselineVsNow: (
      ys: number[],
      w?: number,
    ) => { baseline: number | null; now: number | null; change: number | null };
  };

test('a straight line is forecast exactly, with a zero-width interval', async () => {
  const { forecast } = await lib();
  const fc = forecast([10, 12, 14, 16, 18], { ahead: 2 });
  expect(fc.reliable).toBe(true);
  expect(fc.points).toEqual([
    { step: 1, value: 20, low: 20, high: 20 },
    { step: 2, value: 22, low: 22, high: 22 },
  ]);
});

test('noise widens the interval; percentages stay within 0 and 100; short series are refused', async () => {
  const { forecast } = await lib();
  const noisy = forecast([90, 99, 92, 98, 91, 99, 93], { min: 0, max: 100 });
  const first = noisy.points![0]!;
  expect(first.high - first.low).toBeGreaterThan(5);
  expect(first.high).toBeLessThanOrEqual(100);
  expect(forecast([1, 2, 3])).toEqual({ reliable: false, reason: '3 points; a forecast needs 5' });
  expect(forecast([90, 99, 92, 98, 91, 99, 93], { min: 0, max: 100 })).toEqual(noisy);
});

test('time to target follows the trend, or says why it will not get there', async () => {
  const { timeToTarget, baselineVsNow } = await lib();
  expect(timeToTarget([80, 82, 84, 86, 88], 96)).toEqual({ reached: false, steps: 4 });
  expect(timeToTarget([99, 99, 99, 99, 99], 98)).toEqual({ reached: true, steps: 0 });
  expect(timeToTarget([90, 89, 88, 87, 86], 98).reason).toMatch(/not moving towards the target/);
  expect(baselineVsNow([1, 1, 1, 5, 5, 5], 3)).toEqual({ baseline: 1, now: 5, change: 4 });
});
