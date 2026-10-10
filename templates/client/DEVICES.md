# Devices — {{CLIENT}} test automation

Phones, tablets and real browsers, from the same cases and results. Three kinds of project, named so a report never confuses them:

| Projects          | What runs                              | Where                                           | Specs                   |
| ----------------- | -------------------------------------- | ----------------------------------------------- | ----------------------- |
| `mobile-<device>` | web journeys on phone/tablet emulation | this machine (Playwright), free                 | `tests/web` (by tag)    |
| `cloud-<cloud>-…` | web journeys on real browsers          | BrowserStack or LambdaTest (Playwright connect) | `tests/web` (by tag)    |
| `mobile-native-…` | the native or hybrid app               | a local Appium server or a device cloud         | `tests/mobile` (by tag) |

Configure them under `modules.mobile` in `client.config.ts`: `devices`, `cloud: { adapter, browsers }` and `native: [{ platform, device, app, cloud? }]`.

## Native apps

```ts
import { a11y, expect, test } from '@keystone/runtime';

test('signs in @smoke @domain:accounts', async ({ nativeApp }) => {
  await (await nativeApp.$(a11y('email'))).setValue('qa@example.test');
  await (await nativeApp.$(a11y('sign-in'))).click();
  await expect.poll(async () => (await nativeApp.$(a11y('welcome'))).isDisplayed()).toBe(true);
});
```

- **Locators:** accessibility ids first (`a11y('…')`: content-desc on Android, accessibilityIdentifier on iOS); ask developers to add them. No XPath.
- **One session per test**, started fresh and always closed; failures keep a screenshot and the screen source in the report.
- **Run:** `npx playwright test --project='mobile-native-*' --workers=1` (clouds cap parallel sessions per plan).

### On this machine

Install Appium 2 and the driver (`npm i -g appium && appium driver install uiautomator2`, or `xcuitest` on a Mac with Xcode), start an Android emulator or iOS simulator, run `appium`, and set `app` to the local `.apk`/`.app` path. An Android emulator needs about 8 GB of disk; iOS needs Xcode.

### On a device cloud

1. Upload the app once per build and use the id the cloud returns as `app`: BrowserStack `bs://…`, Sauce Labs `storage:filename=…`, LambdaTest `lt://…`.
2. Credentials come from the secrets chain (`SECRETS.md`): `BROWSERSTACK_USERNAME` / `BROWSERSTACK_ACCESS_KEY`, `SAUCE_USERNAME` / `SAUCE_ACCESS_KEY` or `LT_USERNAME` / `LT_ACCESS_KEY`.
3. Sessions are grouped by build (`KEYSTONE_BUILD`, or client, environment and CI run) and named after the case; pass or fail shows on the vendor dashboard.

## Real browsers

`cloud: { adapter: 'browserstack', browsers: [{ browser: 'chrome' }, { browser: 'webkit', os: 'OS X', osVersion: 'Sonoma' }] }` adds one project per entry over the tagged web journeys. Credentials are read from the environment when the configuration loads; without them the cloud projects are skipped with a warning, so laptops without an account run everything else.
