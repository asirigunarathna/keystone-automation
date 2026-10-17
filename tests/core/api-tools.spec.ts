import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT, type CaseResult, type StepResult } from '../../src/core';

// API tool parity (#501, TPE-6): Newman, Bruno and Hurl results arrive with every assertion as a step
// (expected and actual), and Keystone's L0–L2 come to any of them as a generated Postman collection.
const fixtures = path.join(PROJECT_ROOT, 'tests/fixtures/api-tools');

const imported = (format: string, file: string) => {
  const reports = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-api-tools-'));
  try {
    const run = spawnSync(
      process.execPath,
      [
        path.join(PROJECT_ROOT, 'scripts/import-results.mjs'),
        format,
        path.join(fixtures, file),
        '--name',
        'orders',
        '--reports',
        reports,
      ],
      { encoding: 'utf8' },
    );
    expect(run.status, run.stderr).toBe(0);
    const { suites } = JSON.parse(fs.readFileSync(path.join(reports, 'imported/orders.json'), 'utf8')) as {
      suites: { layer: string; cases: CaseResult[] }[];
    };
    return suites;
  } finally {
    fs.rmSync(reports, { recursive: true, force: true });
  }
};

test('Newman, Bruno and Hurl results keep each assertion as a step with expected and actual', () => {
  // Recorded from real runs in containers against Acme's orders API: one passing, one failing check.
  for (const [format, file] of [
    ['newman', 'newman.json'],
    ['bruno', 'bruno.json'],
    ['hurl', 'hurl.json'],
  ] as const) {
    const [suite] = imported(format, file);
    expect(suite!.layer).toBe(format);
    const [c] = suite!.cases;
    expect(c!.status, format).toBe('failed');
    const steps = c!.steps as StepResult[];
    expect(steps.filter((s) => s.status === 'passed').length, format).toBeGreaterThan(0);
    const failing = steps.find((s) => s.status === 'failed')!;
    expect(failing.expected, format).toBeTruthy();
    expect(failing.actual, format).not.toBe('as expected');
    expect(c!.error?.message, format).toContain(failing.title);
  }
  // Titles carry Keystone's tags into traceability, whichever tool ran.
  expect(imported('newman', 'newman.json')[0]!.cases[0]!.requirements).toEqual(['ORD-1']);
});

test('L0–L2 from the spec become a Postman collection any API tool can run', async () => {
  const { postmanCollection } = (await import(
    pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/api-collection.mjs')).href
  )) as {
    postmanCollection: (
      doc: object,
      o: object,
    ) => { item: { name: string; request: { url: string }; event: { script: { exec: string[] } }[] }[] };
  };
  const doc = {
    openapi: '3.0.3',
    paths: {
      '/pet/{petId}': {
        get: {
          operationId: 'getPetById',
          parameters: [
            { name: 'petId', in: 'path', required: true, schema: { type: 'integer', example: 7 } },
          ],
          responses: {
            200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Pet' } } } },
            404: { description: 'not found' },
          },
        },
        delete: { responses: { 200: {} } },
      },
    },
    components: {
      schemas: { Pet: { type: 'object', required: ['id'], properties: { id: { type: 'integer' } } } },
    },
  };
  const { item } = postmanCollection(doc, { name: 'orders', tags: ['@domain:checkout'] });
  // Reads only: the delete is the team's to write against their own data.
  expect(item).toHaveLength(1);
  expect(item[0]!.name).toBe('getPetById @layer:L2 @domain:checkout');
  expect(item[0]!.request.url).toBe('{{baseUrl}}/pet/7');
  const script = item[0]!.event[0]!.script.exec.join('\n');
  expect(script).toContain('L0 answers without a server error');
  expect(script).toContain('[200,404]');
  // The schema is self-contained: Postman's validator cannot follow #/components references.
  expect(script).toContain('"required":["id"]');
  expect(script).not.toContain('$ref');
});
