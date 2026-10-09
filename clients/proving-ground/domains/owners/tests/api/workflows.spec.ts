import { defineApiWorkflows, test } from '@framework';

// Generated from the PetClinic spec (#281): owner → pet → visit, read back and cleaned up.
defineApiWorkflows(test, { name: 'petclinic', domain: 'owners', include: /visits$/ });
