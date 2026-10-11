import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { applyDeviations, environmentKnowledge, namesOperation } from '../../../src/modules/api-layers';
import { requestParts } from '../../../src/modules/api-layers/samples';

/** Environment knowledge files (#257): validated data, applied by the API layers. */
const op = { key: 'getOrderById', method: 'get', path: '/store/order/{orderId}' };

test('an environment without files knows nothing; files are validated with the file named', ({}, info) => {
  const dir = info.outputPath('env');
  expect(environmentKnowledge(dir)).toEqual({ slowRoutes: [], deviations: [], seed: {} });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'slow-routes.json'),
    JSON.stringify({ routes: [{ operation: 'x', maxMs: 0 }] }),
  );
  expect(() => environmentKnowledge(dir)).toThrow(/slow-routes\.json is invalid/);
  fs.writeFileSync(path.join(dir, 'slow-routes.json'), '{ not json');
  expect(() => environmentKnowledge(dir)).toThrow(
    expect.objectContaining({ code: 'API_LAYERS_KNOWLEDGE_INVALID' }),
  );
});

test('operations are named by id or by method and path template', () => {
  expect(namesOperation('getOrderById', op)).toBe(true);
  expect(namesOperation('GET /store/order/{orderId}', op)).toBe(true);
  expect(namesOperation('GET /store/order/1', op)).toBe(false);
});

test('a recorded deviation turns its red finding amber with the reason; others stay red', () => {
  const knowledge = {
    deviations: [
      {
        operation: 'GET /store/order/{orderId}',
        code: 'undocumented_status' as const,
        status: 404,
        reason: 'returns 404 for unknown ids; spec lists only 200',
        issue: 'SHOP-77',
      },
    ],
  };
  const findings = [
    { level: 'red' as const, code: 'undocumented_status' as const, message: 'Status 404 is not documented' },
    { level: 'red' as const, code: 'schema_mismatch' as const, message: 'bad body' },
    { level: 'amber' as const, code: 'missing_response_schema' as const, message: 'no schema' },
  ];
  expect(applyDeviations(findings, op, 404, knowledge)).toEqual([
    {
      level: 'amber',
      code: 'undocumented_status',
      message:
        'known spec deviation (SHOP-77): returns 404 for unknown ids; spec lists only 200 — Status 404 is not documented',
    },
    findings[1],
    findings[2],
  ]);
  // The deviation is about 404; a 500 with the same code is still a failure.
  expect(applyDeviations(findings, op, 500, knowledge)[0]!.level).toBe('red');
});

test('seed data fills known parameter values; write cases keep their own ids', () => {
  const doc = {};
  const params = {
    path: '/store/order/{orderId}',
    parameters: [{ name: 'orderId', in: 'path', schema: { type: 'integer' } }],
  };
  expect(requestParts(doc, params, 'run1', undefined, { orderId: 7 }).url).toBe('store/order/7');
  expect(requestParts(doc, params, 'run1', 'seed-1', { orderId: 7 }).url).not.toBe('store/order/7');
});
