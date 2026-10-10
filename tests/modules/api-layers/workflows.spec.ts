import { expect, test } from '@playwright/test';
import { workflowChains } from '../../../src/modules/api-layers';
import type { Operation } from '../../../src/modules/api-layers/openapi';

const op = (method: Operation['method'], path: string, key: string): Operation => ({
  method,
  path,
  key,
  parameters: [],
  responses: {},
});

test('create chains follow path parameters, parents first, with read and delete per step (#281)', () => {
  const ops = [
    op('post', '/owners', 'addOwner'),
    op('get', '/owners/{ownerId}', 'getOwner'),
    op('delete', '/owners/{ownerId}', 'deleteOwner'),
    op('post', '/owners/{ownerId}/pets', 'addPet'),
    op('get', '/owners/{ownerId}/pets/{petId}', 'getPet'),
    op('post', '/owners/{ownerId}/pets/{petId}/visits', 'addVisit'),
    op('post', '/vets', 'addVet'),
    op('post', '/orders/{orderId}/lines', 'addLine'), // parent cannot be created: not a workflow
    // An upload takes another media type: not a JSON chain step (#433).
    {
      ...op('post', '/owners/{ownerId}/photo', 'uploadPhoto'),
      requestBody: { content: { 'application/octet-stream': {} } },
    },
  ];
  const chains = workflowChains(ops);
  expect(chains.map((c) => c.map((s) => s.create.key))).toEqual([['addOwner', 'addPet', 'addVisit']]);
  expect(chains[0]![0]).toMatchObject({
    idParam: 'ownerId',
    read: { key: 'getOwner' },
    remove: { key: 'deleteOwner' },
  });
  expect(chains[0]![1]).toMatchObject({ idParam: 'petId', read: { key: 'getPet' } });
  expect(chains[0]![1]!.remove).toBeUndefined();
});
