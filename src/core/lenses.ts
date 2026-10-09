import type { Page, TestInfo } from '@playwright/test';
import { z } from 'zod';
import { FrameworkError } from './errors';
import type { FrameworkConfig } from './config/schema';

/**
 * Lenses (#74): non-functional checks that run over functional journeys, so one written journey
 * yields functional, render, accessibility and responsive results without duplicate tests.
 * A module registers a lens; the web module runs every enabled lens on each page a journey opens.
 */

/** Red fails the journey when the lens is enforced; amber is reported, never failing. */
export interface LensFinding {
  level: 'red' | 'amber';
  message: string;
}

export interface LensContext {
  page: Page;
  /** Page object name, e.g. "CheckoutPage". */
  label: string;
  testInfo: TestInfo;
  options: Record<string, unknown>;
}

export interface Lens {
  name: string;
  /** Owning module, guarded by its lifecycle status on every use. */
  module: string;
  inspect(ctx: LensContext): Promise<LensFinding[]>;
}

export const lensSettingsSchema = z.object({
  /** Enforced lenses fail the journey on red findings; others report them as amber. */
  enforce: z.boolean().default(false),
  options: z.record(z.string(), z.unknown()).default({}),
});
export type LensSettings = z.output<typeof lensSettingsSchema>;

const lenses = new Map<string, Lens>();

export function registerLens(lens: Lens): Lens {
  const existing = lenses.get(lens.name);
  if (existing && existing.module !== lens.module)
    throw new FrameworkError(
      `Lens "${lens.name}" registered by ${existing.module} and ${lens.module}`,
      'LENS_CONFLICT',
    );
  lenses.set(lens.name, lens);
  return lens;
}

export const listLenses = (): Lens[] => [...lenses.values()];

/**
 * Lenses on for this run: the client's `lenses` config, plus KEYSTONE_LENSES=a11y,render for an
 * ad hoc run (report mode). Unknown names fail fast.
 */
export function enabledLenses(
  config: Pick<FrameworkConfig, 'lenses'>,
  env: string | undefined = process.env.KEYSTONE_LENSES,
): { lens: Lens; settings: LensSettings }[] {
  const wanted = new Map<string, LensSettings>(Object.entries(config.lenses ?? {}));
  for (const name of (env ?? '')
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean))
    if (!wanted.has(name)) wanted.set(name, lensSettingsSchema.parse({}));
  return [...wanted].map(([name, settings]) => {
    const lens = lenses.get(name);
    if (!lens)
      throw new FrameworkError(
        `Lens "${name}" is not available; known: ${[...lenses.keys()].join(', ') || 'none'} (is its module selected?)`,
        'LENS_NOT_FOUND',
      );
    return { lens, settings };
  });
}
