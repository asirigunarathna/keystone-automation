import { expect, test } from '@playwright/test';
import { listAdapters, type AdapterContext, type DeviceCloud } from '../../src/core';
import { browserstack, lambdatest, saucelabs } from '../../src/adapters';

/** Device-cloud adapters (#116, #27): endpoints and capabilities as each vendor documents them. */
const create = (adapter: { create: (c: AdapterContext) => unknown }, options: Record<string, unknown> = {}) =>
  adapter.create({ options } as unknown as AdapterContext) as DeviceCloud;
const creds = { username: 'qa-bot', accessKey: 'k3y' };
const native = {
  platform: 'android' as const,
  device: 'Google Pixel 8',
  osVersion: '14.0',
  app: 'bs://abc',
  build: 'acme dev 42',
  name: 'checkout › pays',
};
const browser = {
  browser: 'chrome' as const,
  build: 'acme dev 42',
  name: 'cloud-browserstack-chrome',
  playwrightVersion: '1.56.0',
};
const caps = (endpoint: string, param: string) =>
  JSON.parse(new URL(endpoint).searchParams.get(param) ?? '{}') as Record<string, unknown>;

test('BrowserStack, Sauce Labs and LambdaTest are registered device clouds', () => {
  expect(
    listAdapters()
      .filter((a) => a.kind === 'device-cloud')
      .map((a) => a.name)
      .sort(),
  ).toEqual(['browserstack', 'lambdatest', 'saucelabs']);
});

test('BrowserStack App Automate gets W3C capabilities with bstack:options', () => {
  const bs = create(browserstack, { project: 'Acme' });
  expect(bs.credentialKeys).toEqual({
    username: 'BROWSERSTACK_USERNAME',
    accessKey: 'BROWSERSTACK_ACCESS_KEY',
  });
  expect(bs.appium(native, creds)).toEqual({
    hub: 'https://hub.browserstack.com/wd/hub',
    capabilities: {
      platformName: 'android',
      'appium:automationName': 'UiAutomator2',
      'appium:deviceName': 'Google Pixel 8',
      'appium:platformVersion': '14.0',
      'appium:app': 'bs://abc',
      'bstack:options': {
        userName: 'qa-bot',
        accessKey: 'k3y',
        projectName: 'Acme',
        buildName: 'acme dev 42',
        sessionName: 'checkout › pays',
      },
    },
  });
  const noVersion = { ...native, osVersion: undefined };
  expect(bs.appium({ ...noVersion, platform: 'ios' }, creds).capabilities).toMatchObject({
    'appium:automationName': 'XCUITest',
  });
  expect(bs.appium(noVersion, creds).capabilities).not.toHaveProperty('appium:platformVersion');
});

test('BrowserStack Playwright connect carries browser, OS, build and client version', () => {
  const bs = create(browserstack);
  const endpoint = bs.playwright!(browser, creds);
  expect(endpoint.startsWith('wss://cdp.browserstack.com/playwright?caps=')).toBe(true);
  expect(caps(endpoint, 'caps')).toEqual({
    browser: 'chrome',
    os: 'Windows',
    os_version: '11',
    build: 'acme dev 42',
    name: 'cloud-browserstack-chrome',
    'browserstack.username': 'qa-bot',
    'browserstack.accessKey': 'k3y',
    'client.playwrightVersion': '1.56.0',
  });
  expect(
    caps(bs.playwright!({ ...browser, browser: 'webkit', os: 'OS X', osVersion: 'Sonoma' }, creds), 'caps'),
  ).toMatchObject({ browser: 'playwright-webkit', os: 'OS X' });
  expect(() => bs.playwright!({ ...browser, browser: 'webkit', os: 'Windows' }, creds)).toThrow(
    expect.objectContaining({ code: 'DEVICE_CLOUD_UNSUPPORTED' }),
  );
});

test('dashboard status scripts follow each vendor, with a one-line reason', () => {
  const reason = `expected "Paid"\n    at checkout.spec.ts:12\n${'x'.repeat(400)}`;
  const bsScript = create(browserstack).statusScript('appium', 'failed', reason);
  expect(bsScript.startsWith('browserstack_executor: ')).toBe(true);
  expect(JSON.parse(bsScript.replace('browserstack_executor: ', ''))).toEqual({
    action: 'setSessionStatus',
    arguments: { status: 'failed', reason: 'expected "Paid"' },
  });
  expect(create(saucelabs).statusScript('appium', 'passed', '')).toBe('sauce:job-result=passed');
  const lt = create(lambdatest);
  expect(lt.statusScript('appium', 'failed', reason)).toBe('lambda-status=failed');
  expect(
    JSON.parse(lt.statusScript('playwright', 'passed', 'ok').replace('lambdatest_action: ', '')),
  ).toEqual({
    action: 'setTestStatus',
    arguments: { status: 'passed', remark: 'ok' },
  });
});

test('Sauce Labs uses the regional hub and sauce:options, and has no Playwright connect', () => {
  const sauce = create(saucelabs, { region: 'eu-central-1' });
  const { hub, capabilities } = sauce.appium({ ...native, app: 'storage:filename=acme.apk' }, creds);
  expect(hub).toBe('https://ondemand.eu-central-1.saucelabs.com/wd/hub');
  expect(capabilities).toMatchObject({
    platformName: 'Android',
    'appium:app': 'storage:filename=acme.apk',
    'sauce:options': { username: 'qa-bot', accessKey: 'k3y', appiumVersion: 'latest', build: 'acme dev 42' },
  });
  expect(sauce.playwright).toBeUndefined();
  expect(create(saucelabs).appium(native, creds).hub).toBe('https://ondemand.us-west-1.saucelabs.com/wd/hub');
  expect(() => create(saucelabs, { region: 'mars-1' })).toThrow(
    expect.objectContaining({ code: 'DEVICE_CLOUD_INVALID_OPTIONS' }),
  );
});

test('LambdaTest gets lt:options on real devices and LT:Options for Playwright', () => {
  const lt = create(lambdatest);
  expect(lt.appium({ ...native, app: 'lt://APP1' }, creds)).toEqual({
    hub: 'https://mobile-hub.lambdatest.com/wd/hub',
    capabilities: {
      'lt:options': {
        username: 'qa-bot',
        accessKey: 'k3y',
        platformName: 'android',
        deviceName: 'Google Pixel 8',
        platformVersion: '14.0',
        app: 'lt://APP1',
        isRealMobile: true,
        build: 'acme dev 42',
        name: 'checkout › pays',
        w3c: true,
      },
    },
  });
  const endpoint = lt.playwright!({ ...browser, browser: 'edge', os: 'Windows', osVersion: '10' }, creds);
  expect(endpoint.startsWith('wss://cdp.lambdatest.com/playwright?capabilities=')).toBe(true);
  expect(caps(endpoint, 'capabilities')).toEqual({
    browserName: 'MicrosoftEdge',
    browserVersion: 'latest',
    'LT:Options': {
      platform: 'Windows 10',
      build: 'acme dev 42',
      name: 'cloud-browserstack-chrome',
      user: 'qa-bot',
      accessKey: 'k3y',
      playwrightClientVersion: '1.56.0',
    },
  });
});
