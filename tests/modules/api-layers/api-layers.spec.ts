import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { apiLayersModule, contractChecker, layerTags, operationsFor } from '../../../src/modules/api-layers';
import { resolveResponse } from '../../../src/modules/api-layers/contract';
import { loadSpec } from '../../../src/modules/api-layers/openapi';
import { caseNumber, requestParts, sample } from '../../../src/modules/api-layers/samples';

const doc = {
  openapi: '3.0.4',
  servers: [{ url: '/api/v1' }],
  paths: {
    '/items/{id}': {
      get: {
        operationId: 'getItem',
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer', example: 7 } },
          { in: 'query', name: 'view', required: true, schema: { type: 'string', enum: ['full', 'short'] } },
        ],
        responses: {
          '200': { content: { 'application/json': { schema: { $ref: '#/components/schemas/Item' } } } },
          '404': { description: 'not found' },
          default: { description: 'error' },
        },
      },
    },
  },
  components: {
    schemas: {
      Item: {
        type: 'object',
        required: ['id', 'name'],
        properties: {
          id: { type: 'integer' },
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
        },
      },
    },
  },
};
const responses = doc.paths['/items/{id}'].get.responses;

test.describe('api-layers module (#22)', () => {
  test('write cases get their own identifiers; read cases keep the examples (#431)', () => {
    const doc = {
      components: {
        schemas: {
          Pet: {
            type: 'object',
            properties: {
              id: { type: 'integer', example: 10 },
              name: { type: 'string', example: 'doggie' },
              category: { type: 'object', properties: { id: { type: 'integer', example: 1 } } },
            },
          },
        },
      },
    };
    const pet = { $ref: '#/components/schemas/Pet' };
    expect(sample(doc, pet, 'r1')).toMatchObject({ id: 10, category: { id: 1 } }); // reads see real records
    const l0 = sample(doc, pet, 'r1', '', 0, 'r1-0-addPet-L0') as { id: number; category: { id: number } };
    const l1 = sample(doc, pet, 'r1', '', 0, 'r1-0-addPet-L1') as { id: number };
    expect(l0.id).toBe(caseNumber('r1-0-addPet-L0', 'id'));
    expect(l0.id).not.toBe(10);
    expect(l0.id).not.toBe(l1.id); // parallel layers never write the same record
    expect(l0.category.id).not.toBe(1);
    const op = {
      path: '/pet/{petId}',
      parameters: [{ name: 'petId', in: 'path', schema: { type: 'integer' }, example: 10 }],
    };
    expect(requestParts(doc, op, 'r1').url).toBe('pet/10');
    expect(requestParts(doc, op, 'r1', 'r1-0-deletePet-L0').url).toBe(
      `pet/${caseNumber('r1-0-deletePet-L0', 'petId')}`,
    );
  });

  test('generated layer cases name their technique (#437)', () => {
    expect(layerTags('L2', 'checkout')).toEqual([
      '@regression',
      '@layer:L2',
      '@technique:contract',
      '@domain:checkout',
    ]);
    expect(layerTags('L0')).toEqual(['@regression', '@layer:L0', '@technique:contract']);
  });

  test('domains sharing one spec each declare their own operations (#429)', () => {
    const ops = [
      { path: '/pet' },
      { path: '/pet/{petId}' },
      { path: '/store/order' },
      { path: '/user/login' },
    ];
    expect(operationsFor(ops, /^\/store\//).map((o) => o.path)).toEqual(['/store/order']);
    expect(operationsFor(ops, /^\/pet/).map((o) => o.path)).toEqual(['/pet', '/pet/{petId}']);
    expect(operationsFor(ops)).toHaveLength(4);
  });

  test('is registered as experimental', () => {
    expect(apiLayersModule).toMatchObject({ name: 'api-layers', status: 'experimental' });
  });

  test('L2 rules: red for 5xx, undocumented status and drift; amber for spec gaps', () => {
    const check = contractChecker(doc);
    expect(check(responses, 200, { id: 1, name: 'x' }, 'application/json')).toEqual([]);
    expect(check(responses, 200, { id: 'one' }, 'application/json')[0]).toMatchObject({
      level: 'red',
      code: 'schema_mismatch',
    });
    expect(check(responses, 500, undefined, '')[0]).toMatchObject({ level: 'red', code: 'server_error_5xx' });
    expect(check({ '200': {} }, 418, undefined, '')[0]).toMatchObject({
      level: 'red',
      code: 'undocumented_status',
    });
    expect(check(responses, 409, { error: 'x' }, 'application/json')[0]).toMatchObject({
      level: 'amber',
      code: 'missing_response_schema',
    });
    expect(check(responses, 404, undefined, 'text/plain')).toEqual([]);
  });

  test('shared responses ($ref into components) are validated, not reported as missing (#465)', () => {
    const withShared = {
      ...doc,
      components: {
        ...doc.components,
        responses: {
          Item: {
            description: 'An item',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Item' } } },
          },
        },
      },
    };
    const check = contractChecker(withShared);
    const shared = { '200': { $ref: '#/components/responses/Item' } };
    expect(check(shared, 200, { id: 1, name: 'x' }, 'application/json')).toEqual([]);
    expect(check(shared, 200, { id: 'one' }, 'application/json')[0]).toMatchObject({
      level: 'red',
      code: 'schema_mismatch',
    });
    expect(resolveResponse(withShared, { $ref: '#/components/responses/Missing' })).toEqual({
      $ref: '#/components/responses/Missing',
    });
  });

  test('samples are deterministic, typed and unique where fields usually are', () => {
    const item = sample(doc, { $ref: '#/components/schemas/Item' }, 'r1');
    expect(item).toEqual({ id: 1, name: 'keystone-r1', email: 'qa+r1@example.com' });
    expect(sample(doc, { $ref: '#/components/schemas/Item' }, 'r1')).toEqual(item);
  });

  test('fills path and required query parameters from examples and enums', () => {
    const op = { path: '/items/{id}', parameters: doc.paths['/items/{id}'].get.parameters };
    expect(requestParts(doc, op, 'r1')).toEqual({ url: 'items/7', query: { view: 'full' }, headers: {} });
  });

  test('loads a spec file and lists its operations', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-spec-'));
    const file = path.join(dir, 'spec.json');
    fs.writeFileSync(file, JSON.stringify(doc));
    const spec = loadSpec({ name: 'selftest', url: file, client: 'selftest', env: 'dev', maxAgeMinutes: 0 });
    expect(spec.operations.map((o) => o.key)).toEqual(['getItem']);
    expect(spec.baseUrl).toBe('/api/v1');
    expect(spec.hash).toMatch(/^[0-9a-f]{16}$/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
