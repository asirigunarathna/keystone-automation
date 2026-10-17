/**
 * Keystone's lint rules for client test code (#406), one source for the Keystone repo
 * (`clients/<client>/…`) and generated client framework repos (`@keystone/runtime/eslint`):
 *   AUT-001  tests → flows → ui | api; clients use the public API only
 *   AUT-002/003  locators only in ui objects, by role, label or test id (no XPath, no positional CSS)
 *   AUT-004, TQA-001, TQA-002  no hollow, tautological, focused, skipped, conditional or clock-waiting tests
 *   AIG-001  no model SDKs (ADR 0011)
 * Scaffolds (`*.scaffold.ts`) are not tests until renamed to `.spec.ts`, so they are not linted.
 */
import playwright from 'eslint-plugin-playwright';

/** Model SDKs that only an opt-in AI adapter may import (AIG-001, ADR 0011). */
export const MODEL_SDKS = {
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
const PUBLIC_API = {
  group: ['**/src/**', '@core'],
  message: 'Clients use the public API only: import from "@framework".',
};

/** The test-quality guard (TQA-001, TQA-002, AUT-004) for any test files. */
export const testQualityRules = (files) => ({
  files,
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
});

/**
 * Flat-config entries for client test code under `base` ('' in a client repo, 'clients/' in Keystone).
 * @param {{ base?: string }} [options]
 */
export function keystoneClientRules({ base = '' } = {}) {
  const at = (glob) => `${base}${glob}`;
  const imports = (...patterns) => ({
    'no-restricted-imports': ['error', { patterns: [PUBLIC_API, ...patterns, MODEL_SDKS] }],
  });
  return [
    // Scaffolds until they become tests; tool output (Gatling reports, Cypress screenshots and videos).
    {
      ignores: [
        at('**/*.scaffold.ts'),
        at('**/target/**'),
        at('**/cypress/screenshots/**'),
        at('**/cypress/videos/**'),
      ],
    },
    // Cypress suites (#72) run in Cypress's runtime: its globals, and CommonJS configs.
    {
      files: [
        at('**/*.cy.{js,ts}'),
        at('**/cypress/support/**/*.{js,ts}'),
        at('**/cypress.config.{js,cjs}'),
        at('**/keystone.cypress.config.cjs'),
      ],
      languageOptions: {
        globals: {
          cy: 'readonly',
          Cypress: 'readonly',
          describe: 'readonly',
          context: 'readonly',
          it: 'readonly',
          before: 'readonly',
          beforeEach: 'readonly',
          after: 'readonly',
          afterEach: 'readonly',
          expect: 'readonly',
          require: 'readonly',
          module: 'writable',
          process: 'readonly',
        },
      },
      rules: { '@typescript-eslint/no-require-imports': 'off' },
    },
    // k6 load scripts (ADR 0012) run in k6's runtime, which provides __ENV, __VU and __ITER (#435).
    {
      files: [at('**/perf/**/*.js')],
      languageOptions: { globals: { __ENV: 'readonly', __VU: 'readonly', __ITER: 'readonly' } },
    },
    // Tooling scripts the team runs with Node (seeds, helpers): Node's globals (#600).
    {
      files: [at('**/*.mjs'), at('**/*.cjs')],
      languageOptions: {
        globals: {
          process: 'readonly',
          Buffer: 'readonly',
          console: 'readonly',
          fetch: 'readonly',
          URL: 'readonly',
          setTimeout: 'readonly',
          clearTimeout: 'readonly',
        },
      },
    },
    { files: [at('**/*.ts')], rules: imports() },
    {
      files: [at('**/tests/**/*.ts')],
      rules: imports({
        group: ['**/ui/**'],
        message: 'Tests call flows, never ui objects directly (AUT-001).',
      }),
    },
    {
      files: [at('**/ui/**/*.ts')],
      rules: imports({
        group: ['**/flows/**', '**/tests/**'],
        message: 'ui objects sit below flows and tests (AUT-001).',
      }),
    },
    testQualityRules([at('**/*.ts')]),
    { files: [at('**/tests/**/*.ts')], rules: { 'no-restricted-syntax': ['error', TAUTOLOGY, NO_LOCATORS] } },
    { files: [at('**/flows/**/*.ts')], rules: { 'no-restricted-syntax': ['error', NO_LOCATORS] } },
    { files: [at('**/ui/**/*.ts')], rules: { 'no-restricted-syntax': ['error', NO_XPATH, NO_POSITIONAL] } },
  ];
}
