import { defineModule } from '@core';

export const dataModule = defineModule({
  name: 'data',
  version: '1.0.0',
  coreApi: '^1.2.0',
  status: 'experimental',
  description: 'Test data: typed factories with run-unique synthetic values, and automatic cleanup.',
});
