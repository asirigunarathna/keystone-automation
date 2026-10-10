import { Ajv, type ValidateFunction } from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import type { Json } from './openapi';

export interface ContractFinding {
  /** red fails the case; amber is reported but does not fail (spec gaps, ADR-style rule LAY-003). */
  level: 'red' | 'amber';
  code:
    | 'server_error_5xx'
    | 'undocumented_status'
    | 'schema_mismatch'
    | 'missing_response_schema'
    | 'missing_response_contract'
    | 'invalid_json_body';
  message: string;
}

/** Validators for one spec: response schemas compiled lazily with the whole document as context. */
/**
 * A response object, following `$ref`s into components (shared responses such as
 * #/components/responses/Repository), so their schemas are validated rather than reported missing.
 */
export function resolveResponse(doc: Json, response: Json, depth = 0): Json {
  const ref = response?.$ref;
  if (typeof ref !== 'string' || depth > 5 || !ref.startsWith('#/')) return response;
  const target = ref
    .slice(2)
    .split('/')
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((node: Json, key) => node?.[key], doc);
  return target === undefined ? response : resolveResponse(doc, target, depth + 1);
}

export function contractChecker(doc: Json) {
  const AjvClass = String(doc.openapi).startsWith('3.1') ? Ajv2020 : Ajv;
  const ajv = new AjvClass({ strict: false, allErrors: true });
  (addFormats as unknown as (a: unknown) => void)(ajv);
  ajv.addSchema({ ...doc, $id: 'spec' }, 'spec');
  const cache = new Map<string, ValidateFunction>();
  const validator = (schema: Json): ValidateFunction => {
    const key = JSON.stringify(schema);
    let fn = cache.get(key);
    if (!fn) {
      const rewritten = JSON.parse(key.replace(/"#\/components\//g, '"spec#/components/'));
      fn = ajv.compile(rewritten);
      cache.set(key, fn);
    }
    return fn;
  };

  /** L2 rules for one executed response. */
  return function check(
    responses: Record<string, Json>,
    status: number,
    body: unknown,
    contentType: string,
  ): ContractFinding[] {
    if (status >= 500) return [{ level: 'red', code: 'server_error_5xx', message: `Server error ${status}` }];
    if (!Object.keys(responses).length) {
      return [
        { level: 'amber', code: 'missing_response_contract', message: 'Operation documents no responses' },
      ];
    }
    const documented = resolveResponse(
      doc,
      responses[String(status)] ??
        responses[`${String(status)[0]}XX`] ??
        (status >= 400 ? responses.default : undefined),
    );
    if (!documented) {
      return [
        {
          level: 'red',
          code: 'undocumented_status',
          message: `Status ${status} is not documented (${Object.keys(responses).join(', ')})`,
        },
      ];
    }
    const schema = documented.content?.['application/json']?.schema ?? documented.content?.['*/*']?.schema;
    if (!schema) {
      return contentType.includes('json') && body !== undefined
        ? [
            {
              level: 'amber',
              code: 'missing_response_schema',
              message: `Status ${status} has no response schema`,
            },
          ]
        : [];
    }
    const validate = validator(schema);
    if (validate(body)) return [];
    const errors = (validate.errors ?? [])
      .slice(0, 5)
      .map((e) => `${e.instancePath || '/'} ${e.message}`)
      .join('; ');
    return [
      { level: 'red', code: 'schema_mismatch', message: `Response ${status} violates its schema: ${errors}` },
    ];
  };
}
