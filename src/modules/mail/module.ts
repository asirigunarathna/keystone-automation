import { defineModule } from '@core';

export const mailModule = defineModule({
  name: 'mail',
  version: '0.1.0',
  coreApi: '^1.18.0',
  status: 'experimental',
  description:
    'Email and one-time codes end to end: a unique address per test, wait for the message, read its code or link.',
});
