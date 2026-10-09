import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { CLIENTS_DIR, FrameworkError, loadConfig } from '@core';

/** Set to record (or re-record) HAR files from the real system: KEYSTONE_HAR_UPDATE=1. */
export const HAR_UPDATE_ENV = 'KEYSTONE_HAR_UPDATE';

export interface MockResponse {
  status?: number;
  json?: unknown;
  body?: string;
  headers?: Record<string, string>;
  /** Simulated latency, for slow-network journeys. */
  delayMs?: number;
}

export interface NetworkControl {
  /** Answers matching requests with a fixed response, so a journey runs against known data. */
  mock(url: string | RegExp, response: MockResponse): Promise<void>;
  /** Fails matching requests (connection error), for resilience journeys. */
  fail(
    url: string | RegExp,
    error?: 'failed' | 'timedout' | 'connectionrefused' | 'internetdisconnected',
  ): Promise<void>;
  /**
   * Replays matching traffic from clients/<client>/network/<name>.har. With KEYSTONE_HAR_UPDATE=1
   * the journey runs against the real system and records the file instead (review it: synthetic
   * data only, DAT-001). A missing file without the flag is an error, never a silent live run.
   */
  har(name: string, options?: { url?: string | RegExp }): Promise<void>;
}

export const harPath = (client: string, name: string): string =>
  path.join(CLIENTS_DIR, client, 'network', `${name}.har`);

const SENSITIVE = /^(cookie|set-cookie|authorization|proxy-authorization|x-api-key|x-auth-token)$/i;

/** Removes cookies, auth headers and tokens from a recording so it can be committed. */
export function scrubHar(file: string): void {
  if (!fs.existsSync(file)) return;
  const har = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    log: {
      entries: {
        request: { headers: { name: string }[]; cookies?: unknown[] };
        response: { headers: { name: string }[]; cookies?: unknown[] };
      }[];
    };
  };
  for (const e of har.log.entries) {
    for (const part of [e.request, e.response]) {
      part.headers = part.headers.filter((h) => !SENSITIVE.test(h.name));
      part.cookies = [];
    }
  }
  fs.writeFileSync(file, JSON.stringify(har, null, 2));
}

export function networkControl(page: Page): NetworkControl {
  return {
    async mock(url, { status = 200, json, body, headers, delayMs }) {
      await page.route(url, async (route) => {
        if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
        await route.fulfill(json === undefined ? { status, body, headers } : { status, json, headers });
      });
    },
    async fail(url, error = 'failed') {
      await page.route(url, (route) => route.abort(error));
    },
    async har(name, { url } = {}) {
      const file = harPath(loadConfig().client, name);
      const update = Boolean(process.env[HAR_UPDATE_ENV]);
      if (!update && !fs.existsSync(file))
        throw new FrameworkError(
          `No recording ${path.relative(process.cwd(), file)}; record it with ${HAR_UPDATE_ENV}=1`,
          'HAR_MISSING',
        );
      if (update) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        // The HAR is written when the context closes; scrub credentials from it then (SEC-001).
        page.context().once('close', () => scrubHar(file));
      }
      // Replay answers from the file; requests the recording lacks fail rather than reaching the network.
      await page.routeFromHAR(file, {
        url,
        update,
        notFound: 'abort',
        updateContent: 'embed',
        updateMode: 'minimal',
      });
    },
  };
}
