import fs from 'node:fs';
import path from 'node:path';
import { clientRoot, FrameworkError } from '@core';
import { z } from 'zod';
import type { ContractFinding } from './contract';

/**
 * Environment knowledge (#257): what a team knows about one environment lives in data files next
 * to the tests, not in test code — clients/<client>/environments/<env>/ (the repo root's
 * environments/<env>/ in a client framework):
 *
 *   slow-routes.json      { "routes": [{ "operation", "maxMs", "reason" }] }
 *   spec-deviations.json  { "deviations": [{ "operation", "code", "status"?, "reason", "issue"? }] }
 *   seed-data.json        { "values": { "<parameter name>": <value> }, "reason"? }
 *
 * "operation" is an operationId or "METHOD /path/{template}". Every entry carries its reason, so
 * the file reads as the environment's documentation; deviations name their issue when one exists.
 */
const operation = z.string().min(1);
const reason = z.string().min(3);

const slowRoutesSchema = z.strictObject({
  routes: z.array(z.strictObject({ operation, maxMs: z.number().int().positive(), reason })),
});
const deviationsSchema = z.strictObject({
  deviations: z.array(
    z.strictObject({
      operation,
      code: z.enum([
        'server_error_5xx',
        'undocumented_status',
        'schema_mismatch',
        'missing_response_schema',
        'missing_response_contract',
        'invalid_json_body',
      ]),
      status: z.number().int().optional(),
      reason,
      issue: z.string().optional(),
    }),
  ),
});
const seedSchema = z.strictObject({
  values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  reason: z.string().optional(),
});

export interface EnvironmentKnowledge {
  slowRoutes: z.output<typeof slowRoutesSchema>['routes'];
  deviations: z.output<typeof deviationsSchema>['deviations'];
  seed: Record<string, string | number | boolean>;
}

function read<T extends z.ZodType>(dir: string, file: string, schema: T): z.output<T> | undefined {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) return undefined;
  let json: unknown;
  try {
    json = JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (e) {
    throw new FrameworkError(
      `${file} is not valid JSON: ${(e as Error).message}`,
      'API_LAYERS_KNOWLEDGE_INVALID',
    );
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success)
    throw new FrameworkError(
      `${file} is invalid:\n${z.prettifyError(parsed.error)}`,
      'API_LAYERS_KNOWLEDGE_INVALID',
    );
  return parsed.data;
}

/** The environment's knowledge files, validated; empty when it has none. */
export function environmentKnowledge(dir: string): EnvironmentKnowledge {
  return {
    slowRoutes: read(dir, 'slow-routes.json', slowRoutesSchema)?.routes ?? [],
    deviations: read(dir, 'spec-deviations.json', deviationsSchema)?.deviations ?? [],
    seed: read(dir, 'seed-data.json', seedSchema)?.values ?? {},
  };
}

export const knowledgeDir = (client: string, env: string) =>
  path.join(clientRoot(client), 'environments', env);

/** True when an entry names this operation by id or by "METHOD /path". */
export const namesOperation = (entry: string, op: { key: string; method: string; path: string }) =>
  entry === op.key || entry === `${op.method.toUpperCase()} ${op.path}`;

/**
 * Red findings matching a recorded deviation become amber with the reason: still visible in every
 * report, no longer failing, until the spec or the system is fixed.
 */
export function applyDeviations(
  findings: ContractFinding[],
  op: { key: string; method: string; path: string },
  status: number,
  knowledge: Pick<EnvironmentKnowledge, 'deviations'>,
): ContractFinding[] {
  return findings.map((f) => {
    if (f.level !== 'red') return f;
    const known = knowledge.deviations.find(
      (d) =>
        namesOperation(d.operation, op) &&
        d.code === f.code &&
        (d.status === undefined || d.status === status),
    );
    return known
      ? {
          ...f,
          level: 'amber',
          message: `known spec deviation${known.issue ? ` (${known.issue})` : ''}: ${known.reason} — ${f.message}`,
        }
      : f;
  });
}
