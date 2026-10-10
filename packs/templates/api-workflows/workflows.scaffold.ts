// Scaffold (not run): needs specs.{{system}}.allowWrites on a test environment; rename to {{domain}}-workflows.spec.ts.
// Create chains (parent → child), read-back and cleanup are generated from the spec (L4).
import { defineApiWorkflows, test } from '@framework';

defineApiWorkflows(test, { name: '{{system}}', domain: '{{domain}}' });
