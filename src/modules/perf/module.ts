import { defineModule } from '@core';

export const perfModule = defineModule({
  name: 'perf',
  version: '1.0.0',
  coreApi: '^1.2.0',
  status: 'experimental',
  description:
    'Load tests as Keystone cases: k6 scripts run locally or in a container, results as metrics with budgets.',
});
