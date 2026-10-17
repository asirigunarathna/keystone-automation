// Records the raw Cypress results and the bridge's browser events for the conformance suite (#72).
// Re-record in a container (nothing installed on the host):
//   npm run -s build:runtime && cp dist/runtime/runner/cypress-support.js tests/conformance/cypress/support.js
//   docker run --rm -v "$PWD/tests/conformance/cypress:/e2e" -w /e2e cypress/included:16.1.0
const fs = require('fs');
const { defineConfig } = require('cypress');

const events = [];
module.exports = defineConfig({
  video: false,
  e2e: {
    supportFile: 'support.js',
    specPattern: 'cypress/e2e/**/*.cy.js',
    retries: { runMode: 1, openMode: 0 },
    setupNodeEvents(on) {
      on('task', {
        'keystone:step': (e) => (events.push({ kind: 'step', ...e }), null),
        'keystone:metric': (e) => (events.push({ kind: 'metric', ...e }), null),
      });
      on('after:spec', (spec, results) => {
        const { tests, screenshots, video } = results;
        fs.writeFileSync(
          'recorded.json',
          `${JSON.stringify({ spec: spec.relative, results: { tests, screenshots, video }, events }, null, 2)}\n`,
        );
      });
    },
  },
});
