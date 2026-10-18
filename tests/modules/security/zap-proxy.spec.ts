import { expect, test } from '@playwright/test';
import { zapAlerts, zapBind } from '../../../src/modules/security';

test.describe('ZAP as a proxy (#639)', () => {
  test("OrbStack's host network is its VM: ZAP binds all addresses there, loopback elsewhere", () => {
    // Verified on OrbStack: all addresses reach the Mac's loopback only, never its LAN address.
    expect(zapBind('OrbStack')).toBe('0.0.0.0');
    expect(zapBind('Ubuntu 24.04 LTS')).toBe('127.0.0.1');
    expect(zapBind('')).toBe('127.0.0.1');
  });

  test("the proxy's report reads like the baseline's: alerts by plugin with their risk", () => {
    const report = {
      site: [
        {
          alerts: [
            {
              pluginid: '10003',
              alert: 'Vulnerable JS Library',
              riskcode: '3',
              count: '1',
              solution: '<p>Upgrade</p>',
            },
          ],
        },
        {
          alerts: [
            { pluginid: '10038', alert: 'CSP Header Not Set', riskcode: '2', count: '4', solution: 'Set it' },
          ],
        },
      ],
    };
    expect(zapAlerts(report)).toEqual([
      { plugin: '10003', name: 'Vulnerable JS Library', risk: 'high', count: 1, solution: 'Upgrade' },
      { plugin: '10038', name: 'CSP Header Not Set', risk: 'medium', count: 4, solution: 'Set it' },
    ]);
    expect(zapAlerts({})).toEqual([]);
  });
});
