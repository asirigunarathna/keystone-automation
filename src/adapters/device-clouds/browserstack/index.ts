import { defineAdapter, FrameworkError } from '@core';
import { automationName, shortReason } from '../shared';

/** Playwright browser names as BrowserStack's Playwright grid expects them. */
const BROWSERS = {
  chromium: 'playwright-chromium',
  chrome: 'chrome',
  edge: 'edge',
  firefox: 'playwright-firefox',
  webkit: 'playwright-webkit',
} as const;

/**
 * BrowserStack: App Automate (Appium, real devices) and Automate for Playwright (remote browsers).
 * Credentials BROWSERSTACK_USERNAME / BROWSERSTACK_ACCESS_KEY; apps are uploaded once and
 * referenced as bs://<id> or a custom id. Options: project (dashboard project name).
 */
export const browserstack = defineAdapter({
  name: 'browserstack',
  kind: 'device-cloud',
  version: '1.0.0',
  status: 'experimental',
  description: 'BrowserStack real devices (Appium) and remote browsers (Playwright connect).',
  create: ({ options }) => {
    const project = typeof options.project === 'string' ? options.project : undefined;
    return {
      credentialKeys: { username: 'BROWSERSTACK_USERNAME', accessKey: 'BROWSERSTACK_ACCESS_KEY' },
      appium: (req, { username, accessKey }) => ({
        hub: 'https://hub.browserstack.com/wd/hub',
        capabilities: {
          platformName: req.platform,
          'appium:automationName': automationName(req.platform),
          'appium:deviceName': req.device,
          ...(req.osVersion ? { 'appium:platformVersion': req.osVersion } : {}),
          'appium:app': req.app,
          'bstack:options': {
            userName: username,
            accessKey,
            ...(project ? { projectName: project } : {}),
            buildName: req.build,
            sessionName: req.name,
          },
        },
      }),
      playwright: (req, { username, accessKey }) => {
        if (req.browser === 'webkit' && req.os && !/os x|mac/i.test(req.os))
          throw new FrameworkError('BrowserStack runs WebKit on macOS only', 'DEVICE_CLOUD_UNSUPPORTED');
        const caps = {
          browser: BROWSERS[req.browser],
          os: req.os ?? 'Windows',
          os_version: req.osVersion ?? '11',
          ...(project ? { project } : {}),
          build: req.build,
          name: req.name,
          'browserstack.username': username,
          'browserstack.accessKey': accessKey,
          'client.playwrightVersion': req.playwrightVersion,
        };
        return `wss://cdp.browserstack.com/playwright?caps=${encodeURIComponent(JSON.stringify(caps))}`;
      },
      statusScript: (_runner, status, reason) =>
        `browserstack_executor: ${JSON.stringify({
          action: 'setSessionStatus',
          arguments: { status, reason: shortReason(reason) },
        })}`,
    };
  },
});
