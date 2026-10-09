import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { keystoneClientRules, MODEL_SDKS, testQualityRules } from './templates/lint/client.mjs';

// Client test code is linted by the same preset generated client repos use (#406):
// templates/lint/client.mjs, shipped as @keystone/runtime/eslint.

const restrict = (group, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group, message }, MODEL_SDKS] }],
});

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'reports/**',
      'test-results/**',
      'playwright-report/**',
      'packs/templates/**',
      // Copied into client repos, where its own eslint.config.mjs applies.
      'templates/client/**',
      'dist/**',
      '.cache/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Playwright fixtures require object destructuring even when unused.
  { rules: { 'no-empty-pattern': 'off' } },
  // k6 load scripts (ADR 0012) run in k6's runtime, which provides __ENV, __VU and __ITER.
  {
    files: ['clients/**/perf/**/*.js'],
    languageOptions: { globals: { __ENV: 'readonly', __VU: 'readonly', __ITER: 'readonly' } },
  },
  // Architecture boundaries (docs/adr/0001-layered-architecture.md).
  {
    files: ['src/core/**/*.ts'],
    rules: restrict(
      ['**/modules/**', '@framework', '**/clients/**'],
      'Core must not depend on modules or clients.',
    ),
  },
  {
    files: ['src/modules/**/*.ts'],
    rules: restrict(
      ['@framework', '**/clients/**', '**/core/**'],
      'Modules depend on core only, via "@core".',
    ),
  },
  {
    files: ['src/adapters/**/*.ts'],
    rules: restrict(
      ['@framework', '**/clients/**', '**/core/**', '**/modules/**'],
      'Adapters depend on core only, via "@core".',
    ),
  },
  {
    files: ['scripts/**/*.mjs', 'templates/cli/*.mjs', 'templates/lint/*.mjs'],
    rules: { 'no-restricted-imports': ['error', { patterns: [MODEL_SDKS] }] },
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
        AbortController: 'readonly',
        clearTimeout: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  // Keystone's own tests get the test-quality guard (#275) too.
  testQualityRules(['tests/**/*.ts']),
  ...keystoneClientRules({ base: 'clients/' }),
);
