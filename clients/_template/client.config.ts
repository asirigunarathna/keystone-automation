import { defineClientConfig } from '@framework';

export default defineClientConfig({
  name: '__CLIENT__',
  defaults: {
    web: { baseUrl: 'https://example.com/' },
    // api: { baseUrl: 'https://api.example.com' },
    // Module options (validated by each module): web page-ready and API request budgets, evidence on failure.
    // modules: { web: { pageReadyBudgetMs: 3_000 }, api: { requestBudgetMs: 1_500, maxCapturedExchanges: 5 } },
    adapters: { 'json-results': {} },
    // Which tags run per trigger, overlaying Keystone's defaults (pre-push, pr, pre-stage, stage, main, nightly):
    // runPolicy: { main: { tags: ['@smoke', '@e2e'], target: 'cloud' } },
  },
  environments: {
    dev: {},
    staging: {},
  },
});
