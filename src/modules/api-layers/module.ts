import { defineModule } from '@core';

export const apiLayersModule = defineModule({
  name: 'api-layers',
  version: '1.3.0',
  coreApi: '^1.12.0',
  status: 'experimental',
  description: 'API layers L0 stability, L1 coverage and L2 contract, generated from OpenAPI at run time.',
});
