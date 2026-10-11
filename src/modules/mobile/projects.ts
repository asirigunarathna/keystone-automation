import { createRequire } from 'node:module';
import { devices, type Project } from '@playwright/test';
import { FrameworkError, useAdapter, type FrameworkConfig } from '@core';
import { z } from 'zod';
import { mobileModule } from './module';

const tags = z.array(z.string().regex(/^@/));

/** Real browsers on a device cloud (#116): the client web journeys, unchanged, on each entry. */
const cloudSchema = z.strictObject({
  /** Device-cloud adapter enabled in client config: browserstack or lambdatest (Playwright connect). */
  adapter: z.string(),
  browsers: z
    .array(
      z.strictObject({
        browser: z.enum(['chromium', 'chrome', 'edge', 'firefox', 'webkit']),
        os: z.string().optional(),
        osVersion: z.string().optional(),
      }),
    )
    .min(1),
  tags: tags.default(['@smoke']),
});

/** Native and hybrid apps through Appium 2 (ADR 0013): a local server or a device cloud. */
export const nativeSchema = z.strictObject({
  platform: z.enum(['android', 'ios']),
  /** Device name: an emulator/simulator locally, the cloud's device name otherwise. */
  device: z.string(),
  osVersion: z.string().optional(),
  /** Local path to the .apk/.ipa, or the cloud's app id (bs://…, storage:filename=…, lt://…). */
  app: z.string(),
  /** Device-cloud adapter enabled in client config; without it, the local Appium server. */
  cloud: z.string().optional(),
  server: z.url().default('http://127.0.0.1:4723'),
  /** Extra W3C capabilities, e.g. { 'appium:autoGrantPermissions': true }. */
  capabilities: z.record(z.string(), z.unknown()).default({}),
  tags: tags.default(['@smoke']),
});
export type NativeOptions = z.output<typeof nativeSchema>;

export const mobileOptionsSchema = z.object({
  enabled: z.boolean().optional(),
  version: z.string().optional(),
  /** Playwright device names, e.g. "Pixel 7", "iPhone 15", "iPad Mini". */
  devices: z.array(z.string()).min(1).default(['Pixel 7', 'iPhone 15']),
  /** Suite tags that run on every device; whole-tag match. */
  tags: tags.default(['@smoke']),
  /** chromium is cheap and local; webkit is closer to iOS Safari when installed. */
  engine: z.enum(['chromium', 'webkit']).default('chromium'),
  cloud: cloudSchema.optional(),
  native: z.array(nativeSchema).default([]),
});
export type MobileOptions = z.output<typeof mobileOptionsSchema>;

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tagGrep = (list: string[]) => new RegExp(list.map((t) => `${escape(t)}(?![\\w:-])`).join('|'));

/** The build name vendors group sessions by: CI run when known, else client and environment. */
export const buildName = (config: FrameworkConfig) =>
  process.env.KEYSTONE_BUILD ??
  [config.client, config.env, process.env.GITHUB_RUN_ID ?? process.env.CI_PIPELINE_ID ?? process.env.BUILD_ID]
    .filter(Boolean)
    .join(' ');

/** Playwright's browser engine behind each cloud browser. */
const ENGINE = {
  chromium: 'chromium',
  chrome: 'chromium',
  edge: 'chromium',
  firefox: 'firefox',
  webkit: 'webkit',
} as const;

function playwrightVersion(): string {
  return (createRequire(__filename)('@playwright/test/package.json') as { version: string }).version;
}

/**
 * Cloud browser projects. Credentials are read when the config loads, from the environment (CI
 * secrets or a local .env); without them the cloud projects are left out with a warning, so
 * laptops without an account still run everything else.
 */
function cloudProjects(config: FrameworkConfig, options: MobileOptions, testDir: string): Project[] {
  const cloud = options.cloud;
  if (!cloud || !config.web) return [];
  const port = useAdapter('device-cloud', cloud.adapter, config);
  if (!port.playwright)
    throw new FrameworkError(
      `Device cloud "${cloud.adapter}" has no Playwright connect; use browserstack or lambdatest for web`,
      'MOBILE_CLOUD_UNSUPPORTED',
    );
  const username = process.env[port.credentialKeys.username];
  const accessKey = process.env[port.credentialKeys.accessKey];
  if (!username || !accessKey) {
    // Once per run: workers load the config again and inherit this marker.
    if (process.env.KEYSTONE_CLOUD_WARNED) return [];
    process.env.KEYSTONE_CLOUD_WARNED = '1';
    console.warn(
      `Keystone: ${cloud.adapter} cloud browsers skipped: set ${port.credentialKeys.username} and ${port.credentialKeys.accessKey}.`,
    );
    return [];
  }
  const testIdAttribute =
    (config.modules.web as { testIdAttribute?: string } | undefined)?.testIdAttribute ?? 'data-testid';
  return cloud.browsers.map((b) => {
    const name = `cloud-${cloud.adapter}-${slug([b.browser, b.os, b.osVersion].filter(Boolean).join(' '))}`;
    return {
      name,
      testDir,
      testMatch: '**/tests/web/**/*.spec.ts',
      grep: tagGrep(cloud.tags),
      metadata: { module: mobileModule.name, layer: `cloud:${cloud.adapter}` },
      use: {
        browserName: ENGINE[b.browser],
        baseURL: config.web!.baseUrl,
        actionTimeout: config.web!.defaultTimeoutMs,
        testIdAttribute,
        connectOptions: {
          wsEndpoint: port.playwright!(
            { ...b, build: buildName(config), name, playwrightVersion: playwrightVersion() },
            { username, accessKey },
          ),
        },
      },
    };
  });
}

/** Native app projects: specs under tests/mobile, one project per configured device. */
function nativeProjects(config: FrameworkConfig, options: MobileOptions, testDir: string): Project[] {
  return options.native.map((native) => {
    // Fail at config time on a typo, not minutes later when the first session opens.
    if (native.cloud) useAdapter('device-cloud', native.cloud, config);
    return {
      name: `mobile-native-${native.platform}-${slug(native.device)}`,
      testDir,
      testMatch: '**/tests/mobile/**/*.spec.ts',
      grep: tagGrep(native.tags),
      // Device sessions take minutes to start and clouds cap parallel sessions per plan.
      fullyParallel: false,
      timeout: 5 * 60_000,
      metadata: { module: mobileModule.name, layer: `native:${native.cloud ?? 'local'}`, native },
    };
  });
}

/**
 * Mobile projects: emulated devices ("mobile-" names, never read as device coverage), real
 * browsers on a device cloud ("cloud-") and native apps through Appium ("mobile-native-").
 */
export function mobileProjects(config: FrameworkConfig, { testDir }: { testDir: string }): Project[] {
  const options = mobileOptionsSchema.parse(config.modules[mobileModule.name] ?? {});
  const projects = [...cloudProjects(config, options, testDir), ...nativeProjects(config, options, testDir)];
  if (!config.web) return projects;
  const unknown = options.devices.filter((d) => !devices[d]);
  if (unknown.length)
    throw new FrameworkError(`Unknown device profile(s): ${unknown.join(', ')}`, 'MOBILE_UNKNOWN_DEVICE');
  // Same test-id contract as the web projects (modules depend on core only, so read it from config).
  const testIdAttribute =
    (config.modules.web as { testIdAttribute?: string } | undefined)?.testIdAttribute ?? 'data-testid';
  const emulated = options.devices.map((device) => ({
    name: `mobile-${slug(device)}`,
    testDir,
    testMatch: '**/tests/web/**/*.spec.ts',
    grep: tagGrep(options.tags),
    metadata: { module: mobileModule.name, layer: `emulation:${device}` },
    use: {
      ...devices[device],
      browserName: options.engine,
      baseURL: config.web!.baseUrl,
      headless: config.web!.headless,
      actionTimeout: config.web!.defaultTimeoutMs,
      testIdAttribute,
    },
  }));
  return [...emulated, ...projects];
}
