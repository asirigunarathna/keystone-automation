import type { APIRequestContext, PlaywrightWorkerArgs, TestType } from '@playwright/test';
import { FrameworkError, loadConfig, useModule } from '@core';
import { contractChecker } from './contract';
import { apiLayersModule } from './module';
import { deref, loadSpec, type Json, type Operation } from './openapi';
import { sample } from './samples';
import { resolveApiLayersOptions } from './settings';

/**
 * Stateful workflows from the spec (#281): a `{param}` in a create path means "create the parent
 * first", so creates chain (owner → pet → visit). Each chain creates every resource with valid,
 * unique data, reads each back against its contract, then deletes in reverse order. Reference data
 * in request bodies (e.g. a pet type) comes from the matching list endpoint.
 */
export interface WorkflowStep {
  create: Operation;
  /** Path parameter that identifies the created resource in its read/delete paths. */
  idParam?: string;
  read?: Operation;
  remove?: Operation;
}

const PARAM = /\{([^{}]{1,100})\}/g;
const okSchema = (op: Operation) =>
  Object.entries(op.responses).find(([c]) => /^2/.test(c))?.[1]?.content?.['application/json']?.schema;

/** Create chains ending at each leaf create operation, parents first. */
export function workflowChains(ops: Operation[]): WorkflowStep[][] {
  // Workflows send JSON: a create taking another media type (an upload) is not a chain step (#433).
  const jsonBody = (o: Operation) =>
    !o.requestBody?.content || Boolean(o.requestBody.content['application/json']);
  const creates = ops.filter((o) => o.method === 'post' && jsonBody(o));
  const byPath = (method: string, path: string) => ops.find((o) => o.method === method && o.path === path);
  const stepFor = (create: Operation): WorkflowStep => {
    // The item path is the create path plus one parameter: /owners → /owners/{ownerId}.
    const item = ops.find(
      (o) =>
        o.method === 'get' &&
        new RegExp(`^${create.path.replace(/[{}]/g, '\\$&')}/\\{[^}/]+\\}$`).test(o.path),
    );
    const idParam = item?.path.match(/\{([^{}]{1,100})\}$/)?.[1];
    return { create, idParam, read: item, remove: item && byPath('delete', item.path) };
  };
  const chainFor = (create: Operation): WorkflowStep[] | undefined => {
    const chain: WorkflowStep[] = [];
    for (const m of create.path.matchAll(PARAM)) {
      const parentPath = create.path.slice(0, m.index! - 1);
      const parent = byPath('post', parentPath);
      if (!parent) return undefined; // a parameter we cannot create: not a workflow
      chain.push(stepFor(parent));
    }
    return [...chain, stepFor(create)];
  };
  const isPrefix = (c: Operation) => creates.some((o) => o !== c && o.path.startsWith(`${c.path}/`));
  return creates
    .filter((c) => !isPrefix(c) && c.path.includes('{'))
    .map(chainFor)
    .filter((c): c is WorkflowStep[] => Boolean(c && c.slice(0, -1).every((s) => s.idParam)));
}

/** Request body: sampled from the schema, reference objects taken from their list endpoint. */
async function bodyFor(ctx: APIRequestContext, doc: Json, ops: Operation[], op: Operation, run: string) {
  const schema = op.requestBody?.content?.['application/json']?.schema;
  if (!schema) return undefined;
  const body = sample(doc, schema, run);
  const props = deref(doc, schema)?.properties ?? {};
  for (const [key, prop] of Object.entries<Json>(props)) {
    if (!prop?.$ref) continue;
    const list = ops.find((o) => {
      const s = okSchema(o);
      return (
        o.method === 'get' && !o.path.includes('{') && s?.type === 'array' && s.items?.$ref === prop.$ref
      );
    });
    if (!list) continue;
    const items = (await (await ctx.get(list.path.replace(/^\//, ''))).json()) as Json[];
    if (items[0]) body[key] = items[0];
  }
  return body;
}

export interface DefineApiWorkflowsOptions {
  /** Spec name under modules['api-layers'].specs. */
  name: string;
  domain?: string;
  /** Only chains whose leaf path matches. */
  include?: RegExp;
}

export function defineApiWorkflows(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any client's composed test
  test: TestType<any, any>,
  { name, domain, include }: DefineApiWorkflowsOptions,
): void {
  const config = loadConfig();
  useModule(apiLayersModule.name, config);
  const options = resolveApiLayersOptions(config);
  const source = options.specs[name];
  if (!source)
    throw new FrameworkError(`No spec "${name}" in modules.api-layers.specs`, 'API_LAYERS_UNKNOWN_SPEC');
  const spec = loadSpec({
    name,
    url: source.url,
    baseUrl: source.baseUrl,
    client: config.client,
    env: config.env,
    maxAgeMinutes: options.maxSpecAgeMinutes,
  });
  const check = contractChecker(spec.doc);
  const chains = workflowChains(spec.operations).filter(
    (c) => !include || include.test(c.at(-1)!.create.path),
  );
  const tags = ['@regression', '@layer:L4', '@technique:use-case', ...(domain ? [`@domain:${domain}`] : [])];

  test.describe(`${name} API workflows`, () => {
    for (const chain of chains) {
      const title = chain.map((s) => s.create.key).join(' → ');
      test(
        `L4 ${title}`,
        { tag: [...tags, ...chain.map((s) => `@op:${s.create.key}`)] },
        async ({ playwright }: PlaywrightWorkerArgs) => {
          test.skip(
            !(source.allowWrites ?? options.allowWrites),
            'workflows create data: allowWrites is off',
          );
          const run = Date.now().toString(36);
          const ctx = await playwright.request.newContext({
            baseURL: spec.baseUrl.endsWith('/') ? spec.baseUrl : `${spec.baseUrl}/`,
            extraHTTPHeaders: source.headers,
          });
          const ids: Record<string, string> = {};
          const created: WorkflowStep[] = [];
          const fill = (path: string) =>
            path.replace(/^\//, '').replace(PARAM, (_, p: string) => {
              if (!(p in ids)) throw new FrameworkError(`No value for {${p}}`, 'API_WORKFLOW_PARAM');
              return ids[p]!;
            });
          try {
            for (const step of chain) {
              const res = await ctx.post(fill(step.create.path), {
                data: await bodyFor(ctx, spec.doc, spec.operations, step.create, run),
              });
              const text = await res.text();
              const body = (() => {
                try {
                  return JSON.parse(text) as unknown;
                } catch {
                  return undefined;
                }
              })();
              const red = check(
                step.create.responses,
                res.status(),
                body,
                res.headers()['content-type'] ?? '',
              ).filter((f) => f.level === 'red');
              if (red.length || res.status() >= 300)
                throw new FrameworkError(
                  `${step.create.key}: ${res.status()} ${red.map((f) => f.message).join('; ') || text.slice(0, 200)}`,
                  'API_WORKFLOW_STEP',
                );
              if (step.idParam) ids[step.idParam] = String((body as { id?: unknown }).id);
              created.push(step);
            }
            for (const step of created.filter((s) => s.read)) {
              const res = await ctx.get(fill(step.read!.path));
              const red = check(
                step.read!.responses,
                res.status(),
                await res.json().catch(() => undefined),
                res.headers()['content-type'] ?? '',
              ).filter((f) => f.level === 'red');
              if (res.status() !== 200 || red.length)
                throw new FrameworkError(
                  `read-back ${step.read!.key}: ${res.status()} ${red.map((f) => f.message).join('; ')}`,
                  'API_WORKFLOW_READ',
                );
            }
          } finally {
            // Reverse order; any 2xx counts (delete status codes are often under-documented).
            for (const step of [...created].reverse().filter((s) => s.remove))
              await ctx.delete(fill(step.remove!.path)).catch(() => undefined);
            await ctx.dispose();
          }
        },
      );
    }
  });
}
