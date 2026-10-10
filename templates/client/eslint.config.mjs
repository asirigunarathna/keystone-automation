// Keystone's rules for this suite (#406): layers, locators, test quality and no model SDKs.
// The preset ships with @keystone/runtime; add client-specific rules after it.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import { keystoneClientRules } from '@keystone/runtime/eslint';

export default tseslint.config(
  { ignores: ['node_modules/**', 'reports/**', 'test-results/**', 'playwright-report/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Playwright fixtures require object destructuring even when unused.
  { rules: { 'no-empty-pattern': 'off' } },
  ...keystoneClientRules(),
);
