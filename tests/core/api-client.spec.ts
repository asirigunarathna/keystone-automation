import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

test('generated API client and scaffolds come from the spec (#255)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-client-'));
  const spec = path.join(dir, 'spec.json');
  fs.writeFileSync(
    spec,
    JSON.stringify({
      openapi: '3.0.4',
      paths: {
        '/api/items/{itemId}': {
          get: {
            operationId: 'getItem',
            tags: ['items'],
            parameters: [{ in: 'path', name: 'itemId', required: true, schema: { type: 'integer' } }],
            responses: {
              '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/Item' } } } },
            },
          },
        },
      },
      components: {
        schemas: {
          Item: {
            type: 'object',
            required: ['id'],
            properties: { id: { type: 'integer' }, name: { type: 'string', nullable: true } },
          },
        },
      },
    }),
  );
  const client = `selftest-${Date.now()}`;
  const run = spawnSync(
    'node',
    [
      path.join(PROJECT_ROOT, 'scripts/api-client.mjs'),
      '--spec',
      spec,
      '--client',
      client,
      '--domain',
      'items',
      '--strip-prefix',
      '/api',
    ],
    { cwd: PROJECT_ROOT, encoding: 'utf8' },
  );
  const out = path.join(PROJECT_ROOT, 'clients', client);
  try {
    expect(run.status, run.stderr).toBe(0);
    const generated = fs.readFileSync(path.join(out, 'domains/items/api/items.generated.ts'), 'utf8');
    expect(generated).toContain(
      'export const ItemSchema = z.object({ id: z.number().int(), name: z.string().nullable().optional() });',
    );
    expect(generated).toContain('getItem: (itemId: string | number, options: RequestOptions = {}) =>');
    expect(generated).toContain(
      'api.get(`items/${itemId}`, { schema: ItemSchema, expectStatus: 200, ...options })',
    );
    expect(fs.readFileSync(path.join(out, 'domains/items/tests/api/getItem.scaffold.ts'), 'utf8')).toContain(
      "'@op:getItem'",
    );
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
