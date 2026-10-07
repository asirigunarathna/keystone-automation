import { defineClientConfig } from '@framework';

export default defineClientConfig({
  name: '__CLIENT__',
  defaults: {
    web: { baseUrl: 'https://example.com/' },
    // api: { baseUrl: 'https://api.example.com' },
  },
  environments: {
    dev: {},
    staging: {},
  },
});
