import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { compareImages } from '../../../src/modules/visual';

const image = (w: number, h: number, paint?: (x: number, y: number) => [number, number, number]) => {
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = paint?.(x, y) ?? [255, 255, 255];
      const i = (w * y + x) << 2;
      png.data.set([r, g, b, 255], i);
    }
  return PNG.sync.write(png);
};

test('identical images: no changed pixels and no diff image (#44)', () => {
  const result = compareImages(image(20, 10), image(20, 10));
  expect(result).toMatchObject({ differentPixels: 0, ratio: 0, sizeChanged: false });
  expect(result.diff).toBeUndefined();
});

test('anti-aliasing noise under the threshold is ignored', () => {
  expect(
    compareImages(
      image(20, 10),
      image(20, 10, () => [250, 250, 250]),
    ).differentPixels,
  ).toBe(0);
});

test('a changed region is counted and drawn in the diff', () => {
  const changed = image(20, 10, (x) => (x < 5 ? [0, 0, 255] : [255, 255, 255]));
  const result = compareImages(image(20, 10), changed);
  expect(result.differentPixels).toBe(50);
  expect(result.ratio).toBeCloseTo(0.25);
  const diff = PNG.sync.read(result.diff!);
  expect([...diff.data.subarray(0, 3)]).toEqual([255, 0, 0]);
});

test('a size change is reported as such', () => {
  expect(compareImages(image(20, 10), image(20, 12)).sizeChanged).toBe(true);
});
