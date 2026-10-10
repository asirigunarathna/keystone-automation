import { defineModule } from '@core';

export const dataModule = defineModule({
  name: 'data',
  version: '1.1.0',
  coreApi: '^1.19.0',
  status: 'experimental',
  description:
    'Test data: typed factories with run-unique synthetic values, automatic cleanup, and database checks at the source.',
});
