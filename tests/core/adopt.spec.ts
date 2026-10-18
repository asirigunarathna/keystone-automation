import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Adoption (#569): tools in place mapped to the client's capabilities, existing suites ported as
// peers whose results join the run, and only the missing tools installed.
type Mapping = { capability: string; use: string; source: string; peers: { tool: string }[] };
type Port = {
  name: string;
  runner: string;
  to: string;
  files: string[];
  script: string;
  results: string;
  extra?: { path: string; content: string }[];
};
type Install = { what: string; kind: string; present: boolean; command: string };
type Lib = {
  mapCapabilities: (wants: string[], detected: object[], capabilities: object[]) => Mapping[];
  findSuites: (
    repo: string,
    files: string[],
    read: (f: string) => string,
  ) => { runner: string; entry: string; files: string[]; meta?: { runner: string } }[];
  portPlan: (suites: object[]) => Port[];
  installPlan: (input: object) => Install[];
};
const lib = (): Promise<Lib> =>
  import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/adopt.mjs')).href) as Promise<Lib>;

const capabilities = [
  {
    key: 'web-functional',
    status: 'built',
    defaultTool: 'Playwright + TypeScript',
    alternatives: [{ tool: 'cypress', when: 'at scale' }],
  },
  {
    key: 'api-functional',
    status: 'built',
    defaultTool: 'Playwright request + zod',
    alternatives: [{ tool: 'postman', when: 'collections' }],
  },
  {
    key: 'performance',
    status: 'built',
    defaultTool: 'k6 (ADR 0012)',
    alternatives: [{ tool: 'jmeter', when: 'plans' }],
  },
  { key: 'mobile', status: 'built', defaultTool: 'Appium 2 (WebdriverIO)', alternatives: [] },
  { key: 'contract', status: 'planned', defaultTool: 'Pact', alternatives: [] },
];

test('each capability uses the tool in place, keeps other tools as peers, else the default', async () => {
  const { mapCapabilities } = await lib();
  const detected = [
    { tool: 'Cypress', evidence: 'legacy/package.json: cypress' },
    { tool: 'Postman/Newman', evidence: 'legacy/api.postman_collection.json' },
    { tool: 'Playwright', evidence: 'fw/package.json: @playwright/test' },
  ];
  const m = mapCapabilities(
    ['web-functional', 'api-functional', 'performance', 'contract'],
    detected,
    capabilities,
  );
  expect(m.map((x) => [x.capability, x.use, x.source, x.peers.map((p) => p.tool)])).toEqual([
    ['web-functional', 'Playwright', 'in place', ['Cypress']],
    ['api-functional', 'Playwright', 'in place', ['Postman/Newman']],
    ['performance', 'k6 (ADR 0012)', 'Keystone default', []],
    ['contract', 'Pact', 'planned in Keystone (planned)', []],
  ]);
  // Without the default in place, the client's tool serves the capability.
  const [web] = mapCapabilities(['web-functional'], detected.slice(0, 1), capabilities);
  expect(web).toMatchObject({ use: 'Cypress', source: 'in place, kept as a peer' });
});

test('existing suites are found by their tool and ported with a run script and a results import', async () => {
  const { findSuites, portPlan } = await lib();
  const files = [
    'package.json',
    'cypress.config.js',
    'cypress/e2e/home.cy.js',
    'cypress/videos/home.mp4',
    'postman/orders.postman_collection.json',
    'load/checkout.js',
    'perf/plan.jmx',
    'notes.js',
  ];
  const contents: Record<string, string> = { 'load/checkout.js': "import http from 'k6/http';" };
  const read = (f: string) => contents[f] ?? '';
  const suites = findSuites('legacy', files, read);
  expect(suites.map((s) => [s.runner, s.entry, s.files.length])).toEqual([
    ['newman', 'postman/orders.postman_collection.json', 1],
    ['cypress', 'cypress.config.js', 2],
    ['k6', 'load/checkout.js', 1],
    ['jmeter', 'perf/plan.jmx', 1],
  ]);
  const ports = portPlan(suites.map((s) => ({ ...s, repo: 'legacy' })));
  expect(ports.map((p) => [p.name, p.to])).toEqual([
    ['newman-legacy-orders', 'suites/newman/legacy'],
    ['cypress-legacy', 'suites/cypress/legacy'],
    ['k6-legacy-checkout', 'suites/k6/legacy'],
    ['jmeter-legacy-plan', 'suites/jmeter/legacy'],
  ]);
  expect(ports[0]!.script).toBe(
    'newman run suites/newman/legacy/postman/orders.postman_collection.json --reporters cli,junit --reporter-junit-export reports/ported/newman-legacy-orders.xml; s=$?; keystone import junit reports/ported/newman-legacy-orders.xml --name newman-legacy-orders; exit $s',
  );
  expect(ports[2]!.script).toContain('keystone import k6 reports/ported/k6-legacy-checkout.json');
  expect(ports[3]).toMatchObject({ results: 'not imported yet: Keystone reads JUnit, k6 and ZAP results' });
  expect(ports[3]!.script).not.toContain('keystone import');
  // A JavaScript Cypress config runs natively through the bridge (#72): no JUnit import step.
  expect(ports[1]).toMatchObject({
    script: 'cypress run --project suites/cypress/legacy/. --config-file keystone.cypress.config.cjs',
    results: 'native bridge (P3): steps, tags, retries, evidence',
  });
  expect(ports[1]!.extra).toEqual([
    expect.objectContaining({
      path: 'keystone.cypress.config.cjs',
      content: expect.stringContaining("require('./cypress.config.js')"),
    }),
  ]);
});

test('only what is missing is installed; system toolchains are commands for the platform', async () => {
  const { installPlan, portPlan } = await lib();
  const ports = portPlan([
    {
      runner: 'newman',
      tool: 'Postman/Newman',
      repo: 'legacy',
      entry: 'a.postman_collection.json',
      files: [],
    },
    { runner: 'jmeter', tool: 'JMeter', repo: 'legacy', entry: 'p.jmx', files: [] },
  ]);
  const plan = installPlan({
    mapping: [
      { capability: 'performance', use: 'k6' },
      { capability: 'mobile', use: 'Appium' },
    ],
    ports,
    toolchains: { docker: '29.4.0', java: null, 'android-sdk': '/sdk', jmeter: null },
    devDependencies: { newman: '^6.2.1' },
    platform: 'darwin',
    iosWanted: true,
  });
  expect(plan.map((s) => [s.what, s.present, s.command])).toEqual([
    ['newman', true, 'npm install --save-dev newman'],
    ['jmeter', false, 'brew install jmeter'],
    ['docker', true, 'brew install --cask orbstack'],
    ['java', false, 'brew install openjdk@21'],
    ['android-sdk', true, 'brew install --cask android-commandlinetools'],
    ['xcode', false, 'install Xcode from the App Store, then sudo xcodebuild -runFirstLaunch'],
  ]);
});

test('a Bruno collection is one suite run from its folder, its JSON results imported (#639)', async () => {
  const { findSuites, portPlan } = await lib();
  const files = [
    'api/owners/bruno.json',
    'api/owners/get-owner.bru',
    'api/owners/environments/dev.bru',
    'README.md',
  ];
  const suites = findSuites('legacy', files, () => '');
  expect(suites.map((s) => [s.runner, s.entry, s.files])).toEqual([
    [
      'bruno',
      'api/owners/bruno.json',
      ['api/owners/bruno.json', 'api/owners/get-owner.bru', 'api/owners/environments/dev.bru'],
    ],
  ]);
  const [port] = portPlan(suites);
  expect(port).toMatchObject({
    name: 'bruno-legacy-owners',
    to: 'suites/bruno/legacy',
    results: 'imported as bruno',
  });
  expect(port!.script).toBe(
    '(cd suites/bruno/legacy/api/owners && bru run --reporter-json "$OLDPWD/reports/ported/bruno-legacy-owners.json"); s=$?; keystone import bruno reports/ported/bruno-legacy-owners.json --name bruno-legacy-owners; exit $s',
  );
});

test("a SuperTest suite runs under the team's own test runner and reports JUnit (#639)", async () => {
  const { findSuites, portPlan } = await lib();
  const pkg = (runner: string) => `{ "devDependencies": { "supertest": "^7.1.0", "${runner}": "^3.0.0" } }`;
  const contents: Record<string, string> = {
    'orders-api/package.json': pkg('vitest'),
    'users-api/package.json': pkg('jest'),
    'cart-api/package.json': pkg('mocha'),
    'web/package.json': '{ "dependencies": { "react": "^19.0.0" } }',
  };
  const suites = findSuites('legacy', Object.keys(contents), (f) => contents[f] ?? '');
  expect(suites.map((s) => [s.runner, s.entry, s.meta])).toEqual([
    ['supertest', 'orders-api/package.json', { runner: 'vitest' }],
    ['supertest', 'users-api/package.json', { runner: 'jest' }],
    ['supertest', 'cart-api/package.json', { runner: 'mocha' }],
  ]);
  const ports = portPlan(suites);
  expect(ports.map((p) => p.name)).toEqual([
    'supertest-legacy-orders-api',
    'supertest-legacy-users-api',
    'supertest-legacy-cart-api',
  ]);
  expect(ports[0]!.script).toBe(
    '(cd suites/supertest/legacy/orders-api && ([ -d node_modules ] || npm ci --ignore-scripts --no-audit --no-fund) && npx vitest run --reporter=default --reporter=junit --outputFile.junit="$OLDPWD/reports/ported/supertest-legacy-orders-api.xml"); s=$?; keystone import junit reports/ported/supertest-legacy-orders-api.xml --name supertest-legacy-orders-api; exit $s',
  );
  expect(ports[1]!.script).toContain('JEST_JUNIT_OUTPUT_FILE=');
  expect(ports[2]!.script).toContain('--reporter mocha-junit-reporter');
});
