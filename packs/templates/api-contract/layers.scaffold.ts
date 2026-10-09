// Scaffold (not run): register the spec under modules['api-layers'].specs.{{system}}, then rename to {{domain}}-layers.spec.ts.
// L0 stability, L1 coverage and L2 contract cases are generated per operation at run time.
import { defineApiLayers, test } from '@framework';

defineApiLayers(test, { name: '{{system}}', domain: '{{domain}}' });
