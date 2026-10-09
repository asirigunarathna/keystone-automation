import { defineModule } from '@core';

export const securityModule = defineModule({
  name: 'security',
  version: '1.0.0',
  coreApi: '^1.2.0',
  status: 'experimental',
  description:
    'Security baseline: OWASP ZAP spider and passive scan as a Keystone case; findings by risk, accepted risks expire.',
});
