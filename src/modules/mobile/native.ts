import { test as base, type TestInfo } from '@playwright/test';
import {
  FrameworkError,
  loadConfig,
  resolveSecrets,
  useAdapter,
  useModule,
  type FrameworkConfig,
} from '@core';
import { mobileModule } from './module';
import { buildName, nativeSchema, type NativeOptions } from './projects';

/**
 * Native and hybrid app sessions through Appium 2 and WebdriverIO (ADR 0013, #27). Keystone's own
 * contract over the driver, so screen objects stay stable if the driver changes; WebdriverIO is
 * an optional dependency that only native suites install.
 */
export interface NativeElement {
  click(): Promise<void>;
  setValue(value: string): Promise<void>;
  getText(): Promise<string>;
  isDisplayed(): Promise<boolean>;
  waitForDisplayed(options?: { timeout?: number; reverse?: boolean }): Promise<true | void>;
}

export interface NativeDriver {
  readonly sessionId: string;
  /** Finds an element; prefer accessibility ids: driver.$(a11y('login-button')). */
  $(selector: string): PromiseLike<NativeElement>;
  executeScript(script: string, args: unknown[]): Promise<unknown>;
  takeScreenshot(): Promise<string>;
  getPageSource(): Promise<string>;
  deleteSession(): Promise<void>;
  /** Native and webview contexts of a hybrid app (#567): NATIVE_APP, WEBVIEW_<package>, CHROMIUM. */
  getContexts?(): Promise<unknown[]>;
  switchContext?(name: string): Promise<void>;
}

const contextName = (c: unknown) => (typeof c === 'string' ? c : String((c as { id?: string }).id ?? ''));

/**
 * Runs `steps` inside the app's webview (#567): waits for a webview context to appear, switches to
 * it so web locators (CSS, XPath) work on the page inside the app, and always returns to the
 * native context, even when a step fails. `match` picks the webview when an app has several.
 */
export async function inWebview<T>(
  driver: NativeDriver,
  steps: () => Promise<T>,
  {
    match = /^WEBVIEW|^CHROMIUM/,
    timeout = 20_000,
    interval = 500,
  }: { match?: RegExp; timeout?: number; interval?: number } = {},
): Promise<T> {
  if (!driver.getContexts || !driver.switchContext)
    throw new FrameworkError(
      'This driver cannot switch contexts; hybrid steps need Appium',
      'MOBILE_NO_CONTEXTS',
    );
  const deadline = Date.now() + timeout;
  let webview: string | undefined;
  let seen: string[] = [];
  while (!webview && Date.now() <= deadline) {
    seen = (await driver.getContexts()).map(contextName);
    webview = seen.find((c) => match.test(c));
    if (!webview) await new Promise((r) => setTimeout(r, interval));
  }
  if (!webview)
    throw new FrameworkError(
      `No webview context within ${timeout} ms (contexts: ${seen.join(', ') || 'none'}); is the webview debuggable?`,
      'MOBILE_NO_WEBVIEW',
    );
  await driver.switchContext(webview);
  try {
    return await steps();
  } finally {
    await driver.switchContext('NATIVE_APP');
  }
}

/** WebdriverIO `remote` options: where the Appium server is and what session to start. */
export interface RemoteOptions {
  protocol: 'http' | 'https';
  hostname: string;
  port: number;
  path: string;
  capabilities: Record<string, unknown>;
  logLevel: 'warn';
  connectionRetryTimeout: number;
  connectionRetryCount: number;
}

export type Connect = (options: RemoteOptions) => Promise<NativeDriver>;

/** Accessibility id selector, the stable locator on both platforms (content-desc / accessibilityIdentifier). */
export const a11y = (id: string) => `~${id}`;

/** WebdriverIO, loaded only when a native session starts; clients without native suites never need it. */
const connectWithWebdriverIO: Connect = async (options) => {
  let wdio: { remote: (o: RemoteOptions) => Promise<NativeDriver> };
  try {
    wdio = (await import('webdriverio' as string)) as typeof wdio;
  } catch {
    throw new FrameworkError(
      'Native mobile suites need WebdriverIO: npm install --save-dev webdriverio',
      'MOBILE_DRIVER_MISSING',
    );
  }
  return wdio.remote(options);
};

function remoteOptions(hub: string, capabilities: Record<string, unknown>): RemoteOptions {
  const url = new URL(hub);
  const https = url.protocol === 'https:';
  return {
    protocol: https ? 'https' : 'http',
    hostname: url.hostname,
    port: url.port ? Number(url.port) : https ? 443 : 80,
    path: url.pathname === '/' ? '/' : url.pathname.replace(/\/$/, ''),
    capabilities,
    logLevel: 'warn',
    // Cloud sessions queue for a device; one retry absorbs a dropped connection, not a broken app.
    connectionRetryTimeout: 180_000,
    connectionRetryCount: 1,
  };
}

/**
 * Hub and capabilities for one session: the device cloud's, with credentials from the secrets
 * chain, or a local Appium server with the standard W3C capabilities.
 */
export async function nativeSession(
  config: FrameworkConfig,
  native: NativeOptions,
  name: string,
): Promise<RemoteOptions> {
  const extra = native.capabilities;
  if (!native.cloud) {
    return remoteOptions(native.server, {
      platformName: native.platform === 'android' ? 'Android' : 'iOS',
      'appium:automationName': native.platform === 'android' ? 'UiAutomator2' : 'XCUITest',
      'appium:deviceName': native.device,
      ...(native.osVersion ? { 'appium:platformVersion': native.osVersion } : {}),
      'appium:app': native.app,
      ...extra,
    });
  }
  const cloud = useAdapter('device-cloud', native.cloud, config);
  const secrets = resolveSecrets(config);
  const [username, accessKey] = await Promise.all([
    secrets.get(cloud.credentialKeys.username),
    secrets.get(cloud.credentialKeys.accessKey),
  ]);
  if (!username || !accessKey)
    throw new FrameworkError(
      `Missing ${cloud.credentialKeys.username} or ${cloud.credentialKeys.accessKey} for ${native.cloud}`,
      'MOBILE_CLOUD_CREDENTIALS',
    );
  const { hub, capabilities } = cloud.appium(
    { ...native, build: buildName(config), name },
    { username, accessKey },
  );
  return remoteOptions(hub, { ...capabilities, ...extra });
}

/** Whether a local Appium server answers its status endpoint (a short probe, never a session). */
export async function localDeviceReachable(server: string, timeoutMs = 2_000): Promise<boolean> {
  try {
    const res = await fetch(new URL('status', server.endsWith('/') ? server : `${server}/`), {
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const passed = (info: TestInfo) => info.status === info.expectedStatus;

/** Runs one native session for a test: evidence on failure, outcome on the cloud dashboard, always closed. */
export async function withNativeSession(
  info: TestInfo,
  connect: Connect,
  use: (driver: NativeDriver) => Promise<void>,
): Promise<void> {
  const raw = (info.project.metadata as { native?: unknown }).native;
  if (!raw)
    throw new FrameworkError(
      'nativeApp runs in mobile-native projects (modules.mobile.native in client config)',
      'MOBILE_NATIVE_PROJECT',
    );
  const native = nativeSchema.parse(raw);
  const config = loadConfig();
  useModule(mobileModule.name, config);
  // No local device is a visible skip with its reason, not a failure of the app (#615); a gate that
  // must exercise devices sets KEYSTONE_REQUIRE_DEVICES=1 and an absent device fails the run.
  if (!native.cloud && !(await localDeviceReachable(native.server))) {
    const reason = `No local Appium answering at ${native.server}: start the emulator and Appium (DEVICES.md) or use a device cloud`;
    if (process.env.KEYSTONE_REQUIRE_DEVICES === '1')
      throw new FrameworkError(reason, 'MOBILE_DEVICE_UNREACHABLE');
    info.skip(true, reason);
  }
  const driver = await connect(await nativeSession(config, native, info.titlePath.slice(1).join(' › ')));
  try {
    await use(driver);
  } finally {
    // Teardown never hides the test's own result: each step is best effort.
    if (!passed(info)) {
      await driver
        .takeScreenshot()
        .then((png) =>
          info.attach('screenshot', { body: Buffer.from(png, 'base64'), contentType: 'image/png' }),
        )
        .catch(() => undefined);
      await driver
        .getPageSource()
        .then((xml) => info.attach('page-source', { body: xml, contentType: 'application/xml' }))
        .catch(() => undefined);
    }
    if (native.cloud) {
      const cloud = useAdapter('device-cloud', native.cloud, config);
      await driver
        .executeScript(
          cloud.statusScript('appium', passed(info) ? 'passed' : 'failed', info.error?.message ?? ''),
          [],
        )
        .catch(() => undefined);
    }
    await driver.deleteSession().catch(() => undefined);
  }
}

export interface NativeFixtures {
  /** A fresh app session on the project's device: local Appium or a device cloud. */
  nativeApp: NativeDriver;
}
// Sessions open through WebdriverIO; withNativeSession takes any Connect (tests, other drivers).
export const test = base.extend<NativeFixtures>({
  nativeApp: async ({}, use, info) => withNativeSession(info, connectWithWebdriverIO, use),
});
