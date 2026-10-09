import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import {
  FrameworkError,
  loadConfig,
  METRIC_CONTENT_TYPE,
  useModule,
  type FrameworkConfig,
  type Metric,
} from '../../../src/core';
import {
  BasePage,
  PAGE_READY_METRIC,
  resolveWebConfig,
  test,
  webModule,
  webProjects,
} from '../../../src/modules/web';
import { captureDom } from '../../../src/modules/web/fixtures';

const ORIGIN = 'http://keystone.test/';
// Demo config for the defaults every client gets, with web settings pinned for these tests.
const base: FrameworkConfig = {
  ...loadConfig(),
  client: 'self-test',
  env: 'dev',
  web: { baseUrl: ORIGIN, headless: true, defaultTimeoutMs: 5_000 },
  modules: {},
  adapters: {},
};

const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return e instanceof FrameworkError ? e.code : 'UNEXPECTED';
  }
  return undefined;
};

class GreetingPage extends BasePage {
  protected readonly path = './greeting';
  readonly heading = this.page.getByRole('heading', { name: 'Hello' });
  protected readonly readyIndicator = this.heading;
}

async function serveGreeting(page: Page): Promise<void> {
  await page.route(`${ORIGIN}**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Greeting</title><h1>Hello</h1>' }),
  );
}

test.describe('web module', () => {
  test('registers as a stable, versioned module', () => {
    expect(webModule).toMatchObject({ name: 'web', status: 'stable', version: '1.4.0' });
  });

  test('contributes one project per known browser, tagged for the results model', () => {
    const projects = webProjects(base, {
      testDir: 'clients/x/tests/web',
      browsers: ['chromium', ' webkit', 'opera'],
    });
    expect(projects.map((p) => p.name)).toEqual(['web-chromium', 'web-webkit']);
    expect(projects[1]).toMatchObject({
      testDir: 'clients/x/tests/web',
      metadata: { module: 'web', layer: 'webkit' },
      use: { baseURL: ORIGIN, headless: true, actionTimeout: 5_000, testIdAttribute: 'data-testid' },
    });
    expect(webProjects({ ...base, web: undefined }, { testDir: 'x' })).toEqual([]);
  });

  test('applies the client-agreed test-id attribute to every browser project', () => {
    const projects = webProjects(
      { ...base, modules: { web: { enabled: true, testIdAttribute: 'data-qa' } } },
      { testDir: 'clients/x', browsers: ['chromium', 'firefox'] },
    );
    expect(projects.map((p) => (p.use as { testIdAttribute?: string } | undefined)?.testIdAttribute)).toEqual(
      ['data-qa', 'data-qa'],
    );
  });

  test('is blocked when the client switches the module off', () => {
    expect(codeOf(() => useModule(webModule.name, { modules: { web: { enabled: false } } }))).toBe(
      'MODULE_DISABLED',
    );
  });

  test('validates module options from client config', () => {
    expect(resolveWebConfig(base).options).toEqual({
      enabled: true,
      captureDomOnFailure: true,
      testIdAttribute: 'data-testid',
    });
    expect(
      resolveWebConfig({ ...base, modules: { web: { enabled: true, pageReadyBudgetMs: 2_000 } } }).options,
    ).toMatchObject({ pageReadyBudgetMs: 2_000 });
    expect(
      resolveWebConfig({ ...base, modules: { web: { enabled: true, version: '^1.0.0' } } }).options,
    ).toMatchObject({ version: '^1.0.0' });
    expect(codeOf(() => resolveWebConfig({ ...base, web: undefined }))).toBe('WEB_NOT_CONFIGURED');
    expect(
      codeOf(() => resolveWebConfig({ ...base, modules: { web: { enabled: true, pageReadyBudget: 1 } } })),
    ).toBe('WEB_INVALID_OPTIONS');
  });

  test.describe('openPage', () => {
    test.use({ baseURL: ORIGIN });

    test('opens a page object and records its ready time as a metric', async ({
      page,
      openPage,
      webConfig,
    }, testInfo) => {
      await serveGreeting(page);
      const greeting = await openPage(GreetingPage);
      await expect(greeting.heading).toBeVisible();

      const metrics = testInfo.attachments
        .filter((a) => a.contentType === METRIC_CONTENT_TYPE)
        .map((a) => JSON.parse(a.body!.toString()) as Metric)
        // Lenses enabled by the client config add their own metrics (#74); page-ready is recorded once.
        .filter((m) => m.name === PAGE_READY_METRIC);
      expect(metrics).toHaveLength(1);
      expect(metrics[0]).toMatchObject({ name: PAGE_READY_METRIC, unit: 'ms' });
      expect(metrics[0]!.value).toBeGreaterThanOrEqual(0);
      expect(metrics[0]!.budget?.max).toBe(webConfig.options.pageReadyBudgetMs);
    });
  });

  test('captures the DOM as a file attachment for the results model', async ({ page }, testInfo) => {
    await serveGreeting(page);
    await page.goto(`${ORIGIN}greeting`);
    await captureDom(page, testInfo);

    const dom = testInfo.attachments.find((a) => a.name === 'dom');
    expect(dom).toMatchObject({ contentType: 'text/html' });
    expect(readFileSync(dom!.path!, 'utf8')).toContain('<h1>Hello</h1>');
  });
});
