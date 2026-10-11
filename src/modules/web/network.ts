import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type Page, type Route } from '@playwright/test';
import { clientRoot, FrameworkError, loadConfig } from '@core';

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
  /**
   * Resilience (#115): faults on a real dependency while everything else stays live. Each is
   * recorded on the test as a "fault" annotation, so a report shows what the journey survived.
   */
  faults: FaultControl;
}

export interface FaultControl {
  /** Adds latency, then lets the request reach the real dependency. */
  slow(url: string | RegExp, delayMs: number): Promise<void>;
  /** Answers with an error status (503 by default); after `times` failures, requests pass through (recovery). */
  error(url: string | RegExp, options?: { status?: number; times?: number; body?: string }): Promise<void>;
  /** Fails every `every`-th request, deterministically, with a status or a dropped connection. */
  intermittent(url: string | RegExp, options: { every: number; status?: number }): Promise<void>;
  /** The whole page goes offline (true) or back online (false). */
  offline(on?: boolean): Promise<void>;
}

/** Records an injected fault on the running test; a no-op outside a test. */
function annotateFault(description: string): void {
  try {
    test.info().annotations.push({ type: 'fault', description });
  } catch {
    // Outside a test (tooling, scripts): nothing to annotate.
  }
}

const label = (url: string | RegExp) => (typeof url === 'string' ? url : url.source);

/** Unfaulted requests fall back to the next handler (a mock, a HAR) or the network, so faults compose. */
function faultControl(page: Page): FaultControl {
  return {
    async slow(url, delayMs) {
      annotateFault(`${label(url)}: +${delayMs} ms latency`);
      await page.route(url, async (route) => {
        await new Promise((r) => setTimeout(r, delayMs));
        await route.fallback();
      });
    },
    async error(url, { status = 503, times = Infinity, body = '' } = {}) {
      annotateFault(`${label(url)}: ${status}${Number.isFinite(times) ? ` for ${times} request(s)` : ''}`);
      let failed = 0;
      await page.route(url, async (route) => {
        if (failed >= times) return route.fallback();
        failed++;
        await route.fulfill({ status, body });
      });
    },
    async intermittent(url, { every, status }) {
      if (!Number.isInteger(every) || every < 2)
        throw new FrameworkError('intermittent faults need every ≥ 2', 'WEB_FAULT_INVALID');
      annotateFault(`${label(url)}: every ${every}th request ${status ? `answers ${status}` : 'drops'}`);
      let seen = 0;
      await page.route(url, async (route: Route) => {
        seen++;
        if (seen % every !== 0) return route.fallback();
        if (status) return route.fulfill({ status });
        return route.abort('failed');
      });
    },
    async offline(on = true) {
      annotateFault(on ? 'offline' : 'back online');
      await page.context().setOffline(on);
    },
  };
}

export const harPath = (client: string, name: string): string =>
  path.join(clientRoot(client), 'network', `${name}.har`);

/**
 * A replay copy of a recording whose system origin is moved to `origin` (#410): a HAR recorded
 * against http://localhost:3000 replays against http://juiceshop:3000 in another environment.
 * The system origin is the first entry's; third-party origins are left alone. Returns the
 * recording itself when the origins already match.
 */
export function rehostHar(file: string, origin: string): string {
  const text = fs.readFileSync(file, 'utf8');
  const har = JSON.parse(text) as { log: { entries: { request: { url: string } }[] } };
  const first = har.log.entries[0]?.request.url;
  const recorded = first ? new URL(first).origin : undefined;
  if (!recorded || recorded === origin) return file;
  for (const e of har.log.entries)
    if (e.request.url.startsWith(`${recorded}/`))
      e.request.url = origin + e.request.url.slice(recorded.length);
  const copy = path.join(
    os.tmpdir(),
    `keystone-har-${createHash('sha1').update(`${file}\n${origin}\n${text.length}`).digest('hex').slice(0, 12)}.har`,
  );
  fs.writeFileSync(copy, JSON.stringify(har));
  return copy;
}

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
    faults: faultControl(page),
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
      // Replay answers from the file, moved to this environment's web origin (#410); requests the
      // recording lacks fail rather than reaching the network.
      const base = loadConfig().web?.baseUrl;
      const source = !update && base ? rehostHar(file, new URL(base).origin) : file;
      await page.routeFromHAR(source, {
        url,
        update,
        notFound: 'abort',
        updateContent: 'embed',
        updateMode: 'minimal',
      });
    },
  };
}
