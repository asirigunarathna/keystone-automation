import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const script = path.join(PROJECT_ROOT, 'scripts/api-impact.mjs');
const spec = (extra: object = {}) => ({
  openapi: '3.0.4',
  paths: {
    '/items': {
      get: {
        operationId: 'listItems',
        responses: {
          '200': {
            content: {
              'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Item' } } },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: { Item: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' } } } },
  },
  ...extra,
});

test.describe('API contract impact (#75)', () => {
  test('classifies removed fields and operations as breaking and added ones as additive', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-impact-'));
    const before = spec();
    const after = spec();
    delete (after.components.schemas.Item.properties as Record<string, unknown>).name;
    (after.paths as Record<string, unknown>)['/items/{id}'] = {
      get: { operationId: 'getItem', responses: { '200': {} } },
    };
    fs.writeFileSync(path.join(dir, 'old.json'), JSON.stringify(before));
    fs.writeFileSync(path.join(dir, 'new.json'), JSON.stringify(after));
    const run = spawnSync(
      'node',
      [
        script,
        '--old',
        path.join(dir, 'old.json'),
        '--new',
        path.join(dir, 'new.json'),
        '--fail-on-breaking',
      ],
      {
        cwd: PROJECT_ROOT,
        encoding: 'utf8',
      },
    );
    expect(run.status).toBe(1);
    expect(run.stdout).toContain('api impact: 2 change(s), 1 breaking');
    const report = fs.readFileSync(path.join(PROJECT_ROOT, 'reports/api-impact.md'), 'utf8');
    expect(report).toContain('response 200 field name removed');
    expect(report).toContain('operation added');
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
