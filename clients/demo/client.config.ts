import { defineClientConfig } from '@framework';

export default defineClientConfig({
  name: 'demo',
  defaults: {
    web: { baseUrl: 'https://demo.playwright.dev/todomvc/' },
    api: { baseUrl: 'https://jsonplaceholder.typicode.com' },
    modules: {
      web: { pageReadyBudgetMs: 5_000 },
      mobile: { devices: ['Pixel 7', 'iPhone 15'], tags: ['@smoke'] },
    },
    adapters: { 'github-actions': {}, 'json-results': {} },
    // Usage budgets (#226): visible in every summary; warnings at 80%.
    sustainability: { budgets: { runMinutes: 5, apiCallsPerRun: 50, ciMinutesPerMonth: 500 } },
    // One journey, many results (#74): render and responsive are enforced; a11y reports while the
    // public demo site's contrast issue is out of our control.
    lenses: {
      // Report only: budgets against a public site measure the internet, not the product.
      render: { options: { budgets: { lcp: 4_000, ttfb: 1_500 } } },
      responsive: { enforce: true },
      a11y: {},
    },
  },
  environments: {
    dev: {},
    staging: { web: { defaultTimeoutMs: 15_000 } },
  },
});
