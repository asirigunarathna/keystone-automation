import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { defineModule, registerLens, type LensFinding } from '@core';

export const a11yModule = defineModule({
  name: 'a11y',
  version: '1.0.0',
  coreApi: '^1.7.0',
  status: 'experimental',
  description: 'Accessibility lens: axe-core over every page a journey opens (WCAG 2.x A/AA by default).',
});

export interface A11yViolation {
  id: string;
  impact: string | null | undefined;
  help: string;
  nodes: number;
}

/**
 * The axe-core violations on the page as it is now (#486): for tests that gate on accessibility,
 * where the lens only reports. WCAG 2.x A and AA by default.
 *
 *   expect((await accessibilityViolations(page)).map((v) => v.id)).not.toContain('color-contrast');
 */
export async function accessibilityViolations(
  page: Page,
  options: { tags?: string[]; exclude?: string[] } = {},
): Promise<A11yViolation[]> {
  let builder = new AxeBuilder({ page }).withTags(
    options.tags ?? ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
  );
  for (const selector of options.exclude ?? []) builder = builder.exclude(selector);
  const { violations } = await builder.analyze();
  return violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length }));
}

/** Impacts that are red; the rest are amber. Automated rules cover part of WCAG only (manual audits remain). */
const RED_IMPACTS = new Set(['critical', 'serious']);

registerLens({
  name: 'a11y',
  module: a11yModule.name,
  async inspect({ page, testInfo, options }) {
    const tags = (options.tags as string[] | undefined) ?? ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
    const exclude = (options.exclude as string[] | undefined) ?? [];
    let builder = new AxeBuilder({ page }).withTags(tags);
    for (const selector of exclude) builder = builder.exclude(selector);
    const { violations } = await builder.analyze();
    if (violations.length) {
      await testInfo.attach('a11y-violations', {
        body: JSON.stringify(
          violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            url: v.helpUrl,
            nodes: v.nodes.length,
          })),
          null,
          2,
        ),
        contentType: 'application/json',
      });
    }
    return violations.map<LensFinding>((v) => ({
      level: RED_IMPACTS.has(v.impact ?? '') ? 'red' : 'amber',
      message: `${v.id} (${v.impact ?? 'n/a'}, ${v.nodes.length} element${v.nodes.length === 1 ? '' : 's'}): ${v.help}`,
    }));
  },
});
