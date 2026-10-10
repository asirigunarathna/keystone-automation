import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const tool = path.join(PROJECT_ROOT, 'scripts/governance-check.mjs');
test.skip(!fs.existsSync(tool), 'governance check not present');

type Governance = {
  workflowFindings: (text: string) => string[];
  handoverFindings: (read: (file: string) => string | undefined) => string[];
};
const load = async () => (await import(pathToFileURL(tool).href)) as Governance;

test('workflows declare least-privilege permissions (#385, SEC-005)', async () => {
  const { workflowFindings } = await load();
  const workflow = (extra: string) =>
    `name: x\non:\n  push:\n${extra}jobs:\n  a:\n    runs-on: ubuntu-latest\n`;
  expect(workflowFindings(workflow('permissions:\n  contents: read\n'))).toEqual([]);
  expect(workflowFindings(workflow(''))).toEqual(['no top-level permissions (SEC-005)']);
  expect(workflowFindings(workflow('permissions: write-all\n'))).toEqual(['grants write-all (SEC-005)']);
  expect(workflowFindings('trigger: [main]\nsteps:\n  - script: npm test\n')).toEqual([]); // not GitHub Actions
});

test('the client template ships the handover kit (#399, DEL-004)', async () => {
  const { handoverFindings } = await load();
  const kit: Record<string, string> = {
    'ONBOARDING.md': 'run npx keystone design',
    'CONTRIBUTING.md': 'tag @technique in high-risk domains',
    'GLOSSARY.md': '| **Severity and priority** | impact vs fixing order |',
    'README.md': 'Run locally first',
  };
  expect(handoverFindings((f) => kit[f])).toEqual([]);
  expect(handoverFindings((f) => (f === 'GLOSSARY.md' ? undefined : kit[f]))).toEqual([
    'GLOSSARY.md missing from the handover kit (DEL-004)',
  ]);
});
