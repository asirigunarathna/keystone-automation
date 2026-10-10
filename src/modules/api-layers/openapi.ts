import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FrameworkError, PROJECT_ROOT } from '@core';

/* eslint-disable @typescript-eslint/no-explicit-any -- OpenAPI documents are untyped JSON */
export type Json = any;
export const HTTP_METHODS = ['get', 'head', 'options', 'post', 'put', 'patch', 'delete'] as const;
export type Method = (typeof HTTP_METHODS)[number];

export interface Operation {
  /** Stable key: operationId, else METHOD path. */
  key: string;
  method: Method;
  path: string;
  parameters: Json[];
  requestBody?: Json;
  responses: Record<string, Json>;
}

export interface LoadedSpec {
  doc: Json;
  hash: string;
  file: string;
  baseUrl: string;
  operations: Operation[];
}

/** Reads a spec from the cache, fetching it synchronously at collection time when missing or stale. */
/** The shared converter: scripts/lib in the Keystone repository, cli/lib in the published library. */
const CONVERTER = [
  path.join(__dirname, '..', '..', '..', 'scripts', 'lib', 'openapi3.mjs'),
  path.join(__dirname, '..', '..', 'cli', 'lib', 'openapi3.mjs'),
].find((f) => fs.existsSync(f));

/** Rewrites a cached Swagger 2.0 document as OpenAPI 3 (an ES module, so in a short child process). */
function toOpenApi3File(file: string): void {
  if (!CONVERTER)
    throw new FrameworkError(
      'Swagger 2.0 converter missing from this installation',
      'API_LAYERS_SPEC_INVALID',
    );
  const script = `import(process.argv[1]).then(({ toOpenApi3 }) => { const fs = require('fs'); fs.writeFileSync(process.argv[2], JSON.stringify(toOpenApi3(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))))); })`;
  execFileSync(process.execPath, ['-e', script, pathToFileURL(CONVERTER).href, file], {
    stdio: 'pipe',
    timeout: 30_000,
  });
}

export function loadSpec(opts: {
  name: string;
  url: string;
  client: string;
  env: string;
  maxAgeMinutes: number;
  baseUrl?: string;
}): LoadedSpec {
  const dir = path.join(PROJECT_ROOT, '.cache', 'openapi');
  const file = path.join(dir, `${opts.client}-${opts.env}-${opts.name}.json`);
  const stale = !fs.existsSync(file) || Date.now() - fs.statSync(file).mtimeMs > opts.maxAgeMinutes * 60_000;
  if (stale) {
    fs.mkdirSync(dir, { recursive: true });
    const isUrl = /^https?:\/\//.test(opts.url);
    try {
      if (isUrl) {
        // Test declarations are synchronous, so the fetch runs in a short child process.
        const script = `fetch(process.argv[1]).then(async r => { if (!r.ok) throw new Error('HTTP ' + r.status); require('fs').writeFileSync(process.argv[2], await r.text()); }).catch(e => { console.error(e.message); process.exit(1); })`;
        execFileSync(process.execPath, ['-e', script, opts.url, file], { stdio: 'pipe', timeout: 30_000 });
      } else {
        fs.copyFileSync(path.resolve(PROJECT_ROOT, opts.url), file);
      }
    } catch (e) {
      throw new FrameworkError(
        `Could not load OpenAPI "${opts.name}" from ${opts.url}: ${(e as Error).message}`,
        'API_LAYERS_SPEC_UNAVAILABLE',
      );
    }
  }
  // Swagger 2.0 (#465): converted once, when cached, by the converter the CLI tools share.
  if (JSON.parse(fs.readFileSync(file, 'utf8')).swagger === '2.0') toOpenApi3File(file);
  const text = fs.readFileSync(file, 'utf8');
  const doc = JSON.parse(text);
  if (typeof doc.openapi !== 'string' || !doc.paths) {
    throw new FrameworkError(
      `"${opts.name}" is not an OpenAPI 3 or Swagger 2.0 document`,
      'API_LAYERS_SPEC_INVALID',
    );
  }
  const server = doc.servers?.[0]?.url ?? '/';
  const baseUrl =
    opts.baseUrl ?? (/^https?:\/\//.test(opts.url) ? new URL(server, opts.url).toString() : server);
  return {
    doc,
    file,
    hash: createHash('sha256').update(text).digest('hex').slice(0, 16),
    baseUrl,
    operations: operations(doc),
  };
}

function operations(doc: Json): Operation[] {
  const ops: Operation[] = [];
  for (const [p, item] of Object.entries<Json>(doc.paths)) {
    for (const method of HTTP_METHODS) {
      const op = item[method];
      if (!op) continue;
      ops.push({
        key: op.operationId ?? `${method.toUpperCase()} ${p}`,
        method,
        path: p,
        parameters: [...(item.parameters ?? []), ...(op.parameters ?? [])].map((x: Json) => deref(doc, x)),
        requestBody: op.requestBody ? deref(doc, op.requestBody) : undefined,
        responses: op.responses ?? {},
      });
    }
  }
  return ops;
}

/** Resolves an internal $ref (one level); schemas keep their refs for the validator. */
export function deref(doc: Json, node: Json): Json {
  if (!node?.$ref || typeof node.$ref !== 'string' || !node.$ref.startsWith('#/')) return node;
  return node.$ref
    .slice(2)
    .split('/')
    .reduce((acc: Json, k: string) => acc?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], doc);
}
