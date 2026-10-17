import { z } from 'zod';
import type { FrameworkConfig } from '@core';

export const perfBudgetsSchema = z.object({
  /** 95th / 99th percentile request duration, ms. */
  p95: z.number().positive().optional(),
  p99: z.number().positive().optional(),
  /** Share of failed requests, 0–1. */
  errorRate: z.number().min(0).max(1).optional(),
  /** Requests per second the system must sustain. */
  minRps: z.number().positive().optional(),
});
export type PerfBudgets = z.infer<typeof perfBudgetsSchema>;

const profileSchema = z.object({
  vus: z.number().int().positive(),
  duration: z.string().regex(/^\d+[smh]$/),
  /** Unmeasured warm-up before the measured run (one user), so a cold start never decides a budget (#615). */
  warmup: z
    .string()
    .regex(/^\d+[smh]$/)
    .optional(),
});

export const perfOptionsSchema = z.object({
  enabled: z.boolean().optional(),
  version: z.string().optional(),
  /** Pinned k6 image used when no local k6 binary is installed (ADR 0012). */
  image: z.string().default('grafana/k6:2.3.0'),
  /** PERF_PROFILE picks one; smoke is the default so gates stay cheap. */
  profiles: z.record(z.string(), profileSchema).default({
    smoke: { vus: 2, duration: '10s', warmup: '5s' },
    load: { vus: 20, duration: '2m', warmup: '15s' },
  }),
  budgets: perfBudgetsSchema.default({ p95: 800, errorRate: 0.01 }),
});
export type PerfOptions = z.output<typeof perfOptionsSchema>;

export const resolvePerfOptions = (config: FrameworkConfig): PerfOptions =>
  perfOptionsSchema.parse(config.modules.perf ?? {});
