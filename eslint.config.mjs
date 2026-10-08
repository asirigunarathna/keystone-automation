import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const restrict = (group, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group, message }] }],
});

export default tseslint.config(
  { ignores: ['node_modules/**', 'reports/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Playwright fixtures require object destructuring even when unused.
  { rules: { 'no-empty-pattern': 'off' } },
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
    files: ['clients/**/*.ts'],
    rules: restrict(['**/src/**', '@core'], 'Clients use the public API only: import from "@framework".'),
  },
  // Inside a client: tests → flows → ui | api (rule AUT-001). UI tests go through flows.
  {
    files: ['clients/**/tests/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/src/**', '@core'],
              message: 'Clients use the public API only: import from "@framework".',
            },
            { group: ['**/ui/**'], message: 'Tests call flows, never ui objects directly (AUT-001).' },
          ],
        },
      ],
    },
  },
  {
    files: ['clients/**/ui/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/src/**', '@core'],
              message: 'Clients use the public API only: import from "@framework".',
            },
            {
              group: ['**/flows/**', '**/tests/**'],
              message: 'ui objects sit below flows and tests (AUT-001).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
);
