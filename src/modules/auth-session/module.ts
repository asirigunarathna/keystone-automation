import { defineModule } from '@core';

export const authSessionModule = defineModule({
  name: 'auth-session',
  version: '1.0.0',
  coreApi: '^1.2.0',
  status: 'experimental',
  description: 'Sign in once per role, reuse the browser session; credentials from secrets, never code.',
});
