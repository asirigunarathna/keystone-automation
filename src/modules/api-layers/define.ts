import fs from 'node:fs';
import path from 'node:path';
import type { APIRequestContext, PlaywrightWorkerArgs, TestType } from '@playwright/test';
import { FrameworkError, loadClientEnvironments, loadConfig, PROJECT_ROOT, useModule } from '@core';
import { contractChecker } from './contract';
import { applyDeviations, environmentKnowledge, knowledgeDir, namesOperation } from './knowledge';
import { apiLayersModule } from './module';
import { loadSpec, type Operation } from './openapi';
import { requestParts, sample } from './samples';
import { resolveApiLayersOptions } from './settings';

export const API_LAYERS = ['L0', 'L1', 'L2'] as const;
export type ApiLayer = (typeof API_LAYERS)[number];
const SAFE = new Set(['get', 'head', 'options']);

/**
 * Tags of a generated L0–L2 case. Cases derived from the spec's contract name that technique, so
 * high-risk domains pass the design check without hand-tagging (#437, DES-001).
 */
export const layerTags = (layer: ApiLayer, domain?: string): string[] => [
  '@regression',
  `@layer:${layer}`,
  '@technique:contract',
  ...(domain ? [`@domain:${domain}`] : []),
];

/** The operations a domain declares layers for: all, or those whose path matches `include` (#429). */
export const operationsFor = <T extends { path: string }>(operations: readonly T[], include?: RegExp): T[] =>
  operations.filter((o) => !include || include.test(o.path));

export interface DefineApiLayersOptions {
  /** Spec name under modules['api-layers'].specs. */
  name: string;
  /** Layers to declare; defaults to all three. */
  layers?: readonly ApiLayer[];
  /** Business domain tag for every generated case. */
  domain?: string;
  /**
   * Only operations whose path matches, so domains sharing one spec each declare their own part
   * (#429): `{ name: 'orders-api', domain: 'checkout', include: /^\/store\// }`.
   */
  include?: RegExp;
}

/**
 * Declares L0–L2 cases for every operation of an OpenAPI document, at collection time (#22).
 * Call once per spec from a client spec file with the client's `test` (so tags are guarded):
 *   defineApiLayers(test, { name: 'orders', domain: 'orders' });
 */
export function defineApiLayers(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any client's composed test
  test: TestType<any, any>,
  { name, layers = API_LAYERS, domain, include }: DefineApiLayersOptions,
): void {
  const config = loadConfig();
  useModule(apiLayersModule.name, config);
  const options = resolveApiLayersOptions(config);
  const source = options.specs[name];
  if (!source) {
    // A spec configured in no environment is a typo: fail. One configured elsewhere only means the
    // API is not tested here (#472): say so in one skipped case instead of stopping every other test.
    const known = loadClientEnvironments().file;
    const elsewhere = Object.values({ ...known.environments, defaults: known.defaults ?? {} }).some(
      (e) =>
        (e as { modules?: Record<string, { specs?: Record<string, unknown> }> }).modules?.['api-layers']
          ?.specs?.[name],
    );
    if (!elsewhere)
      throw new FrameworkError(`No spec "${name}" in modules.api-layers.specs`, 'API_LAYERS_UNKNOWN_SPEC');
    test(`${name} API layers`, { tag: layerTags('L0', domain) }, () => {
      test.skip(true, `spec "${name}" is not configured for environment ${config.env}`);
    });
    return;
  }
  const spec = loadSpec({
    name,
    url: source.url,
    baseUrl: source.baseUrl,
    client: config.client,
    env: config.env,
    maxAgeMinutes: options.maxSpecAgeMinutes,
  });
  const check = contractChecker(spec.doc);
  const knowledge = environmentKnowledge(knowledgeDir(config.client, config.env));
  const run = Date.now().toString(36);
  const stability = stabilityState(
    spec.hash,
    `${config.client}-${config.env}-${name}`,
    options.stabilityMode,
  );

  const execute = async (playwright: PlaywrightWorkerArgs['playwright'], op: Operation, layer: ApiLayer) => {
    // Write cases get their own identifiers (#431): unique per run, worker, operation and layer.
    const seed = SAFE.has(op.method)
      ? undefined
      : `${run}-${process.env.TEST_WORKER_INDEX ?? 0}-${op.key}-${layer}`;
    const parts = requestParts(spec.doc, op, run, seed, knowledge.seed);
    const slow = knowledge.slowRoutes.find((r) => namesOperation(r.operation, op));
    const bodySchema = op.requestBody?.content?.['application/json']?.schema;
    const ctx: APIRequestContext = await playwright.request.newContext({
      baseURL: spec.baseUrl.endsWith('/') ? spec.baseUrl : `${spec.baseUrl}/`,
      extraHTTPHeaders: source.headers,
    });
    try {
      const res = await ctx.fetch(parts.url, {
        method: op.method.toUpperCase(),
        params: parts.query,
        headers: parts.headers,
        data: bodySchema ? sample(spec.doc, bodySchema, run, '', 0, seed) : undefined,
        // A known slow route gets its documented budget instead of the default wait (#257).
        ...(slow ? { timeout: slow.maxMs } : {}),
      });
      const text = await res.text();
      const contentType = res.headers()['content-type'] ?? '';
      let body: unknown = text || undefined;
      let invalidJson = false;
      if (text && contentType.includes('json')) {
        try {
          body = JSON.parse(text);
        } catch {
          invalidJson = true; // the response declares JSON but is not: a contract finding for L2
        }
      }
      // A create leaves nothing behind (#486): delete what it made through the spec's own delete
      // operation for that resource, so shared systems stay as the next case expects them.
      if (op.method === 'post' && res.ok() && body && typeof body === 'object') {
        const remove = spec.operations.find(
          (o) =>
            o.method === 'delete' &&
            o.path.startsWith(`${op.path}/{`) &&
            /^\{[^{}/]{1,100}\}$/.test(o.path.slice(op.path.length + 1)),
        );
        const param = remove?.path.slice(op.path.length + 2, -1);
        const record = body as Record<string, unknown>;
        const id = param === undefined ? undefined : (record[param] ?? record.id);
        if (remove && (typeof id === 'string' || typeof id === 'number'))
          await ctx
            .fetch(remove.path.slice(1).replace(`{${param}}`, encodeURIComponent(String(id))), {
              method: 'DELETE',
            })
            .catch(() => undefined);
      }
      return { status: res.status() as number, body, contentType, invalidJson };
    } finally {
      await ctx.dispose();
    }
  };

  test.describe(`${name} API layers`, () => {
    for (const op of operationsFor(spec.operations, include)) {
      // Titles must be identical in every worker process: use the spec's path template, never sampled values.
      const label = `${op.method.toUpperCase()} ${op.path}`;
      const writes = !SAFE.has(op.method);
      for (const layer of layers) {
        test(`${layer} ${op.key} (${label})`, { tag: layerTags(layer, domain) }, async ({ playwright }) => {
          test.skip(
            writes && !(source.allowWrites ?? options.allowWrites),
            'write operation: allowWrites is off',
          );
          test.skip(layer === 'L0' && stability.skip(op.key), 'known unstable route (L0 guard)');
          const res = await execute(playwright, op, layer);
          const info = test.info();
          const slow = knowledge.slowRoutes.find((r) => namesOperation(r.operation, op));
          if (slow)
            info.annotations.push({
              type: 'known-slow',
              description: `${slow.maxMs} ms budget: ${slow.reason}`,
            });
          if (layer === 'L0') {
            if (res.status >= 500 && stability.mode === 'discovery') {
              stability.record(op.key);
              info.annotations.push({
                type: 'amber',
                description: `L0 discovery: ${res.status} recorded as unstable`,
              });
              return;
            }
            if (res.status >= 500)
              throw new FrameworkError(`${label} returned ${res.status}`, 'API_L0_SERVER_ERROR');
            return;
          }
          if (layer === 'L1') {
            const routeMissing = (res.status === 404 && !op.responses['404']) || res.status === 405;
            if (routeMissing)
              throw new FrameworkError(`${label} is not reachable (${res.status})`, 'API_L1_UNREACHABLE');
            if (res.status >= 500)
              throw new FrameworkError(`${label} returned ${res.status}`, 'API_L1_SERVER_ERROR');
            return;
          }
          const findings = res.invalidJson
            ? [
                {
                  level: 'red' as const,
                  code: 'invalid_json_body' as const,
                  message: `${label} declares ${res.contentType} but the body is not JSON: ${String(res.body).slice(0, 80)}`,
                },
              ]
            : check(op.responses, res.status, res.body, res.contentType);
          const reviewed = applyDeviations(findings, op, res.status, knowledge);
          for (const f of reviewed.filter((x) => x.level === 'amber'))
            info.annotations.push({ type: 'amber', description: `${f.code}: ${f.message}` });
          const red = reviewed.filter((x) => x.level === 'red');
          if (red.length)
            throw new FrameworkError(red.map((f) => `${f.code}: ${f.message}`).join('\n'), 'API_L2_CONTRACT');
        });
      }
    }
  });
}

/** L0 stability modes (#265): discovery learns unstable routes, guard fails only on new ones. */
function stabilityState(hash: string, id: string, configured: string) {
  const file = path.join(PROJECT_ROOT, '.cache', 'openapi', `${id}.unstable.json`);
  const known = fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, 'utf8')) as { hash: string; routes: string[] })
    : undefined;
  const mode = configured === 'auto' ? (!known || known.hash !== hash ? 'discovery' : 'guard') : configured;
  const routes = new Set(mode === 'discovery' && known?.hash !== hash ? [] : (known?.routes ?? []));
  if (mode === 'discovery') fs.writeFileSync(file, JSON.stringify({ hash, routes: [...routes] }));
  return {
    mode,
    skip: (key: string) => mode === 'guard' && routes.has(key),
    record(key: string) {
      const current = JSON.parse(fs.readFileSync(file, 'utf8')) as { hash: string; routes: string[] };
      if (!current.routes.includes(key))
        fs.writeFileSync(file, JSON.stringify({ hash, routes: [...current.routes, key] }));
    },
  };
}
