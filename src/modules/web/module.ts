import { defineModule } from '@core';

export const webModule = defineModule({
  name: 'web',
  version: '1.5.0',
  coreApi: '^1.2.0',
  status: 'stable',
  description:
    'Browser UI testing: page objects, components, page fixtures, ready-time metric, failure DOM capture and a client-agreed test-id attribute, network mocks and HAR record/replay, screen definitions with healing locators.',
});
