import fs from 'node:fs';
import path from 'node:path';
import { test as base } from '@playwright/test';
import { attachMetric, clientRoot, FrameworkError, loadConfig, useModule } from '@core';
import { type K6Summary, usesBrowser } from './k6';
import { LOAD_SCRIPTS, LOAD_TOOLS, runLoad, type LoadTool } from './tools';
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
  /** The load tool; by default the one whose script exists (perf/<name>.js k6, .jmx JMeter, .py
   * Locust, .yml Artillery, <name>/pom.xml Gatling). */
  tool?: LoadTool;
  /** A named system of the portfolio (client config systems) instead of the main API (#472, #498). */
  system?: string;
  /** Overrides the module budgets for this case. */
  budgets?: PerfBudgets;
}

export interface PerfFixtures {
  perf: {
    /** Runs clients/<client>/perf/<script> in its tool against the API base URL and checks its budgets. */
    run(script: string, options?: PerfRunOptions): Promise<Omit<K6Summary, 'thresholdsFailed'>>;
  };
}

export const test = base.extend<PerfFixtures>({
  perf: async ({}, use, testInfo) => {
    const config = loadConfig();
    useModule(perfModule.name, config);
    const options = resolvePerfOptions(config);
    await use({
      async run(script, { profile = process.env.PERF_PROFILE ?? 'smoke', budgets, tool, system } = {}) {
        const dir = path.join(clientRoot(config.client), 'perf');
        const chosen = tool ?? LOAD_TOOLS.find((t) => fs.existsSync(path.join(dir, LOAD_SCRIPTS[t](script))));
        const file = chosen && path.join(dir, LOAD_SCRIPTS[chosen](script));
        if (!chosen || !file || !fs.existsSync(file))
          throw new FrameworkError(
            `No perf script ${path.join(dir, script)} for any load tool`,
            'PERF_SCRIPT_MISSING',
          );
        // A k6 script that drives a browser runs in the image with Chromium and reports Web Vitals (#639).
        const k6Image = usesBrowser(fs.readFileSync(file, 'utf8')) ? options.browserImage : options.image;
        const shape = options.profiles[profile];
        if (!shape) throw new FrameworkError(`No perf profile "${profile}"`, 'PERF_PROFILE_UNKNOWN');
        const baseUrl = system ? config.systems?.[system]?.baseUrl : config.api?.baseUrl;
        if (!baseUrl)
          throw new FrameworkError(
            system
              ? `Perf: system "${system}" has no address in this environment`
              : 'Perf needs api.baseUrl in the client config',
            'PERF_NO_BASE_URL',
          );

        // Warm-up first, unmeasured: one user against the same script, so caches, pools and JITs are
        // warm before the budget is judged (#615).
        if (shape.warmup)
          await runLoad({
            tool: chosen,
            script: file,
            baseUrl: withoutTrailingSlashes(baseUrl),
            vus: 1,
            duration: shape.warmup,
            outDir: testInfo.outputPath(`${chosen}-warmup`),
            image: chosen === 'k6' ? k6Image : undefined,
            webUrl: config.web?.baseUrl,
          }).catch(() => undefined);
        const {
          summary,
          executor,
          file: summaryFile,
          traces,
        } = await runLoad({
          tool: chosen,
          script: file,
          baseUrl: withoutTrailingSlashes(baseUrl), // scripts join paths as `${BASE_URL}/path`
          ...shape,
          outDir: testInfo.outputPath(chosen),
          image: chosen === 'k6' ? k6Image : undefined,
          webUrl: config.web?.baseUrl,
          jaeger: options.jaeger,
        });
        await testInfo.attach(`${chosen}-results`, { path: summaryFile });
        // Requests under load, opened in their distributed traces (#639).
        for (const t of traces ?? [])
          testInfo.annotations.push({
            type: t.found ? 'trace' : 'trace-missing',
            description: t.found
              ? `${t.url} · ${t.spans} spans · ${t.services.join(', ')}`
              : `${t.id} not in Jaeger`,
          });

        const limits = { ...options.budgets, ...budgets };
        const checks: [string, number, string, { min?: number; max?: number }][] = [
          ['p95', summary.p95, 'ms', { max: limits.p95 }],
          ['p99', summary.p99, 'ms', { max: limits.p99 }],
          ['error-rate', summary.errorRate, 'ratio', { max: limits.errorRate }],
          ['rps', summary.rps, 'req/s', { min: limits.minRps }],
        ];
        // Web Vitals at p75 from a browser scenario; an absent vital (no interaction, no INP) is not judged.
        const vitals = summary.webVitals ?? {};
        for (const [name, value, unit, max] of [
          ['lcp', vitals.lcp, 'ms', limits.lcp],
          ['inp', vitals.inp, 'ms', limits.inp],
          ['cls', vitals.cls, 'score', limits.cls],
        ] as const)
          if (value !== undefined) checks.push([name, value, unit, { max }]);
        const over: string[] = [];
        for (const [name, raw, unit, budget] of checks) {
          const value =
            unit === 'ratio' || unit === 'score'
              ? Math.round(raw * 10_000) / 10_000
              : Math.round(raw * 10) / 10;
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
          description: `${script} · ${chosen} · ${profile} (${shape.vus} VUs, ${shape.duration}, ${executor}): p95 ${Math.round(summary.p95)} ms · p99 ${Math.round(summary.p99)} ms · errors ${(summary.errorRate * 100).toFixed(2)}% · ${summary.rps.toFixed(1)} req/s${summary.webVitals ? ` · Web Vitals p75: LCP ${Math.round(summary.webVitals.lcp ?? 0)} ms, INP ${summary.webVitals.inp === undefined ? 'not measured' : `${Math.round(summary.webVitals.inp)} ms`}, CLS ${(summary.webVitals.cls ?? 0).toFixed(3)}` : ''}`,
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
