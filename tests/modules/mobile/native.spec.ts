import { expect, test, type TestInfo } from '@playwright/test';
import type { FrameworkConfig } from '../../../src/core';
import '../../../src/adapters';
import {
  inWebview,
  mobileProjects,
  nativeSchema,
  nativeSession,
  withNativeSession,
  type NativeDriver,
  type RemoteOptions,
} from '../../../src/modules/mobile';

/** Native apps and cloud browsers (#27, #116): projects, sessions and teardown without devices. */
const config = (mobile: object, web = true) =>
  ({
    client: 'acme',
    env: 'dev',
    ...(web ? { web: { baseUrl: 'http://keystone.test/', headless: true, defaultTimeoutMs: 5_000 } } : {}),
    modules: { mobile },
    adapters: {},
  }) as unknown as FrameworkConfig;

async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => T | Promise<T>): Promise<T> {
  const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const BS = { BROWSERSTACK_USERNAME: 'qa-bot', BROWSERSTACK_ACCESS_KEY: 'k3y', KEYSTONE_BUILD: 'acme dev 42' };
const android = { platform: 'android', device: 'Google Pixel 8', app: 'bs://abc', cloud: 'browserstack' };

test('cloud browsers run the web journeys through Playwright connect, one project per entry', async () => {
  const projects = await withEnv(BS, () =>
    mobileProjects(
      config({
        devices: ['Pixel 7'],
        cloud: {
          adapter: 'browserstack',
          browsers: [{ browser: 'edge' }, { browser: 'webkit', os: 'OS X', osVersion: 'Sonoma' }],
        },
      }),
      { testDir: 'clients/acme' },
    ),
  );
  expect(projects.map((p) => p.name)).toEqual([
    'mobile-pixel-7',
    'cloud-browserstack-edge',
    'cloud-browserstack-webkit-os-x-sonoma',
  ]);
  const edge = projects[1]!;
  expect(edge.testMatch).toBe('**/tests/web/**/*.spec.ts');
  expect(edge.metadata).toEqual({ module: 'mobile', layer: 'cloud:browserstack' });
  expect(edge.use).toMatchObject({ browserName: 'chromium', baseURL: 'http://keystone.test/' });
  const endpoint = new URL(
    (edge.use as { connectOptions: { wsEndpoint: string } }).connectOptions.wsEndpoint,
  );
  expect(JSON.parse(endpoint.searchParams.get('caps')!)).toMatchObject({
    browser: 'edge',
    build: 'acme dev 42',
    name: 'cloud-browserstack-edge',
  });
  expect(projects[2]!.use).toMatchObject({ browserName: 'webkit' });
});

test('without cloud credentials the cloud projects are left out with a warning', async () => {
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (m: string) => warnings.push(m);
  try {
    const projects = await withEnv(
      {
        BROWSERSTACK_USERNAME: undefined,
        BROWSERSTACK_ACCESS_KEY: undefined,
        KEYSTONE_CLOUD_WARNED: undefined,
      },
      () =>
        mobileProjects(config({ cloud: { adapter: 'browserstack', browsers: [{ browser: 'chrome' }] } }), {
          testDir: 'clients/acme',
        }),
    );
    expect(projects.map((p) => p.name)).toEqual(['mobile-pixel-7', 'mobile-iphone-15']);
  } finally {
    console.warn = warn;
  }
  expect(warnings[0]).toContain('BROWSERSTACK_USERNAME');
});

test('a cloud without Playwright connect, or an unknown cloud, fails at config time', () => {
  expect(() =>
    mobileProjects(config({ cloud: { adapter: 'saucelabs', browsers: [{ browser: 'chrome' }] } }), {
      testDir: 'x',
    }),
  ).toThrow(expect.objectContaining({ code: 'MOBILE_CLOUD_UNSUPPORTED' }));
  expect(() =>
    mobileProjects(config({ native: [{ ...android, cloud: 'browsrstack' }] }), { testDir: 'x' }),
  ).toThrow(expect.objectContaining({ code: 'ADAPTER_NOT_FOUND' }));
});

test('native projects run tests/mobile specs one at a time, also for clients without web', () => {
  const [project, ...rest] = mobileProjects(config({ native: [android] }, false), {
    testDir: 'clients/acme',
  });
  expect(rest).toEqual([]);
  expect(project).toMatchObject({
    name: 'mobile-native-android-google-pixel-8',
    testMatch: '**/tests/mobile/**/*.spec.ts',
    fullyParallel: false,
    timeout: 300_000,
    metadata: {
      module: 'mobile',
      layer: 'native:browserstack',
      native: { platform: 'android', tags: ['@smoke'] },
    },
  });
});

test('a local Appium session gets standard W3C capabilities, extended by client capabilities', async () => {
  const native = nativeSchema.parse({
    platform: 'ios',
    device: 'iPhone 15',
    osVersion: '17.5',
    app: '/apps/acme.app',
    capabilities: { 'appium:autoAcceptAlerts': true },
  });
  expect(await nativeSession(config({}), native, 'login')).toEqual({
    protocol: 'http',
    hostname: '127.0.0.1',
    port: 4723,
    path: '/',
    capabilities: {
      platformName: 'iOS',
      'appium:automationName': 'XCUITest',
      'appium:deviceName': 'iPhone 15',
      'appium:platformVersion': '17.5',
      'appium:app': '/apps/acme.app',
      'appium:autoAcceptAlerts': true,
    },
    logLevel: 'warn',
    connectionRetryTimeout: 180_000,
    connectionRetryCount: 1,
  });
});

test('a cloud session takes credentials from the secrets chain and the vendor hub', async () => {
  const native = nativeSchema.parse(android);
  const options = await withEnv(BS, () => nativeSession(config({}), native, 'checkout › pays'));
  expect(options).toMatchObject({
    protocol: 'https',
    hostname: 'hub.browserstack.com',
    port: 443,
    path: '/wd/hub',
  });
  expect(options.capabilities['bstack:options']).toMatchObject({
    userName: 'qa-bot',
    accessKey: 'k3y',
    buildName: 'acme dev 42',
    sessionName: 'checkout › pays',
  });
  await expect(
    withEnv({ BROWSERSTACK_USERNAME: undefined, BROWSERSTACK_ACCESS_KEY: undefined }, () =>
      nativeSession(config({}), native, 'x'),
    ),
  ).rejects.toMatchObject({ code: 'MOBILE_CLOUD_CREDENTIALS' });
});

/** A driver that records what the session did. */
function fakeDriver() {
  const calls: string[] = [];
  const driver: NativeDriver = {
    sessionId: 's-1',
    $: () => Promise.reject(new Error('not used')),
    executeScript: async (script) => {
      calls.push(`script ${script}`);
      return null;
    },
    takeScreenshot: async () => {
      calls.push('screenshot');
      return Buffer.from('png').toString('base64');
    },
    getPageSource: async () => {
      calls.push('source');
      return '<hierarchy/>';
    },
    deleteSession: async () => {
      calls.push('delete');
    },
  };
  return { driver, calls };
}

const info = (status: 'passed' | 'failed', native?: object) => {
  const attachments: string[] = [];
  const testInfo = {
    project: { metadata: native ? { native } : {} },
    titlePath: ['checkout.spec.ts', 'checkout', 'pays'],
    status,
    expectedStatus: 'passed',
    error: status === 'failed' ? { message: 'expected "Paid"\nstack' } : undefined,
    attach: async (name: string) => {
      attachments.push(name);
    },
  } as unknown as TestInfo;
  return { testInfo, attachments };
};

test('a passing session reports passed to the cloud and always closes', async () => {
  const { driver, calls } = fakeDriver();
  const { testInfo, attachments } = info('passed', android);
  let opened: RemoteOptions | undefined;
  await withEnv(BS, () =>
    withNativeSession(
      testInfo,
      async (o) => {
        opened = o;
        return driver;
      },
      async (d) => {
        expect(d.sessionId).toBe('s-1');
      },
    ),
  );
  expect(opened?.capabilities['bstack:options']).toMatchObject({ sessionName: 'checkout › pays' });
  expect(attachments).toEqual([]);
  expect(calls).toEqual([
    'script browserstack_executor: {"action":"setSessionStatus","arguments":{"status":"passed","reason":""}}',
    'delete',
  ]);
});

test('a failing session keeps a screenshot and the screen source, and reports the reason', async () => {
  const { driver, calls } = fakeDriver();
  const { testInfo, attachments } = info('failed', android);
  await withEnv(BS, () =>
    withNativeSession(
      testInfo,
      async () => driver,
      async () => undefined,
    ),
  );
  expect(attachments).toEqual(['screenshot', 'page-source']);
  expect(calls).toEqual([
    'screenshot',
    'source',
    'script browserstack_executor: {"action":"setSessionStatus","arguments":{"status":"failed","reason":"expected \\"Paid\\""}}',
    'delete',
  ]);
});

test('nativeApp outside a native project fails with a pointer to the config', async () => {
  const { testInfo } = info('passed');
  await expect(
    withNativeSession(
      testInfo,
      async () => fakeDriver().driver,
      async () => undefined,
    ),
  ).rejects.toMatchObject({ code: 'MOBILE_NATIVE_PROJECT' });
});

test.describe('hybrid apps (#567)', () => {
  const fakeDriver = (appearsAfter = 0) => {
    let calls = 0;
    const switched: string[] = [];
    const driver = {
      sessionId: 'hybrid',
      $: async () => ({}) as never,
      executeScript: async () => null,
      takeScreenshot: async () => '',
      getPageSource: async () => '',
      deleteSession: async () => undefined,
      getContexts: async () =>
        calls++ >= appearsAfter ? ['NATIVE_APP', 'WEBVIEW_io.appium.android.apis'] : ['NATIVE_APP'],
      switchContext: async (name: string) => void switched.push(name),
    };
    return { driver, switched };
  };

  test('steps run inside the webview and the session returns to native', async () => {
    const { driver, switched } = fakeDriver();
    const title = await inWebview(driver, async () => 'page title');
    expect(title).toBe('page title');
    expect(switched).toEqual(['WEBVIEW_io.appium.android.apis', 'NATIVE_APP']);
  });

  test('a webview that loads late is waited for', async () => {
    const { driver, switched } = fakeDriver(3);
    await inWebview(driver, async () => undefined, { interval: 1 });
    expect(switched[0]).toBe('WEBVIEW_io.appium.android.apis');
  });

  test('a failing step still returns to native; no webview is a clear error', async () => {
    const { driver, switched } = fakeDriver();
    await expect(inWebview(driver, () => Promise.reject(new Error('step failed')))).rejects.toThrow(
      'step failed',
    );
    expect(switched.at(-1)).toBe('NATIVE_APP');
    const { driver: never } = fakeDriver(1_000_000);
    await expect(inWebview(never, async () => undefined, { timeout: 20, interval: 5 })).rejects.toThrow(
      /No webview context within 20 ms \(contexts: NATIVE_APP\)/,
    );
  });
});

test('without a reachable local Appium the case is skipped with its reason, or fails when devices are required (#615)', async () => {
  const local = {
    platform: 'android',
    device: 'keystone-pixel',
    app: '/apps/app.apk',
    server: 'http://127.0.0.1:9/',
  };
  const skipped: string[] = [];
  const { testInfo } = info('passed', local);
  (testInfo as unknown as { skip: (c: boolean, r: string) => void }).skip = (_c, reason) => {
    skipped.push(reason);
    throw new Error('skipped');
  };
  let connected = false;
  const connect = async () => {
    connected = true;
    return fakeDriver().driver;
  };
  await expect(withNativeSession(testInfo, connect, async () => undefined)).rejects.toThrow('skipped');
  expect(skipped[0]).toMatch(/No local Appium answering at http:\/\/127\.0\.0\.1:9\/.*DEVICES\.md/);
  expect(connected).toBe(false);
  await withEnv({ KEYSTONE_REQUIRE_DEVICES: '1' }, async () => {
    await expect(withNativeSession(testInfo, connect, async () => undefined)).rejects.toMatchObject({
      code: 'MOBILE_DEVICE_UNREACHABLE',
    });
  });
});
