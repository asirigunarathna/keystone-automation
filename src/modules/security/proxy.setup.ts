import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, PROJECT_ROOT } from '@core';
import { resolveSecurityOptions } from './settings';
import { zapAlerts } from './zap';
import { startZapProxy, stopZapProxy, zapProxyReport } from './zap-proxy';

/**
 * Global setup for KEYSTONE_ZAP_PROXY=1 (#639): ZAP starts before the run and the browser projects use
 * it as their proxy (src/runner/config.ts); the returned function runs as the global teardown, waits
 * for the passive scan and writes reports/zap-proxy.json, which imports like any ZAP report:
 *   npx keystone import zap reports/zap-proxy.json [--fail-on high]
 */
export default async function zapProxySetup(): Promise<() => Promise<void>> {
  let image = 'zaproxy/zap-stable:2.17.0';
  try {
    image = resolveSecurityOptions(loadConfig()).image;
  } catch {
    /* no security module configured: the pinned default */
  }
  const proxy = await startZapProxy({ image, port: Number(process.env.KEYSTONE_ZAP_PORT ?? 8095) });
  console.log(`ZAP proxy: ${proxy.server} (passive rules on every request the browsers make)`);
  return async () => {
    try {
      const report = await zapProxyReport(proxy);
      const file = path.join(PROJECT_ROOT, 'reports/zap-proxy.json');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(report, null, 2));
      const alerts = zapAlerts(report as Parameters<typeof zapAlerts>[0]);
      const by = (r: string) => alerts.filter((a) => a.risk === r).length;
      console.log(
        `ZAP proxy: ${alerts.length} finding(s) — high ${by('high')}, medium ${by('medium')}, low ${by('low')}, info ${by('info')} → reports/zap-proxy.json`,
      );
    } finally {
      await stopZapProxy(proxy);
    }
  };
}
