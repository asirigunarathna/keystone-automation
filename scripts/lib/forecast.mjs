/**
 * Deterministic forecasts (ADR 0011, #530): ordinary least squares on a series, a prediction
 * interval from the residuals, and the time to reach a target. No model, no randomness: the same
 * series always gives the same forecast. Too short or too noisy a series says so instead of guessing.
 */

/** Two-sided 95% Student t quantiles for small samples; 1.96 beyond the table. */
const T95 = [
  12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.1,
  2.09, 2.09,
];
const t95 = (dof) => (dof >= 1 && dof <= T95.length ? T95[dof - 1] : 1.96);

/** OLS fit of y on x = 0..n-1: slope, intercept, residual standard error, n. */
export function fit(ys) {
  const n = ys.length;
  const xs = ys.map((_, i) => i);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const slope = sxx ? xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / sxx : 0;
  const intercept = my - slope * mx;
  const sse = ys.reduce((a, y, i) => a + (y - (intercept + slope * i)) ** 2, 0);
  const se = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;
  return { n, slope, intercept, se, mx, sxx };
}

/**
 * Forecast `ahead` steps past the series with a 95% prediction interval, clamped to [min, max]
 * when given (percentages stay within 0–100). Fewer than `minPoints` values give no forecast.
 */
export function forecast(ys, { ahead = 5, min = -Infinity, max = Infinity, minPoints = 5 } = {}) {
  if (ys.length < minPoints)
    return { reliable: false, reason: `${ys.length} points; a forecast needs ${minPoints}` };
  const f = fit(ys);
  const clamp = (v) => Math.min(max, Math.max(min, v));
  const points = Array.from({ length: ahead }, (_, k) => {
    const x = f.n + k;
    const y = f.intercept + f.slope * x;
    const half = t95(f.n - 2) * f.se * Math.sqrt(1 + 1 / f.n + (f.sxx ? (x - f.mx) ** 2 / f.sxx : 0));
    return { step: k + 1, value: clamp(y), low: clamp(y - half), high: clamp(y + half) };
  });
  return { reliable: true, slope: f.slope, se: f.se, n: f.n, points };
}

/** Steps until the trend reaches `target` (in the better direction), or why it will not. */
export function timeToTarget(ys, target, better = 'higher') {
  if (ys.length < 5) return { reached: false, reason: 'too few points' };
  const f = fit(ys);
  const now = f.intercept + f.slope * (f.n - 1);
  const met = better === 'higher' ? now >= target : now <= target;
  if (met) return { reached: true, steps: 0 };
  const improving = better === 'higher' ? f.slope > 0 : f.slope < 0;
  if (!improving) return { reached: false, reason: 'the trend is not moving towards the target' };
  return { reached: false, steps: Math.ceil((target - now) / f.slope) };
}

/** Mean of the first and the last `window` values: the before-and-after view. */
export function baselineVsNow(ys, window = 5) {
  if (!ys.length) return { baseline: null, now: null, change: null };
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const w = Math.min(window, Math.ceil(ys.length / 2));
  const baseline = mean(ys.slice(0, w));
  const now = mean(ys.slice(-w));
  return { baseline, now, change: now - baseline };
}
