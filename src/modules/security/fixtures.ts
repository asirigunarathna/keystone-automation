import { test as base } from '@playwright/test';
import { attachMetric, FrameworkError, loadConfig, useModule } from '@core';
import { securityModule } from './module';
import { resolveSecurityOptions, RISKS, type Risk } from './settings';
import { zapBaseline, type ZapAlert } from './zap';

export interface SecurityFixtures {
  security: {
    /** ZAP baseline against the client's web base URL (or `url`); fails on risks at or above failOn. */
    baseline(options?: { url?: string; failOn?: Risk }): Promise<ZapAlert[]>;
  };
}

const rank = (r: Risk) => RISKS.indexOf(r);

export const test = base.extend<SecurityFixtures>({
  security: async ({}, use, testInfo) => {
    const config = loadConfig();
    useModule(securityModule.name, config);
    const options = resolveSecurityOptions(config);
    await use({
      async baseline({ url = config.web?.baseUrl ?? config.api?.baseUrl, failOn = options.failOn } = {}) {
        if (!url)
          throw new FrameworkError('Security baseline needs a url or web.baseUrl', 'SECURITY_NO_TARGET');
        const today = new Date().toISOString().slice(0, 10);
        const accepted = new Map(
          options.accepted.filter((a) => a.expires >= today).map((a) => [a.plugin, a]),
        );
        const expired = options.accepted.filter((a) => a.expires < today).map((a) => a.plugin);

        const { alerts, report, html } = await zapBaseline({
          url,
          outDir: testInfo.outputPath('zap'),
          image: options.image,
          spiderMinutes: options.spiderMinutes,
        });
        await testInfo.attach('zap-report', { path: report, contentType: 'application/json' });
        await testInfo.attach('zap-report-html', { path: html, contentType: 'text/html' });

        const open = alerts.filter((a) => !accepted.has(a.plugin));
        for (const risk of ['high', 'medium', 'low'] as const)
          await attachMetric(testInfo, {
            name: `security.${risk}`,
            value: open.filter((a) => a.risk === risk).length,
            unit: 'alerts',
            budget: rank(risk) >= rank(failOn) ? { max: 0 } : undefined,
          });
        const failing = open.filter((a) => rank(a.risk) >= rank(failOn));
        for (const a of open.filter((x) => rank(x.risk) < rank(failOn) && x.risk !== 'info'))
          testInfo.annotations.push({
            type: 'amber',
            description: `security ${a.risk}: ${a.name} (${a.plugin}, ${a.count} URLs)`,
          });
        const count = (r: Risk) => open.filter((a) => a.risk === r).length;
        testInfo.annotations.push({
          type: 'security',
          description: `${url} — ${count('high')} high, ${count('medium')} medium, ${count('low')} low (fails on ${failOn}; ${accepted.size} accepted${expired.length ? `, expired: ${expired.join(', ')}` : ''})`,
        });
        if (failing.length)
          throw new FrameworkError(
            `Security baseline (fails on ${failOn}):\n${failing.map((a) => `- ${a.risk}: ${a.name} (${a.plugin}, ${a.count} URLs) — ${a.solution.slice(0, 160)}`).join('\n')}`,
            'SECURITY_FINDINGS',
          );
        return open;
      },
    });
  },
});
