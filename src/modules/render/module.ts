import { attachMetric, defineModule, registerLens, type LensFinding } from '@core';

export const renderModule = defineModule({
  name: 'render',
  version: '1.0.0',
  coreApi: '^1.7.0',
  status: 'experimental',
  description: 'Render lens: navigation timing and Web Vitals (TTFB, FCP, LCP, CLS) per page, with budgets.',
});

/** Google's "good" thresholds; clients override per metric in lenses.render.options.budgets. */
export const DEFAULT_RENDER_BUDGETS = { ttfb: 800, fcp: 1800, lcp: 2500, cls: 0.1 } as const;
type RenderMetric = keyof typeof DEFAULT_RENDER_BUDGETS;

registerLens({
  name: 'render',
  module: renderModule.name,
  async inspect({ page, label, testInfo, options }) {
    const budgets = {
      ...DEFAULT_RENDER_BUDGETS,
      ...(options.budgets as Partial<Record<RenderMetric, number>>),
    };
    // Buffered observers return entries recorded since navigation; read once, after the page is ready.
    const values = await page.evaluate(async () => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
      const observe = (type: string) =>
        new Promise<PerformanceEntry[]>((resolve) => {
          try {
            const po = new PerformanceObserver((list) => resolve(list.getEntries()));
            po.observe({ type, buffered: true });
            setTimeout(() => resolve([]), 250);
          } catch {
            resolve([]);
          }
        });
      const lcp = (await observe('largest-contentful-paint')).at(-1)?.startTime;
      const shifts = (await observe('layout-shift')) as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[];
      return {
        ttfb: nav ? nav.responseStart - nav.requestStart : undefined,
        fcp,
        lcp,
        cls: shifts.filter((s) => !s.hadRecentInput).reduce((sum, s) => sum + s.value, 0),
      };
    });
    const findings: LensFinding[] = [];
    for (const metric of Object.keys(DEFAULT_RENDER_BUDGETS) as RenderMetric[]) {
      const value = values[metric];
      if (value === undefined) continue;
      const rounded = metric === 'cls' ? Math.round(value * 1000) / 1000 : Math.round(value);
      await attachMetric(testInfo, {
        name: `render.${metric}.${label}`,
        value: rounded,
        unit: metric === 'cls' ? 'score' : 'ms',
        budget: { max: budgets[metric] },
      });
      if (rounded > budgets[metric])
        findings.push({
          level: 'red',
          message: `${metric.toUpperCase()} ${rounded} over budget ${budgets[metric]}`,
        });
    }
    return findings;
  },
});
