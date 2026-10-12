import path from 'node:path';
import { defineClientConfig } from '@framework';

// Generated once by the framework generator from profile.json; edit freely afterwards.
export default defineClientConfig({
  name: 'proving-ground',
  defaults: {
    web: { baseUrl: 'https://example.invalid/' },
    api: { baseUrl: 'https://example.invalid/' },
    modules: { web: { pageReadyBudgetMs: 4000 }, api: { requestBudgetMs: 1500, maxCapturedExchanges: 5 } },
    adapters: { 'json-results': {}, 'issue-bundle': {}, 'github-actions': {} },
    runPolicy: { main: { tags: ['@smoke'], target: 'cloud' } },
  },
  environments: {
    local: {
      web: { baseUrl: 'http://localhost:3000/' },
      api: { baseUrl: 'http://localhost:9966/petclinic/api/' },
      modules: {
        // Hybrid apps (#567): ApiDemos' WebView screen on the local emulator (sh compose/apps.sh).
        mobile: {
          native: [
            {
              platform: 'android',
              device: 'keystone-pixel',
              app: path.resolve('compose/apps/ApiDemos-debug-6.0.18.apk'),
              capabilities: { 'appium:appActivity': '.view.WebView1', 'appium:autoGrantPermissions': true },
              tags: ['@smoke'],
            },
          ],
        },
        'api-layers': {
          specs: {
            petstore: { url: 'http://localhost:8080/api/v3/openapi.json' },
            petclinic: { url: 'http://localhost:9966/petclinic/v3/api-docs', allowWrites: true },
          },
        },
      },
    },
    'sut-network': {
      web: { baseUrl: 'http://juiceshop:3000/' },
      api: { baseUrl: 'http://petclinic:9966/petclinic/api/' },
      modules: {
        'api-layers': {
          specs: {
            petstore: { url: 'http://petstore:8080/api/v3/openapi.json' },
            petclinic: { url: 'http://petclinic:9966/petclinic/v3/api-docs', allowWrites: true },
          },
        },
      },
    },
  },
});
