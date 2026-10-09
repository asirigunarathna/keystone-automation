import type { Locator, Page } from '@playwright/test';
import { z } from 'zod';

/**
 * Screen definitions (#258): a screen's elements described once, in the locator strategy's order
 * (test id → role and name → label → placeholder → text; docs/locator-strategy.md). The generator
 * turns them into ui objects; the scanner checks them against the live app (#110); fallbacks heal a
 * broken primary locator at run time, reported as amber with a proposed fix (#111).
 */
const locatorDefSchema = z
  .object({
    testId: z.string().min(1).optional(),
    role: z.string().min(1).optional(),
    name: z.string().min(1).optional(),
    label: z.string().min(1).optional(),
    placeholder: z.string().min(1).optional(),
    text: z.string().min(1).optional(),
  })
  .strict()
  .refine((d) => d.testId || d.role || d.label || d.placeholder || d.text, 'an element needs a locator');
export type LocatorDef = z.infer<typeof locatorDefSchema>;

export const elementDefSchema = z.intersection(
  locatorDefSchema,
  z.object({
    /** A list (e.g. table rows) rather than one element. */
    many: z.boolean().optional(),
    /** Present only in some states (after an action); scans and healing skip it when absent. */
    optional: z.boolean().optional(),
    fallbacks: z.array(locatorDefSchema).default([]),
  }),
);
export type ElementDef = z.input<typeof elementDefSchema>;

export const screenDefinitionSchema = z
  .object({
    name: z.string().regex(/^[A-Z][A-Za-z0-9]*$/),
    /** Path relative to the web base URL. */
    path: z.string(),
    /** Element whose visibility proves the screen is ready. */
    ready: z.string(),
    elements: z.record(z.string().regex(/^[a-z][A-Za-z0-9]*$/), elementDefSchema),
  })
  .refine((s) => s.ready in s.elements, 'ready must name one of the elements');
export type ScreenDefinition = z.input<typeof screenDefinitionSchema>;

const PRIMARY_KEYS = ['testId', 'role', 'name', 'label', 'placeholder', 'text'] as const;

/** The locator-strategy part of an element (without many, optional, fallbacks). */
export const primaryOf = (def: ElementDef): LocatorDef =>
  Object.fromEntries(PRIMARY_KEYS.filter((k) => def[k] !== undefined).map((k) => [k, def[k]])) as LocatorDef;

/** Human-readable form, for reports and proposals. */
export const describeLocator = (d: LocatorDef): string =>
  d.testId
    ? `testId "${d.testId}"`
    : d.role
      ? `role ${d.role}${d.name ? ` "${d.name}"` : ''}`
      : d.label
        ? `label "${d.label}"`
        : d.placeholder
          ? `placeholder "${d.placeholder}"`
          : `text "${d.text}"`;

export function locatorFor(page: Page, d: LocatorDef): Locator {
  if (d.testId) return page.getByTestId(d.testId);
  if (d.role)
    return page.getByRole(
      d.role as Parameters<Page['getByRole']>[0],
      d.name ? { name: d.name, exact: true } : {},
    );
  if (d.label) return page.getByLabel(d.label, { exact: true });
  if (d.placeholder) return page.getByPlaceholder(d.placeholder, { exact: true });
  return page.getByText(d.text!, { exact: true });
}

/** Fallbacks that healed an element on a page, recorded by checkScreen at page-ready (#111). */
const healed = new WeakMap<Page, Map<string, LocatorDef>>();

const elementOf = (screen: ScreenDefinition, key: string): ElementDef => {
  const def = screen.elements[key];
  if (!def) throw new Error(`${screen.name} has no element "${key}"`);
  return def;
};

/**
 * The element's locator: the primary, or the fallback that healed it on this page. Never a union of
 * both, so a healed element still resolves to exactly the element it did before (strict mode).
 */
export function screenElement(page: Page, screen: ScreenDefinition, key: string): Locator {
  const def = elementOf(screen, key);
  return locatorFor(page, healed.get(page)?.get(`${screen.name}.${key}`) ?? primaryOf(def));
}

/** The ready indicator: primary or any fallback, first visible, so a broken primary cannot block page-ready. */
export function readyElement(page: Page, screen: ScreenDefinition): Locator {
  const def = elementOf(screen, screen.ready);
  return (def.fallbacks ?? [])
    .reduce((loc, f) => loc.or(locatorFor(page, f)), locatorFor(page, primaryOf(def)))
    .first();
}

export type ElementStatus = 'ok' | 'healed' | 'missing' | 'absent-optional';

export interface ElementCheck {
  key: string;
  status: ElementStatus;
  primary: LocatorDef;
  count: number;
  /** The fallback that matched when the primary did not. */
  healedBy?: LocatorDef;
}

/**
 * Checks every element on the current page: primary match, healed by a fallback (recorded, so the
 * element's locator uses the fallback from now on), or missing. Elements absent when the screen is
 * ready (optional ones) are not healed; the scan (#110) covers them.
 */
export async function checkScreen(
  page: Page,
  screen: ScreenDefinition,
  settleMs = 2_000,
): Promise<ElementCheck[]> {
  const checks: ElementCheck[] = [];
  for (const [key, def] of Object.entries(screen.elements)) {
    const primary = primaryOf(def);
    const primaryLocator = locatorFor(page, primary);
    // Screens render progressively: give a required element a moment before calling it broken.
    if (!def.optional)
      await primaryLocator
        .first()
        .waitFor({ state: 'attached', timeout: settleMs })
        .catch(() => undefined);
    const count = await primaryLocator.count();
    if (count > 0) {
      checks.push({ key, status: 'ok', primary, count });
      continue;
    }
    let healedBy: LocatorDef | undefined;
    for (const f of def.fallbacks ?? []) {
      // A fallback heals only when it is unambiguous: one element, or a list for list elements.
      const matches = await locatorFor(page, f).count();
      if (matches === 1 || (def.many && matches > 0)) {
        healedBy = f;
        break;
      }
    }
    if (healedBy) {
      const map = healed.get(page) ?? new Map<string, LocatorDef>();
      map.set(`${screen.name}.${key}`, healedBy);
      healed.set(page, map);
    }
    checks.push({
      key,
      primary,
      count: 0,
      healedBy,
      status: healedBy ? 'healed' : def.optional ? 'absent-optional' : 'missing',
    });
  }
  return checks;
}
