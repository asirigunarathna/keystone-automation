import { defineAdapter, FrameworkError } from '@core';
import { automationName } from '../shared';

const REGIONS = ['us-west-1', 'us-east-4', 'eu-central-1'];

/**
 * Sauce Labs real devices and emulators through Appium. Credentials SAUCE_USERNAME /
 * SAUCE_ACCESS_KEY; apps uploaded to Sauce storage and referenced as storage:filename=<name> or
 * storage:<id>. Options: region (us-west-1 by default). Playwright runs on Sauce through saucectl,
 * not a connect endpoint, so web cloud projects use BrowserStack or LambdaTest.
 */
export const saucelabs = defineAdapter({
  name: 'saucelabs',
  kind: 'device-cloud',
  version: '1.0.0',
  status: 'experimental',
  description: 'Sauce Labs real devices and emulators (Appium); regional data centres.',
  create: ({ options }) => {
    const region = typeof options.region === 'string' ? options.region : 'us-west-1';
    if (!REGIONS.includes(region))
      throw new FrameworkError(
        `Sauce Labs region "${region}" is not one of ${REGIONS.join(', ')}`,
        'DEVICE_CLOUD_INVALID_OPTIONS',
      );
    return {
      credentialKeys: { username: 'SAUCE_USERNAME', accessKey: 'SAUCE_ACCESS_KEY' },
      appium: (req, { username, accessKey }) => ({
        hub: `https://ondemand.${region}.saucelabs.com/wd/hub`,
        capabilities: {
          platformName: req.platform === 'android' ? 'Android' : 'iOS',
          'appium:automationName': automationName(req.platform),
          'appium:deviceName': req.device,
          ...(req.osVersion ? { 'appium:platformVersion': req.osVersion } : {}),
          'appium:app': req.app,
          'sauce:options': {
            username,
            accessKey,
            appiumVersion: 'latest',
            build: req.build,
            name: req.name,
          },
        },
      }),
      statusScript: (_runner, status) => `sauce:job-result=${status}`,
    };
  },
});
