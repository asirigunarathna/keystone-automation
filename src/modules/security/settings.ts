import { z } from 'zod';
import type { FrameworkConfig } from '@core';

export const RISKS = ['info', 'low', 'medium', 'high'] as const;
export type Risk = (typeof RISKS)[number];

/** A risk the client accepted, with a reason and an expiry, so acceptance is reviewed (like DEF-002). */
export const acceptedRiskSchema = z.object({
  /** ZAP plugin id, e.g. "10038" (Content Security Policy header not set). */
  plugin: z.string().regex(/^\d+$/),
  reason: z.string().min(10),
  reviewedBy: z.string().min(1),
  expires: z.iso.date(),
});

export const securityOptionsSchema = z.object({
  enabled: z.boolean().optional(),
  version: z.string().optional(),
  /** Pinned ZAP image (container runtime, ADR 0010). */
  image: z.string().default('zaproxy/zap-stable:2.17.0'),
  /** Lowest risk that fails the case; lower risks are reported as amber. */
  failOn: z.enum(RISKS).default('high'),
  spiderMinutes: z.number().int().min(1).max(30).default(1),
  accepted: z.array(acceptedRiskSchema).default([]),
});
export type SecurityOptions = z.output<typeof securityOptionsSchema>;

export const resolveSecurityOptions = (config: FrameworkConfig): SecurityOptions =>
  securityOptionsSchema.parse(config.modules.security ?? {});
