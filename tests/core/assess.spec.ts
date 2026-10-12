import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

// Assessment (ADR 0018, #489): what a repository holds is detected by rules, scored with its
// evidence, and turned into a sized route; what cannot be seen is said, never guessed.
type Repo = Record<string, unknown> & {
  tools: { tool: string }[];
  ci: string[];
  iac: string[];
  services: string[];
  specs: string[];
};
const lib = async <T>(file: string) => (await import(pathToFileURL(path.join(PROJECT_ROOT, file)).href)) as T;

const fixture = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keystone-assess-'));
  const write = (rel: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  write('package.json', JSON.stringify({ devDependencies: { cypress: '13', jest: '29' } }));
  write('perf/checkout.jmx', '<jmeterTestPlan/>');
  write(
    '.github/workflows/ci.yml',
    'jobs:\n  t:\n    steps:\n      - run: npm test\n      - run: npm run gate\n',
  );
  write('compose/sut.yaml', 'services:\n  shop:\n    image: shop:1\n  orders-api:\n    image: orders:1\n');
  write('specs/openapi.yaml', 'openapi: 3.0.0\n');
  write('cypress/e2e/cart.cy.spec.ts', "cy.get('[data-testid=cart]')");
  write('src/app.ts', 'export {};');
  write('node_modules/x/package.json', JSON.stringify({ devDependencies: { selenium: '1' } }));
  return dir;
};

test('a repository is read by rules: tools, CI with its gate, compose services, specs, locators', async () => {
  const { detectRepo, placeTools } = await lib<{
    detectRepo: (dir: string) => Repo & { ciGate: boolean; tests: { files: number; withTestIds: number } };
    placeTools: (tools: { tool: string }[], landscape: unknown) => { tool: string; branches: string[] }[];
  }>('scripts/lib/detect.mjs');
  const repo = detectRepo(fixture());
  expect(repo.tools.map((t) => t.tool)).toEqual(['Cypress', 'Jest', 'JMeter']);
  expect(repo.ci).toEqual(['GitHub Actions']);
  expect(repo.ciGate).toBe(true);
  expect(repo.iac).toContain('Compose');
  expect(repo.services).toEqual(['shop', 'orders-api']);
  expect(repo.specs).toEqual(['specs/openapi.yaml']);
  expect(repo.tests).toMatchObject({ files: 1, withTestIds: 1 });
  const landscape = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'catalogue/landscape.json'), 'utf8'));
  const placed = placeTools(repo.tools, landscape);
  expect(placed.find((t) => t.tool === 'Cypress')?.branches).toContain('Web UI');
  expect(placed.find((t) => t.tool === 'JMeter')?.branches).toContain('Performance and load');
});

test('scores carry their evidence; what cannot be seen is not assessed; the route closes each gap', async () => {
  const { scoreDimensions, integrationGaps, route } = await lib<{
    scoreDimensions: (e: object) => {
      name: string;
      score: number | null;
      target: number;
      route: { days: number }[];
      question?: string;
    }[];
    integrationGaps: (enabled: object) => { key: string }[];
    route: (d: unknown[]) => { steps: unknown[]; days: number };
  }>('scripts/lib/assess-score.mjs');
  const repo = {
    tools: [{ tool: 'Cypress' }],
    ci: ['GitHub Actions'],
    ciGates: ['.github/workflows/ci.yml'],
    ciGate: false,
    iac: [],
    services: [],
    specs: [],
    tests: { files: 10, uiFiles: 10, withTestIds: 0 },
  };
  const evidence = {
    repos: [repo],
    placed: [{ tool: 'Cypress', branches: ['Web UI'] }],
    history: [],
    modules: [],
    runPolicy: false,
    gate: false,
    piiCheck: false,
    environments: 1,
    services: [],
    aiPolicy: undefined,
  };
  const dims = scoreDimensions(evidence);
  expect(dims).toEqual(scoreDimensions(evidence));
  const by = (n: string) => dims.find((d) => d.name === n)!;
  expect(by('Stability').score).toBeNull();
  expect(by('Team skills').score).toBeNull();
  expect(by('Team skills').question).toBeTruthy();
  expect([
    by('Contracts').score,
    by('CI integration').score,
    by('Testability').score,
    by('AI policy').score,
  ]).toEqual([1, 3, 2, 1]);
  expect(by('Contracts').route.length).toBeGreaterThan(0);
  const plan = route(dims);
  expect(plan.days).toBeGreaterThan(0);
  expect(integrationGaps({ tracker: true, secrets: true, ci: true }).map((g) => g.key)).toEqual([
    'notifications',
    'testManagement',
    'observability',
  ]);
});
