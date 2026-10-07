import { defineModule } from '@core';

export const webModule = defineModule({
  name: 'web',
  version: '1.1.0',
  coreApi: '^1.2.0',
  status: 'stable',
  description:
    'Browser UI testing: page objects, components, page fixtures, ready-time metric and failure DOM capture.',
});
