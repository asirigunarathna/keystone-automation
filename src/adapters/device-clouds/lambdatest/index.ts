import { defineAdapter } from '@core';
import { shortReason } from '../shared';

/** Playwright browser names as LambdaTest's grid expects them. */
const BROWSERS = {
  chromium: 'pw-chromium',
  chrome: 'Chrome',
  edge: 'MicrosoftEdge',
  firefox: 'pw-firefox',
  webkit: 'pw-webkit',
} as const;

/**
 * LambdaTest real devices through Appium and remote browsers through Playwright connect.
 * Credentials LT_USERNAME / LT_ACCESS_KEY; apps uploaded once and referenced as lt://<id>.
 */
export const lambdatest = defineAdapter({
  name: 'lambdatest',
  kind: 'device-cloud',
  version: '1.0.0',
  status: 'experimental',
  description: 'LambdaTest real devices (Appium) and remote browsers (Playwright connect).',
  create: () => ({
    credentialKeys: { username: 'LT_USERNAME', accessKey: 'LT_ACCESS_KEY' },
    appium: (req, { username, accessKey }) => ({
      hub: 'https://mobile-hub.lambdatest.com/wd/hub',
      capabilities: {
        'lt:options': {
          username,
          accessKey,
          platformName: req.platform,
          deviceName: req.device,
          ...(req.osVersion ? { platformVersion: req.osVersion } : {}),
          app: req.app,
          isRealMobile: true,
          build: req.build,
          name: req.name,
          w3c: true,
        },
      },
    }),
    playwright: (req, { username, accessKey }) => {
      const caps = {
        browserName: BROWSERS[req.browser],
        browserVersion: 'latest',
        'LT:Options': {
          platform: [req.os ?? 'Windows', req.osVersion ?? '11'].join(' '),
          build: req.build,
          name: req.name,
          user: username,
          accessKey,
          playwrightClientVersion: req.playwrightVersion,
        },
      };
      return `wss://cdp.lambdatest.com/playwright?capabilities=${encodeURIComponent(JSON.stringify(caps))}`;
    },
    statusScript: (runner, status, reason) =>
      runner === 'appium'
        ? `lambda-status=${status}`
        : `lambdatest_action: ${JSON.stringify({
            action: 'setTestStatus',
            arguments: { status, remark: shortReason(reason) },
          })}`,
  }),
});
