import { defineApiLayers, test } from '@framework';

// L0 stability and L1 coverage for every Petstore operation, from its OpenAPI (#22). L2 joins once
// Petstore's two known contract defects (non-JSON bodies on /user/login and /user/logout) are
// registered as known failures (#256), so the QA gate stays red only for new defects.
defineApiLayers(test, { name: 'petstore', domain: 'pets', layers: ['L0', 'L1'] });
