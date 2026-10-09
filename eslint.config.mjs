import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';

const TAUTOLOGY = {
  selector: "CallExpression[callee.name='expect'] > Literal.arguments:first-child",
  message: 'Tautological assertion: assert on the system under test, not on a literal (TQA-001).',
};
const LOCATOR_CALLS =
  'locator|getByRole|getByTestId|getByText|getByLabel|getByPlaceholder|getByAltText|getByTitle|\\$|\\$\\$';
const NO_LOCATORS = {
  selector: `CallExpression[callee.property.name=/^(${LOCATOR_CALLS})$/]`,
  message: 'Locators belong in ui objects; tests and flows use them through ui objects (AUT-003).',
};
const NO_XPATH = {
  selector:
    "CallExpression[callee.property.name='locator'] > Literal.arguments:first-child[value=/^(\\/\\/|xpath=|\\(\\/\\/)/]",
  message: 'No XPath: use role, label or test id (AUT-002).',
};
const NO_POSITIONAL = {
  selector:
    "CallExpression[callee.property.name='locator'] > Literal.arguments:first-child[value=/:nth-(child|of-type)/]",
  message: 'No positional CSS: use role, label or test id (AUT-002).',
};

// Deterministic by default (ADR 0011, rule AIG-001): no model SDK outside an opt-in AI adapter.
const MODEL_SDKS = {
  group: [
    '@anthropic-ai/*',
    'openai',
    'openai/*',
    '@azure/openai',
    '@google/generative-ai',
    '@google/genai',
    '@aws-sdk/client-bedrock*',
    '@mistralai/*',
    'cohere-ai',
    'groq-sdk',
    'ollama',
    'langchain',
    'langchain/*',
    '@langchain/*',
    'llamaindex',
    'ai',
  ],
  message:
    'No model calls here (AIG-001, ADR 0011): AI lives only in an opt-in adapter under src/adapters/ai.',
};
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
            MODEL_SDKS,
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
            MODEL_SDKS,
          ],
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs', 'templates/cli/*.mjs'],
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
      'no-restricted-syntax': ['error', TAUTOLOGY],
    },
  },
  // Locator strategy (#108): locators only in ui objects; no XPath or positional CSS there.
  {
    files: ['clients/**/tests/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', TAUTOLOGY, NO_LOCATORS] },
  },
  { files: ['clients/**/flows/**/*.ts'], rules: { 'no-restricted-syntax': ['error', NO_LOCATORS] } },
  { files: ['clients/**/ui/**/*.ts'], rules: { 'no-restricted-syntax': ['error', NO_XPATH, NO_POSITIONAL] } },
);
