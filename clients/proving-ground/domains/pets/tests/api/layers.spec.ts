import { defineApiLayers, test } from '@framework';

// L0 stability, L1 coverage and L2 contract for every Petstore operation, from its OpenAPI (#22).
// Petstore's known contract defects are recorded per environment in environments/<env>/ (#257).
defineApiLayers(test, { name: 'petstore', domain: 'pets' });
