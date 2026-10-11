import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { clientRoot, loadConfig, PROJECT_ROOT, resolveAdapters, resolveSecrets } from '../core';
import '../adapters';
import { fileDefects, type DefectRecord } from './defect-tickets';

/**
 * Files the client's open defects into their tracker (#486), run by `npx keystone defects file`
 * after `defects trace`: one ticket per defect (deduplicated by fingerprint) with its reproducing
 * cases, verdict and evidence; tickets are written back to defects.json.
 */
test('open defects reach the tracker with their evidence', async () => {
  const config = loadConfig();
  const trackers = resolveAdapters('tracker', config, resolveSecrets(config));
  expect(
    trackers.map((t) => t.name),
    'exactly one tracker adapter enabled in client.config.ts',
  ).toHaveLength(1);
  const file = path.join(clientRoot(config.client), 'defects.json');
  const ledger = JSON.parse(fs.readFileSync(file, 'utf8')) as { defects: DefectRecord[] };
  const traceFile = path.join(PROJECT_ROOT, 'reports/defect-trace.json');
  const trace = fs.existsSync(traceFile) ? JSON.parse(fs.readFileSync(traceFile, 'utf8')) : { defects: [] };
  const filed = await fileDefects(trackers[0]!.port, ledger.defects, trace);
  for (const f of filed) {
    const d = ledger.defects.find((x) => x.id === f.id)!;
    d.ticket = { key: f.key, url: f.url };
  }
  fs.writeFileSync(file, `${JSON.stringify(ledger, null, 2)}\n`);
  fs.writeFileSync(
    path.join(PROJECT_ROOT, 'reports/defects-file.md'),
    [
      `# Defects filed — ${config.client} (${trackers[0]!.name})`,
      '',
      ...filed.map(
        (f) => `- ${f.id} → [${f.key}](${f.url}) ${f.created ? 'filed' : 'already open, re-checked'}`,
      ),
      '',
    ].join('\n'),
  );
});
