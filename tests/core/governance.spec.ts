import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { PROJECT_ROOT } from '../../src/core';

const tool = path.join(PROJECT_ROOT, 'scripts/governance-check.mjs');
test.skip(!fs.existsSync(tool), 'governance check not present');

type Governance = { workflowFindings: (text: string) => string[] };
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
