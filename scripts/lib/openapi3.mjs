/**
 * Swagger 2.0 → OpenAPI 3.0 (#465): many APIs still publish Swagger 2.0 (Gitea, older enterprise
 * services). Converts the parts Keystone reads — servers, schemas, parameters, request bodies,
 * responses — deterministically and without dependencies, so API layers and typed clients treat
 * both versions alike. OpenAPI 3 documents pass through unchanged.
 */
const REFS = [
  ['#/definitions/', '#/components/schemas/'],
  ['#/parameters/', '#/components/parameters/'],
  ['#/responses/', '#/components/responses/'],
];

/** Rewrites $refs and Swagger-only keywords anywhere in a schema tree. */
function rewrite(node) {
  if (Array.isArray(node)) return node.map(rewrite);
  if (!node || typeof node !== 'object') return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === '$ref' && typeof v === 'string') {
      const pair = REFS.find(([from]) => v.startsWith(from));
      out.$ref = pair ? pair[1] + v.slice(pair[0].length) : v;
    } else if (k === 'x-nullable') out.nullable = v;
    else out[k] = rewrite(v);
  }
  if (out.type === 'file') {
    out.type = 'string';
    out.format = 'binary';
  }
  return out;
}

const SCHEMA_KEYS = [
  'type',
  'format',
  'items',
  'enum',
  'default',
  'minimum',
  'maximum',
  'minLength',
  'maxLength',
  'pattern',
  'collectionFormat',
];

/** A non-body Swagger parameter as an OpenAPI 3 parameter with a schema. */
function parameter(p) {
  if (p.$ref) return rewrite(p);
  const schema = {};
  const rest = {};
  for (const [k, v] of Object.entries(p)) (SCHEMA_KEYS.includes(k) ? schema : rest)[k] = v;
  delete schema.collectionFormat;
  return { ...rewrite(rest), ...(Object.keys(schema).length ? { schema: rewrite(schema) } : {}) };
}

/** body and formData parameters become one request body. */
function requestBody(params, consumes) {
  const body = params.find((p) => p.in === 'body');
  if (body)
    return {
      ...(body.description ? { description: body.description } : {}),
      required: body.required === true,
      content: Object.fromEntries(
        (consumes.length ? consumes : ['application/json']).map((c) => [
          c,
          { schema: rewrite(body.schema ?? {}) },
        ]),
      ),
    };
  const form = params.filter((p) => p.in === 'formData');
  if (!form.length) return undefined;
  const type = form.some((p) => p.type === 'file')
    ? 'multipart/form-data'
    : 'application/x-www-form-urlencoded';
  return {
    content: {
      [type]: {
        schema: {
          type: 'object',
          properties: Object.fromEntries(form.map((p) => [p.name, parameter(p).schema ?? {}])),
          ...(form.some((p) => p.required)
            ? { required: form.filter((p) => p.required).map((p) => p.name) }
            : {}),
        },
      },
    },
  };
}

function responses(rs = {}, produces) {
  return Object.fromEntries(
    Object.entries(rs).map(([status, r]) => {
      if (r.$ref) return [status, rewrite(r)];
      const { schema } = r;
      const rest = omit(r, ['schema', 'examples']);
      return [
        status,
        {
          description: rest.description ?? '',
          ...(rest.headers ? { headers: rewrite(rest.headers) } : {}),
          ...(schema
            ? {
                content: Object.fromEntries(
                  (produces.length ? produces : ['application/json']).map((c) => [
                    c,
                    { schema: rewrite(schema) },
                  ]),
                ),
              }
            : {}),
        },
      ];
    }),
  );
}

/** The object without the named keys. */
const omit = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch'];

/** The document as OpenAPI 3.0; OpenAPI 3 input is returned as is. */
export function toOpenApi3(doc) {
  if (!doc || doc.swagger !== '2.0') return doc;
  const scheme = doc.schemes?.includes('https') ? 'https' : (doc.schemes?.[0] ?? 'https');
  const url = doc.host ? `${scheme}://${doc.host}${doc.basePath ?? ''}` : (doc.basePath ?? '/');
  const paths = {};
  for (const [p, item] of Object.entries(doc.paths ?? {})) {
    const shared = item.parameters ?? [];
    const next = {};
    for (const [k, v] of Object.entries(item)) {
      // Path-level parameters are copied into each operation below, never kept twice.
      if (k === 'parameters') continue;
      if (!METHODS.includes(k)) {
        next[k] = rewrite(v);
        continue;
      }
      const params = [
        ...shared.filter((s) => !(v.parameters ?? []).some((o) => o.name === s.name && o.in === s.in)),
        ...(v.parameters ?? []),
      ];
      const consumes = v.consumes ?? doc.consumes ?? [];
      const produces = v.produces ?? doc.produces ?? [];
      const op = omit(v, ['parameters', 'consumes', 'produces', 'responses', 'schemes']);
      const rs = v.responses;
      const body = requestBody(params, consumes);
      next[k] = {
        ...rewrite(op),
        parameters: params.filter((x) => x.in !== 'body' && x.in !== 'formData').map(parameter),
        ...(body ? { requestBody: body } : {}),
        responses: responses(rs, produces),
      };
    }
    paths[p] = next;
  }
  const { definitions, parameters, responses: rs, securityDefinitions } = doc;
  const rest = omit(doc, [
    'swagger',
    'host',
    'basePath',
    'schemes',
    'consumes',
    'produces',
    'definitions',
    'parameters',
    'responses',
    'securityDefinitions',
  ]);
  return {
    ...rewrite(rest),
    openapi: '3.0.3',
    servers: [{ url }],
    paths,
    components: {
      schemas: rewrite(definitions ?? {}),
      parameters: Object.fromEntries(
        Object.entries(parameters ?? {})
          .filter(([, p]) => p.in !== 'body')
          .map(([k, p]) => [k, parameter(p)]),
      ),
      responses: responses(rs, doc.produces ?? []),
      ...(securityDefinitions ? { securitySchemes: rewrite(securityDefinitions) } : {}),
    },
  };
}
