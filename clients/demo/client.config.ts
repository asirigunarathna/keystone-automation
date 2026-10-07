import { defineClientConfig } from '@framework';

export default defineClientConfig({
  name: 'demo',
  defaults: {
    web: { baseUrl: 'https://demo.playwright.dev/todomvc/' },
    api: { baseUrl: 'https://jsonplaceholder.typicode.com' },
    adapters: { 'github-actions': {}, 'json-results': {} },
  },
  environments: {
    dev: {},
    staging: { web: { defaultTimeoutMs: 15_000 } },
  },
});
