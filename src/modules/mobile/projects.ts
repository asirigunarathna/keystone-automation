import { devices, type Project } from '@playwright/test';
import { FrameworkError, type FrameworkConfig } from '@core';
import { z } from 'zod';
import { mobileModule } from './module';

export const mobileOptionsSchema = z.object({
  enabled: z.boolean().optional(),
  version: z.string().optional(),
  /** Playwright device names, e.g. "Pixel 7", "iPhone 15", "iPad Mini". */
  devices: z.array(z.string()).min(1).default(['Pixel 7', 'iPhone 15']),
  /** Suite tags that run on every device; whole-tag match. */
  tags: z.array(z.string().regex(/^@/)).default(['@smoke']),
  /** chromium is cheap and local; webkit is closer to iOS Safari when installed. */
  engine: z.enum(['chromium', 'webkit']).default('chromium'),
});
export type MobileOptions = z.output<typeof mobileOptionsSchema>;

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * One project per device profile, running the client's web journeys (tests/web) filtered to the
 * chosen tags. Project names start with "mobile-" so results never read as real-device coverage.
 */
export function mobileProjects(config: FrameworkConfig, { testDir }: { testDir: string }): Project[] {
  if (!config.web) return [];
  const options = mobileOptionsSchema.parse(config.modules[mobileModule.name] ?? {});
  const unknown = options.devices.filter((d) => !devices[d]);
  if (unknown.length)
    throw new FrameworkError(`Unknown device profile(s): ${unknown.join(', ')}`, 'MOBILE_UNKNOWN_DEVICE');
  // Same test-id contract as the web projects (modules depend on core only, so read it from config).
  const testIdAttribute =
    (config.modules.web as { testIdAttribute?: string } | undefined)?.testIdAttribute ?? 'data-testid';
  const grep = new RegExp(options.tags.map((t) => `${escape(t)}(?![\\w:-])`).join('|'));
  return options.devices.map((device) => ({
    name: `mobile-${slug(device)}`,
    testDir,
    testMatch: '**/tests/web/**/*.spec.ts',
    grep,
    metadata: { module: mobileModule.name, layer: `emulation:${device}` },
    use: {
      ...devices[device],
      browserName: options.engine,
      baseURL: config.web!.baseUrl,
      headless: config.web!.headless,
      actionTimeout: config.web!.defaultTimeoutMs,
      testIdAttribute,
    },
  }));
}
