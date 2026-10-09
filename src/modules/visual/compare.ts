import { PNG } from 'pngjs';

export interface ImageDiff {
  /** Pixels whose colour differs beyond the threshold. */
  differentPixels: number;
  ratio: number;
  sizeChanged: boolean;
  /** Changed pixels in red over a faded copy of the expected image. */
  diff?: Buffer;
}

/**
 * Compares two PNGs pixel by pixel. `threshold` (0–1) is the colour distance a pixel may move
 * before it counts as changed, which absorbs anti-aliasing noise. Deterministic, no dependencies
 * beyond the PNG codec.
 */
export function compareImages(expected: Buffer, actual: Buffer, threshold = 0.1): ImageDiff {
  const a = PNG.sync.read(expected);
  const b = PNG.sync.read(actual);
  if (a.width !== b.width || a.height !== b.height)
    return { differentPixels: 0, ratio: 1, sizeChanged: true };
  const out = new PNG({ width: a.width, height: a.height });
  const max = 255 * 255 * 3;
  let different = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const dr = a.data[i]! - b.data[i]!;
    const dg = a.data[i + 1]! - b.data[i + 1]!;
    const db = a.data[i + 2]! - b.data[i + 2]!;
    const da = a.data[i + 3]! - b.data[i + 3]!;
    const changed =
      (dr * dr + dg * dg + db * db) / max > threshold * threshold || Math.abs(da) > 255 * threshold;
    if (changed) different++;
    const grey = Math.round(
      255 - (255 - (a.data[i]! * 0.3 + a.data[i + 1]! * 0.59 + a.data[i + 2]! * 0.11)) * 0.1,
    );
    out.data[i] = changed ? 255 : grey;
    out.data[i + 1] = changed ? 0 : grey;
    out.data[i + 2] = changed ? 0 : grey;
    out.data[i + 3] = 255;
  }
  return {
    differentPixels: different,
    ratio: different / (a.width * a.height),
    sizeChanged: false,
    diff: different ? PNG.sync.write(out) : undefined,
  };
}
