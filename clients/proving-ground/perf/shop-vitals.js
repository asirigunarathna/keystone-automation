// k6 browser scenario (#639, ADR 0012): Core Web Vitals of the shop's home page while API users load
// the backend. Keystone passes BASE_URL (API), WEB_URL (web) and the profile as VUS and DURATION, and
// judges LCP, INP and CLS at p75 against the client's budgets.
import http from 'k6/http';
import { browser } from 'k6/browser';
import { check, sleep } from 'k6';

const vus = Number(__ENV.VUS ?? 2);
const duration = __ENV.DURATION ?? '10s';

export const options = {
  scenarios: {
    load: { executor: 'constant-vus', exec: 'api', vus, duration },
    ui: {
      executor: 'constant-vus',
      exec: 'ui',
      vus: 1,
      duration,
      options: { browser: { type: 'chromium' } },
    },
  },
  thresholds: { checks: ['rate>0.99'] },
};

export function api() {
  const owners = http.get(`${__ENV.BASE_URL}/owners`);
  check(owners, { 'owners listed': (r) => r.status === 200 });
  sleep(0.5);
}

export async function ui() {
  const page = await browser.newPage();
  try {
    await page.goto(__ENV.WEB_URL);
    // A real interaction, so INP is measured: the welcome banner every fresh session shows.
    const close = page.locator('button[aria-label="Close Welcome Banner"]');
    await close.waitFor({ state: 'visible' });
    await close.click();
    await page.waitForTimeout(1000);
  } finally {
    await page.close();
  }
}
