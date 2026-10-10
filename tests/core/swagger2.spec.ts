import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';
import { loadSpec } from '../../src/modules/api-layers/openapi';

/** Swagger 2.0 (#465): converted to OpenAPI 3 for the API layers and the typed-client generator. */
const swagger = {
  swagger: '2.0',
  info: { title: 'Forge', version: '1.24' },
  host: 'forge.test',
  basePath: '/api/v1',
  schemes: ['http', 'https'],
  consumes: ['application/json'],
  produces: ['application/json'],
  paths: {
    '/repos/{owner}/{repo}': {
      parameters: [{ name: 'owner', in: 'path', required: true, type: 'string' }],
      get: {
        operationId: 'repoGet',
        tags: ['repository'],
        parameters: [{ name: 'repo', in: 'path', required: true, type: 'string' }],
        responses: {
          '200': { description: 'Repository', schema: { $ref: '#/definitions/Repository' } },
          '404': { $ref: '#/responses/notFound' },
        },
      },
    },
    '/user/repos': {
      post: {
        operationId: 'createCurrentUserRepo',
        parameters: [
          { name: 'body', in: 'body', required: true, schema: { $ref: '#/definitions/CreateRepoOption' } },
        ],
        responses: { '201': { $ref: '#/responses/Repository' } },
      },
    },
    '/repos/{owner}/{repo}/releases/{id}/assets': {
      post: {
        operationId: 'repoCreateReleaseAttachment',
        consumes: ['multipart/form-data'],
        parameters: [
          { name: 'id', in: 'path', required: true, type: 'integer', format: 'int64' },
          { name: 'attachment', in: 'formData', required: true, type: 'file' },
          { name: 'name', in: 'query', type: 'string' },
        ],
        responses: { '201': { description: 'Attachment' } },
      },
    },
  },
  definitions: {
    Repository: {
      type: 'object',
      properties: {
        id: { type: 'integer', format: 'int64' },
        owner: { $ref: '#/definitions/User' },
        parent: { $ref: '#/definitions/Repository' },
        mirror_interval: { type: 'string', 'x-nullable': true },
      },
    },
    User: { type: 'object', properties: { login: { type: 'string' } } },
    CreateRepoOption: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } },
  },
  responses: {
    notFound: { description: 'Not found' },
    Repository: { description: 'Repository', schema: { $ref: '#/definitions/Repository' } },
  },
  securityDefinitions: { Token: { type: 'apiKey', name: 'Authorization', in: 'header' } },
};

const converter = async () =>
  (await import(pathToFileURL(path.join(PROJECT_ROOT, 'scripts/lib/openapi3.mjs')).href)) as {
    toOpenApi3: (d: unknown) => Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  };

test('a Swagger 2.0 document becomes OpenAPI 3: servers, schemas, bodies, responses, refs', async () => {
  const { toOpenApi3 } = await converter();
  const doc = toOpenApi3(swagger);
  expect(doc.openapi).toBe('3.0.3');
  expect(doc.servers).toEqual([{ url: 'https://forge.test/api/v1' }]);
  expect(doc.components.schemas.Repository.properties.owner).toEqual({ $ref: '#/components/schemas/User' });
  expect(doc.components.schemas.Repository.properties.mirror_interval).toEqual({
    type: 'string',
    nullable: true,
  });
  expect(doc.components.securitySchemes.Token).toEqual({
    type: 'apiKey',
    name: 'Authorization',
    in: 'header',
  });
  const get = doc.paths['/repos/{owner}/{repo}'].get;
  // Path-level parameters are inherited by each operation, typed through a schema.
  expect(get.parameters).toEqual([
    { name: 'owner', in: 'path', required: true, schema: { type: 'string' } },
    { name: 'repo', in: 'path', required: true, schema: { type: 'string' } },
  ]);
  expect(get.responses['200']).toEqual({
    description: 'Repository',
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Repository' } } },
  });
  expect(get.responses['404']).toEqual({ $ref: '#/components/responses/notFound' });
  expect(doc.paths['/user/repos'].post.requestBody).toEqual({
    required: true,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateRepoOption' } } },
  });
  const upload = doc.paths['/repos/{owner}/{repo}/releases/{id}/assets'].post;
  expect(upload.requestBody.content['multipart/form-data'].schema).toEqual({
    type: 'object',
    properties: { attachment: { type: 'string', format: 'binary' } },
    required: ['attachment'],
  });
  expect(upload.parameters.map((p: { name: string }) => p.name)).toEqual(['id', 'name']);
  expect(upload.responses['201']).toEqual({ description: 'Attachment' });
});

test('OpenAPI 3 documents pass through unchanged', async () => {
  const { toOpenApi3 } = await converter();
  const oas = { openapi: '3.1.0', paths: {} };
  expect(toOpenApi3(oas)).toBe(oas);
});

test('the API layers load a Swagger 2.0 spec as their operations', ({}, info) => {
  const file = info.outputPath('forge.swagger.json');
  fs.writeFileSync(file, JSON.stringify(swagger));
  const spec = loadSpec({
    name: `swagger2-${Date.now()}`,
    url: file,
    client: 'selftest',
    env: 'dev',
    maxAgeMinutes: 0,
  });
  try {
    expect(spec.baseUrl).toBe('https://forge.test/api/v1');
    expect(spec.operations.map((o) => o.key).sort()).toEqual([
      'createCurrentUserRepo',
      'repoCreateReleaseAttachment',
      'repoGet',
    ]);
  } finally {
    fs.rmSync(spec.file, { force: true });
  }
});

test('the typed-client generator reads Swagger 2.0', ({}, info) => {
  const file = info.outputPath('forge.swagger.json');
  fs.writeFileSync(file, JSON.stringify(swagger));
  const client = `selftest-${Date.now()}`;
  const out = path.join(PROJECT_ROOT, 'clients', client);
  const run = spawnSync(
    'node',
    [
      path.join(PROJECT_ROOT, 'scripts/api-client.mjs'),
      '--spec',
      file,
      '--client',
      client,
      '--domain',
      'repos',
    ],
    {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
    },
  );
  try {
    expect(run.status, run.stderr).toBe(0);
    const generated = fs.readFileSync(path.join(out, 'domains/repos/api/repos.generated.ts'), 'utf8');
    // Repository.parent is a Repository: annotated so TypeScript accepts the cycle.
    expect(generated).toContain('export const RepositorySchema: z.ZodType<any> = z.object(');
    expect(generated).toContain('export const UserSchema = z.object(');
    expect(generated).toContain('repoGet: (owner: string | number, repo: string | number');
    // Three operations: a small API gets a starter for each.
    expect(fs.readdirSync(path.join(out, 'domains/repos/tests/api')).sort()).toEqual([
      'createCurrentUserRepo.scaffold.ts',
      'repoCreateReleaseAttachment.scaffold.ts',
      'repoGet.scaffold.ts',
    ]);
    // A shared response ($ref) keeps its schema in the generated call.
    expect(generated).toContain(
      'api.post(`user/repos`, { schema: RepositorySchema, expectStatus: 201, ...options })',
    );
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});
