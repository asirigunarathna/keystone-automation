import fs from 'node:fs';
import path from 'node:path';
import { test as base } from '@playwright/test';
import { attachMetric, clientRoot, FrameworkError, loadConfig, useModule } from '@core';
import { runK6, type K6Summary } from './k6';
import { perfModule } from './module';
import { resolvePerfOptions, type PerfBudgets } from './settings';

const withoutTrailingSlashes = (url: string): string => {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end--;
  return url.slice(0, end);
};

export interface PerfRunOptions {
  /** Profile from modules.perf.profiles; defaults to PERF_PROFILE or "smoke". */
  profile?: string;
  /** Overrides the module budgets for this case. */
  budgets?: PerfBudgets;
}

export interface PerfFixtures {
  perf: {
    /** Runs clients/<client>/perf/<script>.js against the API base URL and checks its budgets. */
    run(script: string, options?: PerfRunOptions): Promise<K6Summary>;
  };
}

export const test = base.extend<PerfFixtures>({
  perf: async ({}, use, testInfo) => {
    const config = loadConfig();
    useModule(perfModule.name, config);
    const options = resolvePerfOptions(config);
    await use({
      async run(script, { profile = process.env.PERF_PROFILE ?? 'smoke', budgets } = {}) {
        const file = path.join(clientRoot(config.client), 'perf', `${script}.js`);
        if (!fs.existsSync(file)) throw new FrameworkError(`No perf script ${file}`, 'PERF_SCRIPT_MISSING');
        const shape = options.profiles[profile];
        if (!shape) throw new FrameworkError(`No perf profile "${profile}"`, 'PERF_PROFILE_UNKNOWN');
        const baseUrl = config.api?.baseUrl;
        if (!baseUrl)
          throw new FrameworkError('Perf needs api.baseUrl in the client config', 'PERF_NO_BASE_URL');

        const {
          summary,
          executor,
          file: summaryFile,
        } = await runK6({
          script: file,
          baseUrl: withoutTrailingSlashes(baseUrl), // scripts join paths as `${BASE_URL}/path`
          ...shape,
          outDir: testInfo.outputPath('k6'),
          image: options.image,
        });
        await testInfo.attach('k6-summary', { path: summaryFile, contentType: 'application/json' });

        const limits = { ...options.budgets, ...budgets };
        const checks: [string, number, string, { min?: number; max?: number }][] = [
          ['p95', summary.p95, 'ms', { max: limits.p95 }],
          ['p99', summary.p99, 'ms', { max: limits.p99 }],
          ['error-rate', summary.errorRate, 'ratio', { max: limits.errorRate }],
          ['rps', summary.rps, 'req/s', { min: limits.minRps }],
        ];
        const over: string[] = [];
        for (const [name, raw, unit, budget] of checks) {
          const value = unit === 'ratio' ? Math.round(raw * 10_000) / 10_000 : Math.round(raw * 10) / 10;
          const hasBudget = budget.max !== undefined || budget.min !== undefined;
          await attachMetric(testInfo, {
            name: `perf.${script}.${name}`,
            value,
            unit,
            budget: hasBudget ? budget : undefined,
          });
          if (budget.max !== undefined && value > budget.max)
            over.push(`${name} ${value}${unit === 'ms' ? ' ms' : ''} over ${budget.max}`);
          if (budget.min !== undefined && value < budget.min)
            over.push(`${name} ${value} under ${budget.min}`);
        }
        testInfo.annotations.push({
          type: 'perf',
          description: `${script} · ${profile} (${shape.vus} VUs, ${shape.duration}, ${executor}): p95 ${Math.round(summary.p95)} ms · p99 ${Math.round(summary.p99)} ms · errors ${(summary.errorRate * 100).toFixed(2)}% · ${summary.rps.toFixed(1)} req/s`,
        });
        if (summary.thresholdsFailed) over.push('k6 thresholds in the script were crossed');
        if (over.length)
          throw new FrameworkError(
            `Performance budgets (${script}, ${profile}): ${over.join('; ')}`,
            'PERF_OVER_BUDGET',
          );
        return summary;
      },
    });
  },
});
