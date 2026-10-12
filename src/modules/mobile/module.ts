import { defineModule } from '@core';

export const mobileModule = defineModule({
  name: 'mobile',
  version: '0.3.0',
  coreApi: '^1.15.0',
  status: 'experimental',
  description:
    'Mobile web on phone and tablet emulation, real browsers on device clouds (#116), native and hybrid apps through Appium 2 (ADR 0013).',
});
