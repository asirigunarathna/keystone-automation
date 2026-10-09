import { defineModule } from '@core';

export const mobileModule = defineModule({
  name: 'mobile',
  version: '0.1.0',
  coreApi: '^1.2.0',
  status: 'experimental',
  description:
    'Mobile web: the client web journeys on phone and tablet emulation (ADR 0013); native and hybrid via Appium to follow.',
});
