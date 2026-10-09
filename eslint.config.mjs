import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';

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
  // Test-quality guard (#275, rules TQA-001, TQA-002, AUT-004): no hollow, focused, skipped,
  // conditional or clock-waiting tests, whoever writes them.
  {
    files: ['clients/**/*.ts', 'tests/**/*.ts'],
    plugins: { playwright },
    rules: {
      'playwright/expect-expect': ['error', { assertFunctionNames: ['expect', 'expect.poll'] }],
      'playwright/no-focused-test': 'error',
      'playwright/no-skipped-test': ['error', { allowConditional: true }],
      'playwright/no-conditional-in-test': 'error',
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-networkidle': 'error',
      'playwright/missing-playwright-await': 'error',
      'playwright/prefer-web-first-assertions': 'error',
      'playwright/valid-expect': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='expect'] > Literal.arguments:first-child",
          message: 'Tautological assertion: assert on the system under test, not on a literal (TQA-001).',
        },
      ],
    },
  },
);
