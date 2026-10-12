import type { Page } from '@playwright/test';
import { checkScreen, describeLocator, primaryOf, type ScreenDefinition } from './screens';

/** What a screen looked like at one point in time (#110): element status, test ids, accessibility tree. */
export interface ScreenScan {
  screen: string;
  elements: Record<string, { status: string; count: number; locator: string }>;
  testIds: string[];
  aria: string[];
}

export interface ScreenChange {
  level: 'red' | 'amber';
  what: string;
}

/** Scans the screen currently open on the page. */
export async function scanScreen(
  page: Page,
  screen: ScreenDefinition,
  testIdAttribute = 'data-testid',
): Promise<ScreenScan> {
  const checks = await checkScreen(page, screen, 1_000);
  const testIds = await page.$$eval(
    `[${testIdAttribute}]`,
    (els, attr) => els.map((e) => e.getAttribute(attr) ?? ''),
    testIdAttribute,
  );
  const aria = (await page.locator('body').ariaSnapshot()).split('\n').map((l) => l.trimEnd());
  return {
    screen: screen.name,
    elements: Object.fromEntries(
      checks.map((c) => [
        c.key,
        { status: c.status, count: c.count, locator: describeLocator(primaryOf(screen.elements[c.key]!)) },
      ]),
    ),
    testIds: [...new Set(testIds)].sort((a, b) => a.localeCompare(b, 'en')),
    aria,
  };
}

/** Differences that matter to tests: broken or healed elements (red/amber), removed test ids, accessibility changes. */
export function diffScans(baseline: ScreenScan, current: ScreenScan, maxAriaLines = 10): ScreenChange[] {
  const changes: ScreenChange[] = [];
  for (const [key, now] of Object.entries(current.elements)) {
    const before = baseline.elements[key];
    if (now.status === 'missing')
      changes.push({
        level: 'red',
        what: `${current.screen}.${key}: ${now.locator} no longer matches${before?.status === 'ok' ? ' (matched in the baseline)' : ''}`,
      });
    else if (now.status === 'healed')
      changes.push({
        level: 'amber',
        what: `${current.screen}.${key}: ${now.locator} broken, found by a fallback`,
      });
  }
  const ids = new Set(current.testIds);
  for (const id of baseline.testIds.filter((i) => !ids.has(i)))
    changes.push({ level: 'amber', what: `${current.screen}: test id "${id}" removed` });
  const before = new Set(baseline.aria);
  const after = new Set(current.aria);
  const removed = baseline.aria.filter((l) => !after.has(l));
  const added = current.aria.filter((l) => !before.has(l));
  for (const l of removed.slice(0, maxAriaLines))
    changes.push({ level: 'amber', what: `${current.screen}: accessibility tree lost ${l.trim()}` });
  for (const l of added.slice(0, maxAriaLines))
    changes.push({ level: 'amber', what: `${current.screen}: accessibility tree gained ${l.trim()}` });
  return changes;
}
