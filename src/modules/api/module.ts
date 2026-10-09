import { defineModule } from '@core';

export const apiModule = defineModule({
  name: 'api',
  version: '1.1.0',
  coreApi: '^1.2.0',
  status: 'stable',
  description:
    'HTTP API testing: typed client, pluggable auth, schema contracts, per-request timing metrics and redacted failure evidence.',
});
